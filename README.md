# SkillCraft AI — Personalized Learning Path Platform

An AI-powered learning platform that recommends the best learning path from 20 expert-crafted tracks using **TF-IDF + cosine similarity**, performs **skill-gap analysis**, generates a **sequential roadmap with prerequisite gating**, and validates course mastery through **3-question quiz gates**. Progress persists per user in MongoDB.

## Tech Stack
- **Frontend**: React 19, Tailwind CSS, lucide-react, sonner (toasts), axios
- **Backend**: FastAPI, Motor (async MongoDB), PyJWT, bcrypt, scikit-learn (TF-IDF)
- **Database**: MongoDB
- **Auth**: JWT (cookie + Authorization header) with brute-force lockout

## Features
- Email/password authentication with 5-attempt brute-force lockout (15-minute cooldown)
- 20 imported learning paths (`path_01`–`path_20`) with full course/skill/prerequisite/quiz data
- TF-IDF + cosine recommendation from user skills + goal + experience level
- Skill-gap analysis that **updates live** as courses are completed or marked KNOWN
- Sequential roadmap with prerequisite unlocking (completed **OR** skipped satisfies prereqs)
- KNOWN / Not-Mandatory skip semantics (satisfies prereqs, does not inflate completion metrics)
- 3-question quiz gate — must score ≥ 2/3 to complete a course
- Live analytics: progress %, completed hours, acquired skills, unlocked courses
- Browse All 20 Paths + Activate Path from the catalog
- Per-user MongoDB persistence (progress survives logout/login)

---

## Prerequisites
Install the following on your machine before starting:

| Tool | Version | Notes |
|------|---------|-------|
| Python | 3.11+ | Backend runtime |
| Node.js | 18+ | Frontend runtime |
| Yarn | 1.22+ | Use `yarn`, not `npm` |
| MongoDB | 6.0+ | Local or Atlas cluster |
| Git | any | To clone the repo |

---

## 1. Clone the Repository
```bash
git clone https://github.com/Pavithra-R777/SkillCraftAI.git
cd SkillCraftAI
```

## 2. Start MongoDB
**Option A — Local install** (macOS/Linux):
```bash
# macOS (Homebrew)
brew services start mongodb-community

# Ubuntu/Debian
sudo systemctl start mongod
```

**Option B — Docker** (one-liner):
```bash
docker run -d --name skillcraft-mongo -p 27017:27017 mongo:6
```

**Option C — MongoDB Atlas**: create a free cluster and copy the connection string.

---

## 3. Backend Setup
```bash
cd backend

# Create and activate a virtual environment
python3 -m venv venv
source venv/bin/activate           # Windows: venv\Scripts\activate

# Install Python dependencies
pip install -r requirements.txt
```

### Create `backend/.env`
```env
MONGO_URL="mongodb://localhost:27017"
DB_NAME="skillcraft"
CORS_ORIGINS="http://localhost:3000"
JWT_SECRET="replace-with-a-long-random-string"
```
Generate a strong JWT secret:
```bash
python3 -c "import secrets; print(secrets.token_hex(32))"
```

### Run the backend
```bash
uvicorn server:app --host 0.0.0.0 --port 8001 --reload
```
Backend will be live at **http://localhost:8001** with docs at **http://localhost:8001/docs**.

---

## 4. Frontend Setup
Open a new terminal:
```bash
cd frontend

# Install dependencies (must use yarn)
yarn install
```

### Create `frontend/.env`
```env
REACT_APP_BACKEND_URL=http://localhost:8001
```

### Run the frontend
```bash
yarn start
```
App will open at **http://localhost:3000**.

---

## 5. Try It Out
1. Open http://localhost:3000
2. Click **Register**, create an account
3. You land on **Browse All 20 Paths** — click **Activate Path** on any card
4. Head to **My Roadmap** — mark a known course as **KNOWN / Skip**, or click **Take 3-Q Quiz**
5. Pass the quiz (2/3 correct) → watch the **Dashboard** stats and **Skill Gap** update instantly
6. Log out and log back in — your progress persists

---

## Project Structure
```
SkillCraftAI/
├── backend/
│   ├── server.py              FastAPI app, CORS, MongoDB, startup indexes
│   ├── routes.py              All /api endpoints (auth, paths, profile, progress, quiz)
│   ├── models.py              Pydantic request schemas
│   ├── recommendation.py      TF-IDF + cosine recommender, skill-gap analysis
│   ├── catalog_source.py      Loads 20 paths from source with local fallback
│   ├── paths_data.json        Local catalog fallback
│   ├── requirements.txt
│   └── tests/backend_test.py  Pytest suite (14 tests)
├── frontend/
│   ├── src/
│   │   ├── App.js             SPA — auth, dashboard, roadmap, browse, profile, quiz modal
│   │   ├── index.css, App.css Tailwind styling
│   │   └── components/ui/     Shadcn UI components
│   ├── package.json
│   └── tailwind.config.js
└── README.md
```

---

## Key API Endpoints
All routes are prefixed with `/api`.

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Create account, returns JWT |
| POST | `/api/auth/login` | Login, returns JWT (5-attempt lockout) |
| POST | `/api/auth/logout` | Clears session cookie |
| GET | `/api/auth/me` | Current user profile |
| GET | `/api/paths` | List all 20 learning paths |
| GET | `/api/paths/{path_id}` | Path detail with courses + quizzes |
| POST | `/api/user/profile` | Update skills/goal, get TF-IDF recommendation |
| POST | `/api/user/activate-path/{path_id}` | Activate a path |
| GET | `/api/user/progress` | Full progress + live skill gap + analytics |
| POST | `/api/user/course-status` | Skip or reset a course (status: `skipped` / `reset`) |
| GET | `/api/quiz/{path_id}/{course_id}` | Fetch 3-question quiz |
| POST | `/api/quiz/submit/{path_id}/{course_id}` | Submit answers, ≥2/3 completes the course |

---

## Running Tests
```bash
cd backend
pytest tests/backend_test.py -v
```

---

## Troubleshooting

**Backend cannot connect to MongoDB**
- Ensure `mongod` is running and `MONGO_URL` in `backend/.env` is correct.
- Test: `mongosh mongodb://localhost:27017`

**Frontend cannot reach backend / CORS error**
- Confirm `REACT_APP_BACKEND_URL` in `frontend/.env` matches your backend URL exactly (no trailing slash).
- Confirm `CORS_ORIGINS` in `backend/.env` includes your frontend URL (`http://localhost:3000`).
- Restart both servers after editing any `.env` file.

**Locked out during testing**
- After 5 wrong password attempts you're locked for 15 minutes. Clear it manually:
  ```bash
  mongosh skillcraft --eval "db.login_attempts.deleteMany({})"
  ```

**`npm` errors**
- Use `yarn` for the frontend — this project is Yarn-managed.

---

## License
MIT — feel free to fork, modify, and use.
