from fastapi import APIRouter, HTTPException, Depends, Header, Request, Response
from typing import Optional
from datetime import datetime, timedelta, timezone
import os
import uuid
import bcrypt
import jwt

from models import UserRegister, UserLogin, ProfileSetup, QuizSubmit, ProgressUpdate, AssistantAsk
from catalog_source import ALL_PATHS
from recommendation import recommend_path, perform_skill_gap_analysis
#from emergentintegrations.llm.chat import LlmChat, UserMessage
from google import genai

router = APIRouter()
JWT_ALGORITHM = "HS256"

# ---------- XP & Badge rules ----------
XP_COMPLETE = 50
XP_SKIP = 10
XP_PATH_BONUS = 100

BADGE_RULES = {
    "first-course": {"label": "First Course", "description": "Completed your first course."},
    "first-path": {"label": "First Path", "description": "Completed an entire learning path."},
    "5-courses": {"label": "5 Courses", "description": "Completed 5 courses."},
    "10-courses": {"label": "10 Courses", "description": "Completed 10 courses."},
    "skill-master": {"label": "Skill Master", "description": "Acquired every skill on an enrolled path."},
    "speed-learner": {"label": "Speed Learner", "description": "Completed 5 courses within 24 hours."},
}

# ---------- DB & auth helpers ----------
def db():
    from server import db as database
    return database

def secret():
    return os.environ["JWT_SECRET"]

def public_user(user):
    return {k: v for k, v in user.items() if k not in {"_id", "password", "password_hash"}}

def token_for(user):
    return jwt.encode({"userId": user["userId"], "email": user["email"], "type": "access",
                       "exp": datetime.now(timezone.utc) + timedelta(hours=6)},
                      secret(), algorithm=JWT_ALGORITHM)

