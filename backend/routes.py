from fastapi import APIRouter, HTTPException, Depends, Header, Request, Response
from typing import Optional
from datetime import datetime, timedelta, timezone
from pathlib import Path
import json
import os
import uuid
import bcrypt
import jwt

from models import UserRegister, UserLogin, ProfileSetup, QuizSubmit, ProgressUpdate
from catalog_source import ALL_PATHS
from recommendation import recommend_path, perform_skill_gap_analysis

router = APIRouter()
JWT_ALGORITHM = "HS256"

def db():
    from server import db as database
    return database

def secret():
    return os.environ["JWT_SECRET"]

def public_user(user):
    return {k: v for k, v in user.items() if k not in {"_id", "password", "password_hash"}}

def token_for(user):
    return jwt.encode({"userId": user["userId"], "email": user["email"], "type": "access",
                       "exp": datetime.now(timezone.utc) + timedelta(minutes=30)}, secret(), algorithm=JWT_ALGORITHM)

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
    response.set_cookie("access_token", token, httponly=True, secure=True, samesite="none", max_age=1800, path="/")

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

def progress_payload(user, path):
    completed = user.get("completedCourses", [])
    skipped = user.get("skippedCourses", [])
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
    return {"user": public_user(user), "activePath": path, "completedCourses": completed,
            "skippedCourses": skipped, "stats": stats, "skillGap": gap,
            "analytics": {"acquiredSkills": acquired, "unlockedCourses": [c["id"] for c in courses if is_unlocked(c, completed, skipped)]}}

@router.post("/auth/register")
async def register(input: UserRegister, response: Response):
    database = db()
    email = input.email.strip().lower()
    if await database.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Email already registered")
    user = {"userId": str(uuid.uuid4()), "email": email, "password_hash": bcrypt.hashpw(input.password.encode(), bcrypt.gensalt()).decode(),
            "name": input.name or "Learner", "skills": [], "experienceLevel": "Beginner", "goal": "",
            "activePathId": "path_01", "completedCourses": [], "skippedCourses": [], "createdAt": datetime.now(timezone.utc).isoformat()}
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
    user = await db().users.find_one({"userId": payload["userId"]})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return public_user(user)

@router.get("/paths")
async def get_all_paths():
    return ALL_PATHS

@router.get("/paths/{path_id}")
async def get_path_detail(path_id: str):
    return path_by_id(path_id)

@router.post("/user/profile")
async def update_profile(input: ProfileSetup, payload=Depends(verify_jwt)):
    result = recommend_path(input.skills, input.goal, input.experienceLevel)
    path = result["recommended_path"]
    await db().users.update_one({"userId": payload["userId"]}, {"$set": {"skills": input.skills, "experienceLevel": input.experienceLevel, "goal": input.goal, "activePathId": path["id"], "completedCourses": [], "skippedCourses": []}})
    return {"message": "Profile updated and path recommended successfully", "recommendedPath": path, "matchScore": result["match_score"], "skillGap": perform_skill_gap_analysis(input.skills, path)}

@router.post("/user/activate-path/{path_id}")
async def activate_path(path_id: str, payload=Depends(verify_jwt)):
    path = path_by_id(path_id)
    await db().users.update_one({"userId": payload["userId"]}, {"$set": {"activePathId": path_id, "completedCourses": [], "skippedCourses": []}})
    return {"message": f"Activated path: {path['title']}", "activePath": path, "skillGap": perform_skill_gap_analysis([], path)}

@router.get("/user/progress")
async def get_user_progress(payload=Depends(verify_jwt)):
    user = await db().users.find_one({"userId": payload["userId"]})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return progress_payload(user, path_by_id(user.get("activePathId") or "path_01"))

@router.post("/user/course-status")
async def update_course_status(input: ProgressUpdate, payload=Depends(verify_jwt)):
    database = db()
    user = await database.users.find_one({"userId": payload["userId"]})
    path = path_by_id(user.get("activePathId") or "path_01")
    course = course_by_id(path, input.courseId)
    completed, skipped = user.get("completedCourses", []), user.get("skippedCourses", [])
    if input.status == "skipped":
        if not is_unlocked(course, completed, skipped):
            raise HTTPException(status_code=409, detail="Complete or skip prerequisites first")
        if input.courseId not in skipped: skipped.append(input.courseId)
        if input.courseId in completed: completed.remove(input.courseId)
    elif input.status == "reset":
        completed = [x for x in completed if x != input.courseId]
        skipped = [x for x in skipped if x != input.courseId]
    else:
        raise HTTPException(status_code=400, detail="Courses are completed only after passing the quiz")
    await database.users.update_one({"userId": payload["userId"]}, {"$set": {"completedCourses": completed, "skippedCourses": skipped}})
    return {"message": "Course status updated", "completedCourses": completed, "skippedCourses": skipped}

@router.get("/quiz/{path_id}/{course_id}")
async def get_quiz(path_id: str, course_id: str, payload=Depends(verify_jwt)):
    path = path_by_id(path_id)
    course_by_id(path, course_id)
    user = await db().users.find_one({"userId": payload["userId"]})
    if not is_unlocked(course_by_id(path, course_id), user.get("completedCourses", []), user.get("skippedCourses", [])):
        raise HTTPException(status_code=409, detail="Complete or skip prerequisites first")
    return {"courseId": course_id, "questions": [{"question": q["question"], "options": q["options"]} for q in path.get("quizzes", {}).get(course_id, [])]}

@router.post("/quiz/submit/{path_id}/{course_id}")
async def submit_quiz(path_id: str, course_id: str, input: QuizSubmit, payload=Depends(verify_jwt)):
    database = db(); path = path_by_id(path_id); course = course_by_id(path, course_id)
    quiz = path.get("quizzes", {}).get(course_id, [])
    if len(input.answers) != len(quiz):
        raise HTTPException(status_code=400, detail="Answer all three questions")
    user = await database.users.find_one({"userId": payload["userId"]})
    if not is_unlocked(course, user.get("completedCourses", []), user.get("skippedCourses", [])):
        raise HTTPException(status_code=409, detail="Complete or skip prerequisites first")
    score = sum(1 for i, answer in enumerate(input.answers) if answer == quiz[i]["correct"])
    passed = score >= 2
    completed, skipped = user.get("completedCourses", []), user.get("skippedCourses", [])
    if passed:
        if course_id not in completed: completed.append(course_id)
        skipped = [x for x in skipped if x != course_id]
        await database.users.update_one({"userId": payload["userId"]}, {"$set": {"completedCourses": completed, "skippedCourses": skipped}})
    return {"passed": passed, "score": score, "total": len(quiz), "message": f"Passed with {score}/3!" if passed else f"Failed with {score}/3. Need at least 2/3 to pass.", "completedCourses": completed}