# SkillCraft AI — Personalized Learning Path Platform

An AI-powered learning platform. Pick from **20 expert-crafted paths**, get an AI recommendation using **TF-IDF + cosine similarity**, follow a **sequential roadmap** with prerequisite gating, unlock courses via **3-question quiz gates**, and earn **XP + badges** as you progress. Enroll in as many paths as you want — each keeps its own progress.

## Tech Stack
- **Frontend**: React 19, Tailwind CSS, lucide-react, sonner, axios
- **Backend**: FastAPI, Motor (async MongoDB), PyJWT, bcrypt, scikit-learn (TF-IDF)
- **Database**: MongoDB
- **Auth**: JWT (cookie + Authorization header) with 5-attempt brute-force lockout

## Features
- Email/password authentication with 5-attempt brute-force lockout (15-minute cooldown)
- 20 imported learning paths (`path_01`–`path_20`) — courses, skills, prerequisites, quizzes
- **Multi-path enrollment** — enroll in unlimited paths, switch active path anytime, per-path progress
- TF-IDF + cosine recommendation from your skills, goal and experience level
- **Live skill-gap analysis** — updates every time you complete or KNOW a course
- Prerequisite unlocking: completed **OR** skipped satisfies prereqs
- KNOWN / Not-Mandatory skip semantics (satisfies prereqs, does not inflate completion metrics)
- 3-question quiz gate — must score ≥ 2/3 to complete a course
- **XP system** — +50 per course completed, +10 per KNOWN skip, +100 bonus on path completion
- **Badges** — First Course, First Path, 5 Courses, 10 Courses, Skill Master, Speed Learner
- Live analytics: progress %, hours, acquired skills, unlocked courses, XP, badges
- Per-user MongoDB persistence — progress survives logout/login

---

# Set Up Locally with VSCode — Line by Line

Follow these steps in order. If any step fails, jump to the **Troubleshooting** section at the bottom.

## Step 1 — Install the Required Software (One-Time)
You only do this once on your machine.

1. Install **VSCode**: https://code.visualstudio.com/download
2. Install **Python 3.11+**: https://www.python.org/downloads/ (during install, tick "Add Python to PATH")
3. Install **Node.js 18+**: https://nodejs.org/en/download
4. Install **Yarn**: open a terminal and run `npm install -g yarn`
5. Install **Git**: https://git-scm.com/downloads
6. Install **MongoDB Community Server**: https://www.mongodb.com/try/download/community — or the one-liner Docker option below.

## Step 2 — Clone the Repository
1. Open VSCode.
2. Press **`Ctrl+Shift+P`** (Mac: `Cmd+Shift+P`) → type `Git: Clone` → Enter.
3. Paste `https://github.com/Pavithra-R777/SkillCraftAI.git` → Enter.
4. Pick a folder to save it in.
5. When VSCode asks *"Open the cloned repository?"* → click **Open**.

## Step 3 — Install Recommended VSCode Extensions
1. When you open the project VSCode should prompt: *"This workspace has extension recommendations"* → click **Install All**.
2. If it doesn't, press **`Ctrl+Shift+X`**, search these one by one and Install each:
   - `Python` (Microsoft)
   - `Pylance`
   - `ESLint`
   - `Prettier`
   - `Tailwind CSS IntelliSense`
   - `MongoDB for VS Code`
   - `REST Client` (optional, for testing the API)

## Step 4 — Start MongoDB
Pick **one** of these:

**Option A — Native install** (macOS/Linux):
```bash
# macOS (Homebrew)
brew services start mongodb-community
# Ubuntu/Debian
sudo systemctl start mongod
```

**Option B — Windows**: MongoDB installer sets up a Windows service that starts automatically. If it doesn't, open Services → find "MongoDB Server" → Start.

**Option C — Docker (one command, no install)**:
```bash
docker run -d --name skillcraft-mongo -p 27017:27017 mongo:6
```