def verify_jwt(authorization: Optional[str] = Header(None), request: Request = None):
    token = None
    if request is not None:
        token = request.cookies.get("access_token")
    if not token and authorization and authorization.startswith("Bearer "):
        token = authorization.split(" ", 1)[1]
    if not token:
        raise HTTPException(status_code=401, detail="Please sign in to continue")
    try:
        payload = jwt.decode(token, secret(), algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid session")
        return payload
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Session expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid session")

def set_session(response, token):
    response.set_cookie("access_token", token, httponly=True, secure=True, samesite="none", max_age=21600, path="/")

# ---------- Catalog helpers ----------
def path_by_id(path_id):
    path = next((p for p in ALL_PATHS if p["id"] == path_id), None)
    if not path:
        raise HTTPException(status_code=404, detail="Learning path not found")
    return path

def course_by_id(path, course_id):
    course = next((c for c in path["courses"] if c["id"] == course_id), None)
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")
    return course

def is_unlocked(course, completed, skipped):
    return all(req in completed or req in skipped for req in course.get("prerequisites", []))

# ---------- Enrollment helpers ----------
def new_enrollment(path_id):
    return {
        "pathId": path_id,
        "completedCourses": [],
        "skippedCourses": [],
        "completionTimestamps": {},   # {courseId: iso}
        "enrolledAt": datetime.now(timezone.utc).isoformat(),
    }

def migrate_user(user):
    """Migrate old flat user schema -> enrollments[] + xp + badges. Idempotent."""
    changed = False
    if "enrollments" not in user:
        enrollments = []
        legacy_pid = user.get("activePathId")
        if legacy_pid and any(p["id"] == legacy_pid for p in ALL_PATHS):
            enr = new_enrollment(legacy_pid)
            enr["completedCourses"] = user.get("completedCourses", []) or []
            enr["skippedCourses"] = user.get("skippedCourses", []) or []
            enrollments.append(enr)
        user["enrollments"] = enrollments
        changed = True
    if "xp" not in user:
        user["xp"] = 0
        changed = True
    if "badges" not in user:
        user["badges"] = []
        changed = True
    return user, changed

def get_enrollment(user, path_id):
    return next((e for e in user["enrollments"] if e["pathId"] == path_id), None)

def path_progress_percentage(enr, path):
    total = len(path["courses"])
    done = len(enr["completedCourses"]) + len(enr["skippedCourses"])
    return int((done / max(total, 1)) * 100)

def enrollment_summary(enr, path):
    completed_ids = set(enr["completedCourses"])
    completed_hours = sum(c["hours"] for c in path["courses"] if c["id"] in completed_ids)
    return {
        "pathId": path["id"],
        "title": path["title"],
        "category": path["category"],
        "totalCourses": len(path["courses"]),
        "completedCount": len(enr["completedCourses"]),
        "skippedCount": len(enr["skippedCourses"]),
        "totalHours": path["totalHours"],
        "completedHours": completed_hours,
        "progressPercentage": path_progress_percentage(enr, path),
        "enrolledAt": enr.get("enrolledAt"),
    }

# ---------- Badge evaluation ----------
def evaluate_badges(user):
    """Return list of new badge codes earned. Mutates nothing."""
    earned = {b["code"] for b in user.get("badges", [])}
    new_codes = []
    all_completed = []
    all_completion_times = []
    completed_paths = 0
    skill_master = False
    for enr in user["enrollments"]:
        try:
            path = path_by_id(enr["pathId"])
        except HTTPException:
            continue
        all_completed.extend(enr["completedCourses"])
        for t in enr.get("completionTimestamps", {}).values():
            all_completion_times.append(t)
        if len(enr["completedCourses"]) + len(enr["skippedCourses"]) == len(path["courses"]) and enr["completedCourses"]:
            completed_paths += 1
        # Skill master: user has every skill of this path (via declared + completed + skipped course skills)
        earned_skills = {s.lower() for c in path["courses"] if c["id"] in enr["completedCourses"] + enr["skippedCourses"] for s in c["skills"]}
        declared = {s.lower() for s in user.get("skills", [])}
        needed = {s.lower() for s in path["skills"]}
        if needed and needed.issubset(earned_skills | declared):
            skill_master = True
    total_completed = len(all_completed)
    if total_completed >= 1 and "first-course" not in earned:
        new_codes.append("first-course")
    if total_completed >= 5 and "5-courses" not in earned:
        new_codes.append("5-courses")
    if total_completed >= 10 and "10-courses" not in earned:
        new_codes.append("10-courses")
    if completed_paths >= 1 and "first-path" not in earned:
        new_codes.append("first-path")
    if skill_master and "skill-master" not in earned:
        new_codes.append("skill-master")
    # Speed learner: 5 completions within any rolling 24h window
    if "speed-learner" not in earned and len(all_completion_times) >= 5:
        ts = sorted(datetime.fromisoformat(t) for t in all_completion_times)
        for i in range(len(ts) - 4):
            if (ts[i + 4] - ts[i]).total_seconds() <= 24 * 3600:
                new_codes.append("speed-learner")
                break
    return new_codes

def apply_badges(user, new_codes):
    now = datetime.now(timezone.utc).isoformat()
    for code in new_codes:
        user["badges"].append({"code": code, "earnedAt": now, **BADGE_RULES.get(code, {})})

# ---------- Progress payload ----------
def progress_payload(user, path):
    enr = get_enrollment(user, path["id"])
    if not enr:
        enr = new_enrollment(path["id"])
        user["enrollments"].append(enr)
    completed = enr["completedCourses"]
    skipped = enr["skippedCourses"]
    courses = path["courses"]
    completed_path = [c for c in courses if c["id"] in completed]
    skipped_path = [c for c in courses if c["id"] in skipped]
    earned_skills = [s for c in completed_path + skipped_path for s in c["skills"]]
    effective_skills = list(user.get("skills", [])) + earned_skills
    gap = perform_skill_gap_analysis(effective_skills, path)
    acquired = sorted(set(gap["acquired_skills"] + earned_skills))
    total = len(courses)
    stats = {
        "totalCourses": total,
        "completedCount": len(completed_path),
        "skippedCount": len(skipped_path),
        "completedHours": sum(c["hours"] for c in completed_path),
        "totalHours": path["totalHours"],
        "progressPercentage": int(((len(completed_path) + len(skipped_path)) / max(total, 1)) * 100),
    }
    enrollments_summary = []
    for e in user["enrollments"]:
        try:
            p = path_by_id(e["pathId"])
        except HTTPException:
            continue
        enrollments_summary.append(enrollment_summary(e, p))
    return {
        "user": public_user(user),
        "activePath": path,
        "completedCourses": completed,
        "skippedCourses": skipped,
        "stats": stats,
        "skillGap": gap,
        "analytics": {
            "acquiredSkills": acquired,
            "unlockedCourses": [c["id"] for c in courses if is_unlocked(c, completed, skipped)],
            "xp": user.get("xp", 0),
            "badges": user.get("badges", []),
        },
        "enrollments": enrollments_summary,
    }

async def load_user_migrated(payload):
    database = db()
    user = await database.users.find_one({"userId": payload["userId"]})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user, changed = migrate_user(user)
    if changed:
        await database.users.update_one(
            {"userId": user["userId"]},
            {"$set": {"enrollments": user["enrollments"], "xp": user["xp"], "badges": user["badges"]},
             "$unset": {"completedCourses": "", "skippedCourses": ""}}
        )
    return user

# ---------- Auth routes ----------
@router.post("/auth/register")
async def register(input: UserRegister, response: Response):
    database = db()
    email = input.email.strip().lower()
    if await database.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Email already registered")
    user = {
        "userId": str(uuid.uuid4()),
        "email": email,
        "password_hash": bcrypt.hashpw(input.password.encode(), bcrypt.gensalt()).decode(),
        "name": input.name or "Learner",
        "skills": [], "experienceLevel": "Beginner", "goal": "",
        "activePathId": None,
        "enrollments": [],
        "xp": 0,
        "badges": [],
        "createdAt": datetime.now(timezone.utc).isoformat(),
    }
    await database.users.insert_one(user)
    token = token_for(user)
    set_session(response, token)
    return {"token": token, "user": public_user(user)}

@router.post("/auth/login")
async def login(input: UserLogin, response: Response):
    database = db()
    email = input.email.strip().lower()
    now = datetime.now(timezone.utc)
    attempt = await database.login_attempts.find_one({"identifier": email})
    locked_until = attempt.get("lockedUntil") if attempt else None
    if locked_until and locked_until.replace(tzinfo=timezone.utc) > now:
        remaining = int((locked_until.replace(tzinfo=timezone.utc) - now).total_seconds() / 60) + 1
        raise HTTPException(status_code=429, detail=f"Too many failed attempts. Try again in {remaining} minute(s).")
    user = await database.users.find_one({"email": email})
    valid = bool(user) and bcrypt.checkpw(input.password.encode(), user.get("password_hash", user.get("password", "")).encode())
    if not valid:
        failed = (attempt or {}).get("failedCount", 0) + 1
        update = {"identifier": email, "failedCount": failed, "lastAttempt": now}
        if failed >= 5:
            update["lockedUntil"] = now + timedelta(minutes=15)
            update["failedCount"] = 0
        await database.login_attempts.update_one({"identifier": email}, {"$set": update}, upsert=True)
        raise HTTPException(status_code=400, detail="Invalid email or password")
    await database.login_attempts.delete_one({"identifier": email})
    token = token_for(user)
    set_session(response, token)
    return {"token": token, "user": public_user(user)}

@router.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    return {"message": "Logged out"}

@router.get("/auth/me")
async def me(payload=Depends(verify_jwt)):
    user = await load_user_migrated(payload)
    return public_user(user)

# ---------- Catalog routes ----------
@router.get("/paths")
async def get_all_paths():
    return ALL_PATHS

@router.get("/paths/{path_id}")
async def get_path_detail(path_id: str):
    return path_by_id(path_id)

# ---------- Profile / recommendation ----------
@router.post("/user/profile")
async def update_profile(input: ProfileSetup, payload=Depends(verify_jwt)):
    database = db()
    user = await load_user_migrated(payload)
    result = recommend_path(input.skills, input.goal, input.experienceLevel)
    path = result["recommended_path"]
    # Enroll in recommended path if not already enrolled; set as active
    if not get_enrollment(user, path["id"]):
        user["enrollments"].append(new_enrollment(path["id"]))
    await database.users.update_one(
        {"userId": user["userId"]},
        {"$set": {
            "skills": input.skills,
            "experienceLevel": input.experienceLevel,
            "goal": input.goal,
            "interests": input.interests or "",
            "activePathId": path["id"],
            "enrollments": user["enrollments"],
        }},
    )
    return {
        "message": "Profile updated and path recommended successfully",
        "recommendedPath": path,
        "matchScore": result["match_score"],
        "skillGap": perform_skill_gap_analysis(input.skills, path),
    }

# ---------- Enrollment / Active path ----------
@router.post("/user/enroll/{path_id}")
async def enroll_path(path_id: str, payload=Depends(verify_jwt)):
    database = db()
    path = path_by_id(path_id)
    user = await load_user_migrated(payload)
    if not get_enrollment(user, path_id):
        user["enrollments"].append(new_enrollment(path_id))
    await database.users.update_one(
        {"userId": user["userId"]},
        {"$set": {"enrollments": user["enrollments"], "activePathId": path_id}},
    )
    return {"message": f"Enrolled in {path['title']}", "activePath": path}

@router.post("/user/activate-path/{path_id}")
async def activate_path(path_id: str, payload=Depends(verify_jwt)):
    """Switch active path. Auto-enroll if the user isn't enrolled yet (progress preserved)."""
    database = db()
    path = path_by_id(path_id)
    user = await load_user_migrated(payload)
    if not get_enrollment(user, path_id):
        user["enrollments"].append(new_enrollment(path_id))
    await database.users.update_one(
        {"userId": user["userId"]},
        {"$set": {"enrollments": user["enrollments"], "activePathId": path_id}},
    )
    return {"message": f"Activated path: {path['title']}", "activePath": path,
            "skillGap": perform_skill_gap_analysis(user.get("skills", []), path)}

@router.post("/user/unenroll/{path_id}")
async def unenroll_path(path_id: str, payload=Depends(verify_jwt)):
    database = db()
    user = await load_user_migrated(payload)
    user["enrollments"] = [e for e in user["enrollments"] if e["pathId"] != path_id]
    new_active = user.get("activePathId")
    if new_active == path_id:
        new_active = user["enrollments"][0]["pathId"] if user["enrollments"] else None
    await database.users.update_one(
        {"userId": user["userId"]},
        {"$set": {"enrollments": user["enrollments"], "activePathId": new_active}},
    )
    return {"message": "Unenrolled", "activePathId": new_active}

@router.get("/user/enrollments")
async def list_enrollments(payload=Depends(verify_jwt)):
    user = await load_user_migrated(payload)
    out = []
    for e in user["enrollments"]:
        try:
            p = path_by_id(e["pathId"])
        except HTTPException:
            continue
        out.append(enrollment_summary(e, p))
    return {"enrollments": out, "activePathId": user.get("activePathId")}

# ---------- Progress ----------
@router.get("/user/progress")
async def get_user_progress(payload=Depends(verify_jwt)):
    user = await load_user_migrated(payload)
    active_id = user.get("activePathId")
    if not active_id and user["enrollments"]:
        active_id = user["enrollments"][0]["pathId"]
    if not active_id:
        active_id = "path_01"  # default fallback for brand-new users
    return progress_payload(user, path_by_id(active_id))

@router.post("/user/course-status")
async def update_course_status(input: ProgressUpdate, payload=Depends(verify_jwt)):
    database = db()
    user = await load_user_migrated(payload)
    active_id = user.get("activePathId") or (user["enrollments"][0]["pathId"] if user["enrollments"] else "path_01")
    path = path_by_id(active_id)
    course = course_by_id(path, input.courseId)
    enr = get_enrollment(user, active_id)
    if not enr:
        enr = new_enrollment(active_id)
        user["enrollments"].append(enr)
    completed, skipped = enr["completedCourses"], enr["skippedCourses"]
    xp_delta = 0
    new_badges = []
    if input.status == "skipped":
        if not is_unlocked(course, completed, skipped):
            raise HTTPException(status_code=409, detail="Complete or skip prerequisites first")
        if input.courseId not in skipped:
            skipped.append(input.courseId)
            xp_delta = XP_SKIP
        if input.courseId in completed:
            completed.remove(input.courseId)
    elif input.status == "reset":
        completed[:] = [x for x in completed if x != input.courseId]
        skipped[:] = [x for x in skipped if x != input.courseId]
        enr.get("completionTimestamps", {}).pop(input.courseId, None)
    else:
        raise HTTPException(status_code=400, detail="Courses are completed only after passing the quiz")
    user["xp"] = user.get("xp", 0) + xp_delta
    new_codes = evaluate_badges(user)
    apply_badges(user, new_codes)
    if new_codes:
        new_badges = [b for b in user["badges"] if b["code"] in new_codes]
    await database.users.update_one(
        {"userId": user["userId"]},
        {"$set": {"enrollments": user["enrollments"], "xp": user["xp"], "badges": user["badges"]}},
    )
    return {"message": "Course status updated", "completedCourses": completed, "skippedCourses": skipped,
            "xpDelta": xp_delta, "xp": user["xp"], "newBadges": new_badges}

# ---------- Quiz ----------
@router.get("/quiz/{path_id}/{course_id}")
async def get_quiz(path_id: str, course_id: str, payload=Depends(verify_jwt)):
    path = path_by_id(path_id)
    course = course_by_id(path, course_id)
    user = await load_user_migrated(payload)
    enr = get_enrollment(user, path_id) or new_enrollment(path_id)
    if not is_unlocked(course, enr["completedCourses"], enr["skippedCourses"]):
        raise HTTPException(status_code=409, detail="Complete or skip prerequisites first")
    return {"courseId": course_id,
            "questions": [{"question": q["question"], "options": q["options"]}
                          for q in path.get("quizzes", {}).get(course_id, [])]}

@router.post("/quiz/submit/{path_id}/{course_id}")
async def submit_quiz(path_id: str, course_id: str, input: QuizSubmit, payload=Depends(verify_jwt)):
    database = db()
    path = path_by_id(path_id)
    course = course_by_id(path, course_id)
    quiz = path.get("quizzes", {}).get(course_id, [])
    if len(input.answers) != len(quiz):
        raise HTTPException(status_code=400, detail="Answer all three questions")
    user = await load_user_migrated(payload)
    enr = get_enrollment(user, path_id)
    if not enr:
        enr = new_enrollment(path_id)
        user["enrollments"].append(enr)
    if not is_unlocked(course, enr["completedCourses"], enr["skippedCourses"]):
        raise HTTPException(status_code=409, detail="Complete or skip prerequisites first")
    score = sum(1 for i, answer in enumerate(input.answers) if answer == quiz[i]["correct"])
    passed = score >= 2
    xp_delta = 0
    new_badges_list = []
    path_bonus = 0
    if passed:
        completed, skipped = enr["completedCourses"], enr["skippedCourses"]
        if course_id not in completed:
            completed.append(course_id)
            xp_delta += XP_COMPLETE
            enr.setdefault("completionTimestamps", {})[course_id] = datetime.now(timezone.utc).isoformat()
        enr["skippedCourses"] = [x for x in skipped if x != course_id]
        # Path completion bonus
        if len(completed) + len(enr["skippedCourses"]) == len(path["courses"]) and completed:
            already_full = user.get("_pathBonusesAwarded", [])
            if path_id not in already_full:
                xp_delta += XP_PATH_BONUS
                path_bonus = XP_PATH_BONUS
                user["_pathBonusesAwarded"] = already_full + [path_id]
        user["xp"] = user.get("xp", 0) + xp_delta
        new_codes = evaluate_badges(user)
        apply_badges(user, new_codes)
        if new_codes:
            new_badges_list = [b for b in user["badges"] if b["code"] in new_codes]
        await database.users.update_one(
            {"userId": user["userId"]},
            {"$set": {"enrollments": user["enrollments"], "xp": user["xp"],
                      "badges": user["badges"], "_pathBonusesAwarded": user.get("_pathBonusesAwarded", [])}},
        )
    return {
        "passed": passed,
        "score": score,
        "total": len(quiz),
        "message": f"Passed with {score}/3!" if passed else f"Failed with {score}/3. Need at least 2/3 to pass.",
        "completedCourses": enr["completedCourses"],
        "xpDelta": xp_delta,
        "xp": user.get("xp", 0),
        "pathBonus": path_bonus,
        "newBadges": new_badges_list,
    }

# ---------- Assistant (Gemini via Emergent LLM key) ----------
def _build_assistant_context(user, active_path):
    completed = []
    skipped = []
    active_enr = get_enrollment(user, active_path["id"]) if active_path else None
    if active_enr:
        completed = active_enr["completedCourses"]
        skipped = active_enr["skippedCourses"]
    gap = perform_skill_gap_analysis(
        list(user.get("skills", [])) + [s for c in active_path["courses"] if c["id"] in completed + skipped for s in c["skills"]],
        active_path,
    ) if active_path else {"acquired_skills": [], "missing_skills": [], "gap_percentage": 0}
    unlocked_next = []
    if active_path:
        for c in active_path["courses"]:
            if c["id"] in completed or c["id"] in skipped:
                continue
            if is_unlocked(c, completed, skipped):
                unlocked_next.append({"id": c["id"], "title": c["title"], "hours": c["hours"], "skills": c["skills"], "prerequisites": c["prerequisites"]})
    return {
        "name": user.get("name"),
        "goal": user.get("goal") or "",
        "interests": user.get("interests") or "",
        "experienceLevel": user.get("experienceLevel"),
        "declaredSkills": user.get("skills", []),
        "xp": user.get("xp", 0),
        "badges": [b["code"] for b in user.get("badges", [])],
        "activePath": {
            "id": active_path["id"], "title": active_path["title"], "category": active_path["category"],
            "description": active_path["description"], "totalCourses": len(active_path["courses"]),
            "totalHours": active_path["totalHours"], "skills": active_path["skills"],
        } if active_path else None,
        "completedCourses": [{"id": c["id"], "title": c["title"], "skills": c["skills"]} for c in (active_path["courses"] if active_path else []) if c["id"] in completed],
        "skippedCourses": [{"id": c["id"], "title": c["title"], "skills": c["skills"]} for c in (active_path["courses"] if active_path else []) if c["id"] in skipped],
        "acquiredSkills": gap["acquired_skills"],
        "missingSkills": gap["missing_skills"],
        "gapPercentage": gap["gap_percentage"],
        "nextUnlockedCourses": unlocked_next[:5],
        "enrollments": [{"pathId": e["pathId"], "completed": len(e["completedCourses"]), "skipped": len(e["skippedCourses"])} for e in user.get("enrollments", [])],
    }

ASSISTANT_SYSTEM = (
    "You are 'Ask SkillCraft AI', a concise, friendly learning coach embedded in the SkillCraft AI Learning Platform. "
    "Answer ONLY using the JSON context provided about THIS learner. If a piece of data (e.g. their goal or skills) is missing, briefly say what to update. "
    "Keep responses short: 2-5 sentences OR a tight bulleted list (no more than 5 bullets). Never invent courses, skills, or badges. "
    "When asked 'Why this path?', synthesize a reason by comparing the learner's goal, interests, declaredSkills, experienceLevel, acquiredSkills and gapPercentage against activePath.title/category/skills. Do NOT say 'the context does not specify why' — instead build the answer yourself from those signals. "
    "When asked what to learn next, pick from 'nextUnlockedCourses' (prefer the first). "
    "When asked 'can I skip X?': explain KNOWN/skip satisfies prerequisites but does NOT count as completed and does NOT grant the +50 course XP (only +10 for skipping). "
    "When asked about skill gaps, use acquiredSkills, missingSkills, and gapPercentage. "
    "Refer to the learner by name if provided. Never mention JSON or that you were given a context."
)

@router.post("/assistant/ask")
async def assistant_ask(input: AssistantInput, payload: dict = Depends(get_current_user)):
    # KEEP all your existing code here
    # including loading the user, active path, context, etc.

    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise HTTPException(status_code=503, detail="Assistant is not configured")

    user = await load_user_migrated(payload)

    active_id = user.get("activePathId") or (
        user["enrollments"][0]["pathId"]
        if user["enrollments"]
        else None
    )

    active_path = None
    if active_id:
        try:
            active_path = path_by_id(active_id)
        except HTTPException:
            active_path = None

    ctx = _build_assistant_context(user, active_path)

    import json as _json
    prompt = (
        f"LEARNER CONTEXT (JSON):\n{_json.dumps(ctx)}"
        f"\n\nQUESTION:\n{input.message.strip()}"
    )

    # REPLACE ONLY THE OLD LlmChat(...) PART WITH THIS
    client = genai.Client(api_key=api_key)

    try:
        response = await client.aio.models.generate_content(
            model="gemini-2.5-flash",
            contents=f"{ASSISTANT_SYSTEM}\n\n{prompt}",
        )
        reply = response.text
    except Exception as e:
        raise HTTPException(
            status_code=502,
            detail=f"Assistant is unavailable right now: {str(e)[:120]}"
        )

    return {"reply": reply, "activePathId": active_id}

