# SkillCraft AI — Learning Path Platform

## Original Problem Statement
Convert the uploaded `index1.html` (client-side SkillCraft AI Learning Path app) into a persistent full-stack app. Preserve ALL functionality: 20 learning paths, courses, milestones, skills, prerequisites, TF-IDF/cosine recommendation, skill-gap analysis, sequential roadmap, KNOWN-not-mandatory skip semantics, prerequisite unlocking (completed OR skipped satisfies), 3-question quiz gate (≥2/3 to pass), live analytics, per-user MongoDB persistence, Browse-All-20-Paths, Activate Path.

## Stack (workspace constraint)
- Frontend: React 19 + Tailwind + lucide-react + sonner
- Backend: FastAPI + Motor (async MongoDB) + PyJWT + bcrypt + scikit-learn (TF-IDF)
- DB: MongoDB (users, login_attempts collections)
- Auth: JWT (cookie + Authorization header)

## Architecture
```
/app/backend
  server.py            FastAPI app, CORS, startup indexes
  routes.py            All /api endpoints (auth, paths, profile, progress, quiz)
  models.py            Pydantic request schemas
  catalog_source.py    Loads 20 paths (path_01..path_20) from source HTML w/ local fallback
  recommendation.py    TF-IDF + cosine recommender, skill-gap analysis
  paths_data.json      Local fallback catalog
  tests/backend_test.py  Pytest suite (14 tests, all passing)
/app/frontend/src
  App.js               Single-page app: auth + Dashboard + Roadmap + Browse + Profile + Quiz modal
```

## Core Requirements (static)
1. Email/password JWT auth; separate persistent progress per user.
2. 20 paths imported exactly from index1.html as `path_01`..`path_20`.
3. TF-IDF + cosine recommendation from skills + goal + level.
4. Skill-gap analysis (acquired vs missing).
5. Sequential roadmap with prerequisite gating.
6. KNOWN/skip satisfies prereqs but does NOT count as completed.
7. Quiz gate: 3 Qs, ≥2 correct to complete a course.
8. Live analytics (progress %, completedCount, hours, acquired skills, unlocked courses) update without refresh.
9. Browse All 20 Paths + Activate Path.

## User Personas
- New learner: registers, sets skills/goal, gets AI-recommended path, works through roadmap.
- Returning learner: logs in, resumes exact prior progress.

## Implementation Log
- 2026-02: Initial full-stack implementation of all core requirements.
- 2026-02: Fix — activePathId default aligned to `path_01` (was `path-1`, mismatched catalog IDs).
- 2026-02: Fix — brute-force login lockout added (5 failed attempts → 15-min lock via login_attempts collection; 6th attempt returns 429).
- 2026-02: Verified end-to-end via testing_agent — backend 100% (14/14 pytest), frontend 100% (Playwright full flow incl. register → browse → activate → skip/KNOWN badge → quiz pass → live analytics → re-login persistence).

## Backlog
- P2: Escalating lockout durations on repeated lock cycles (currently resets counter on lock).
- P2: Randomize quiz correct-answer index (currently generated with index 0).
- P2: Cache TF-IDF vectorizer if catalog grows beyond 20 paths.
- P2: Migrate to Node/Express/Mongoose only if user explicitly requests strict stack compliance.

## Test Credentials
See `/app/memory/test_credentials.md`. No seed account — register via UI/API.