**Option D — MongoDB Atlas (free cloud, no local install)**:
1. Sign up at https://www.mongodb.com/atlas
2. Create a free M0 cluster
3. Click **Connect** → **Drivers** → copy the connection string (starts with `mongodb+srv://`)
4. Use that string as `MONGO_URL` in Step 5.

## Step 5 — Set Up the Backend
1. In VSCode, press **`` Ctrl+` ``** (backtick) to open the integrated terminal.
2. Change into the backend folder:
   ```bash
   cd backend
   ```
3. Create a Python virtual environment:
   ```bash
   python3 -m venv venv
   ```
   (Windows: `python -m venv venv`)
4. Activate it:
   - macOS/Linux: `source venv/bin/activate`
   - Windows PowerShell: `venv\Scripts\Activate.ps1`
   - Windows Cmd: `venv\Scripts\activate.bat`
5. Install Python dependencies:
   ```bash
   pip install -r requirements.txt
   ```
6. **Create `backend/.env`** — in VSCode, right-click the `backend` folder → **New File** → name it `.env` → paste:
   ```env
   MONGO_URL="mongodb://localhost:27017"
   DB_NAME="skillcraft"
   CORS_ORIGINS="http://localhost:3000"
   JWT_SECRET="replace-with-a-long-random-string"
   GEMINI_API_KEY=your_key_here
   ```
   Generate a strong `JWT_SECRET`:
   ```bash
   python3 -c "import secrets; print(secrets.token_hex(32))"
   ```
   Paste the output as the value.
7. Tell VSCode to use this venv:
   - Press **`Ctrl+Shift+P`** → type `Python: Select Interpreter` → pick the one inside `backend/venv`.

## Step 6 — Set Up the Frontend
1. Open a **second** terminal in VSCode: click the **+** icon in the terminal tab bar (leave the backend one open).
2. Change into the frontend folder:
   ```bash
   cd frontend
   ```
3. Install dependencies (use `yarn`, not `npm`):
   ```bash
   yarn install
   ```
4. **Create `frontend/.env`** — right-click `frontend` → **New File** → name it `.env` → paste:
   ```env
   REACT_APP_BACKEND_URL=http://localhost:8001
   ```

## Step 7 — Run the App (Two Ways)

### Way A — Press F5 (recommended, uses the pre-configured launch profile)
1. Click the **Run and Debug** icon in the left sidebar (▶️ with a bug).
2. At the top, choose **"SkillCraft: Backend + Frontend"** from the dropdown.
3. Press **`F5`**.
4. Two servers start:
   - Backend → http://localhost:8001 (API docs at http://localhost:8001/docs)
   - Frontend → http://localhost:3000 (opens automatically in your browser)

### Way B — Run manually in two terminals
Backend terminal (venv active, in `backend/`):
```bash
uvicorn server:app --host 0.0.0.0 --port 8001 --reload
```
Frontend terminal (in `frontend/`):
```bash
yarn start
```

## Step 8 — Try It Out
1. Open http://localhost:3000
2. Click **Register** → create an account
3. You'll land on **Browse All 20 Paths** — click **Enroll & Activate** on any card
4. Enroll in a second path too — you'll see both in the **Dashboard → My Enrolled Paths** panel
5. Open **My Roadmap** — click **Mark Known / Skip** or **Take 3-Q Quiz**
6. Pass a quiz (≥ 2/3 correct) → toast pops with **+50 XP** and any new **badge**
7. Watch the Dashboard stats + Skill Gap update instantly
8. Log out, log back in — progress persists per path

---

## Project Structure
```
SkillCraftAI/
├── .vscode/
│   ├── launch.json          Press F5 to run both servers
│   ├── settings.json        Formatter + Python interpreter config
│   └── extensions.json      Recommended VSCode extensions
├── backend/
│   ├── server.py            FastAPI app, CORS, MongoDB, startup indexes
│   ├── routes.py            All /api endpoints (auth, paths, enrollment, quiz, XP, badges)
│   ├── models.py            Pydantic request schemas
│   ├── recommendation.py    TF-IDF + cosine recommender, skill-gap analysis
│   ├── catalog_source.py    Loads 20 paths from source with local fallback
│   ├── paths_data.json      Local catalog fallback
│   ├── requirements.txt
│   └── tests/backend_test.py  Pytest suite
├── frontend/
│   ├── src/
│   │   ├── App.js           SPA: auth, dashboard (XP+badges+enrollments), roadmap, browse, profile, quiz modal
│   │   ├── index.css / App.css
│   │   └── components/ui/
│   ├── package.json
│   └── tailwind.config.js
└── README.md
```

## Key API Endpoints (all prefixed `/api`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Create account, returns JWT |
| POST | `/api/auth/login` | Login, returns JWT (5-attempt lockout) |
| POST | `/api/auth/logout` | Clears session |
| GET | `/api/auth/me` | Current user profile |
| GET | `/api/paths` | List all 20 learning paths |
| GET | `/api/paths/{path_id}` | Path detail |
| POST | `/api/user/profile` | Update skills/goal → TF-IDF recommendation → auto-enroll in recommended path |
| POST | `/api/user/enroll/{path_id}` | Enroll in a path (does not affect existing enrollments) |
| POST | `/api/user/activate-path/{path_id}` | Switch active path (auto-enrolls if needed, keeps progress) |
| POST | `/api/user/unenroll/{path_id}` | Remove an enrollment |
| GET | `/api/user/enrollments` | List all enrollments with per-path progress |
| GET | `/api/user/progress` | Full progress: active path + skill gap + XP + badges + all enrollments |
| POST | `/api/user/course-status` | Skip or reset a course (status: `skipped` / `reset`) |
| GET | `/api/quiz/{path_id}/{course_id}` | Fetch 3-question quiz |
| POST | `/api/quiz/submit/{path_id}/{course_id}` | Submit answers, ≥ 2/3 completes course, awards XP + badges |

## XP & Badge Rules
| Action | XP |
|--------|----|
| Complete a course (pass quiz) | +50 |
| Mark a course KNOWN / skip it | +10 |
| Complete an entire path (all courses done or skipped) | +100 bonus |

| Badge | How to Earn |
|-------|-------------|
| First Course | Complete your first course |
| First Path | Complete a whole path |
| 5 Courses | Complete 5 courses total |
| 10 Courses | Complete 10 courses total |
| Skill Master | Acquire every skill on an enrolled path |
| Speed Learner | Complete 5 courses within 24 hours |

## Running Tests
```bash
cd backend
pytest tests/backend_test.py -v
```

---

## Troubleshooting

**Backend won't start — "MONGO_URL not set"**
- Check `backend/.env` exists in the `backend/` folder (not the project root) and has `MONGO_URL="..."` with quotes.
- Restart the backend after any `.env` change.

**Backend can't connect to MongoDB**
- Is Mongo running? Test with `mongosh mongodb://localhost:27017` (or the Docker option in Step 4).
- If using Atlas, whitelist your IP in Atlas → Network Access.

**Frontend shows "Network Error" / CORS error**
- Confirm `REACT_APP_BACKEND_URL` in `frontend/.env` matches your backend URL (no trailing slash).
- Confirm `CORS_ORIGINS` in `backend/.env` includes `http://localhost:3000`.
- Restart both servers after editing any `.env`.

**Locked out after wrong passwords**
- 5 wrong attempts → 15-min lock. Clear it:
  ```bash
  mongosh skillcraft --eval "db.login_attempts.deleteMany({})"
  ```

**"yarn: command not found"**
- Run `npm install -g yarn` once. If PATH still doesn't pick it up, restart VSCode.

**F5 does nothing / can't find launch profile**
- In VSCode, open the folder that contains the `.vscode/` folder (not a parent folder).
- Reload window: `Ctrl+Shift+P` → `Developer: Reload Window`.

**`npm install` errors on the frontend**
- Use `yarn install`, not `npm install` — this project is Yarn-managed.

---

## License
MIT — feel free to fork, modify, and use.
