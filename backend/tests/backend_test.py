"""SkillCraft backend API tests (pytest)."""
import os
import time
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://skill-gap-analyzer-59.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"


def _email():
    return f"test_{uuid.uuid4().hex[:10]}@example.com"


def _register(session, email=None, password="Password123!", name="Tester"):
    email = email or _email()
    r = session.post(f"{API}/auth/register", json={"email": email, "password": password, "name": name})
    return r, email, password


# ---------- Auth ----------
class TestAuth:
    def test_register_success(self):
        s = requests.Session()
        r, email, _ = _register(s)
        assert r.status_code == 200, r.text
        body = r.json()
        assert "token" in body and body["token"]
        u = body["user"]
        assert u["email"] == email
        assert "_id" not in u and "password_hash" not in u and "password" not in u
        assert u["activePathId"] == "path_01"

    def test_register_duplicate(self):
        s = requests.Session()
        r, email, pwd = _register(s)
        assert r.status_code == 200
        r2 = s.post(f"{API}/auth/register", json={"email": email, "password": pwd, "name": "x"})
        assert r2.status_code == 400

    def test_login_success(self):
        s = requests.Session()
        _, email, pwd = _register(s)
        r = s.post(f"{API}/auth/login", json={"email": email, "password": pwd})
        assert r.status_code == 200
        assert r.json()["user"]["email"] == email

    def test_brute_force_lockout(self):
        s = requests.Session()
        _, email, _ = _register(s)
        # 5 wrong attempts -> account should lock; 6th -> 429
        for i in range(5):
            r = s.post(f"{API}/auth/login", json={"email": email, "password": "wrongpass"})
            assert r.status_code == 400, f"attempt {i}: {r.status_code} {r.text}"
        r6 = s.post(f"{API}/auth/login", json={"email": email, "password": "wrongpass"})
        assert r6.status_code == 429, r6.text

    def test_successful_login_clears_counter(self):
        s = requests.Session()
        _, email, pwd = _register(s)
        for _ in range(3):
            s.post(f"{API}/auth/login", json={"email": email, "password": "wrong"})
        # now correct login
        r = s.post(f"{API}/auth/login", json={"email": email, "password": pwd})
        assert r.status_code == 200
        # future wrong attempts start from zero; 5 more wrongs should still return 400 not 429
        for i in range(4):
            r = s.post(f"{API}/auth/login", json={"email": email, "password": "wrong"})
            assert r.status_code == 400


# ---------- Paths ----------
class TestPaths:
    def test_list_20(self):
        r = requests.get(f"{API}/paths")
        assert r.status_code == 200
        data = r.json()
        assert len(data) == 20
        ids = [p["id"] for p in data]
        expected = [f"path_{i:02d}" for i in range(1, 21)]
        assert ids == expected, ids

    def test_path_detail(self):
        r = requests.get(f"{API}/paths/path_01")
        assert r.status_code == 200
        p = r.json()
        for k in ("courses", "skills", "quizzes", "totalHours"):
            assert k in p
        assert len(p["courses"]) > 0


# ---------- Auth'd user flows ----------
@pytest.fixture
def auth_session():
    s = requests.Session()
    r, email, pwd = _register(s)
    token = r.json()["token"]
    s.headers.update({"Authorization": f"Bearer {token}"})
    return s, email, pwd


class TestUserFlows:
    def test_profile_recommendation(self, auth_session):
        s, _, _ = auth_session
        r = s.post(f"{API}/user/profile", json={"skills": ["python", "sql"], "experienceLevel": "Beginner", "goal": "data science"})
        assert r.status_code == 200, r.text
        body = r.json()
        assert "recommendedPath" in body and body["recommendedPath"]["id"].startswith("path_")
        assert "matchScore" in body
        assert "skillGap" in body
        # verify persisted
        prog = s.get(f"{API}/user/progress").json()
        assert prog["activePath"]["id"] == body["recommendedPath"]["id"]

    def test_activate_path_resets(self, auth_session):
        s, _, _ = auth_session
        r = s.post(f"{API}/user/activate-path/path_05")
        assert r.status_code == 200
        prog = s.get(f"{API}/user/progress").json()
        assert prog["activePath"]["id"] == "path_05"
        assert prog["completedCourses"] == [] and prog["skippedCourses"] == []

    def test_skip_and_prereq_gating(self, auth_session):
        s, _, _ = auth_session
        s.post(f"{API}/user/activate-path/path_01")
        p = requests.get(f"{API}/paths/path_01").json()
        courses = p["courses"]
        # find a course with prereqs
        gated = next((c for c in courses if c.get("prerequisites")), None)
        # Skipping gated should be blocked
        if gated:
            r = s.post(f"{API}/user/course-status", json={"courseId": gated["id"], "status": "skipped"})
            assert r.status_code == 409, r.text
        # Skip first course (no prereqs)
        first = next(c for c in courses if not c.get("prerequisites"))
        r = s.post(f"{API}/user/course-status", json={"courseId": first["id"], "status": "skipped"})
        assert r.status_code == 200
        prog = s.get(f"{API}/user/progress").json()
        assert first["id"] in prog["skippedCourses"]
        assert prog["stats"]["completedCount"] == 0
        assert prog["stats"]["skippedCount"] == 1

    def test_reject_completed_status(self, auth_session):
        s, _, _ = auth_session
        s.post(f"{API}/user/activate-path/path_01")
        p = requests.get(f"{API}/paths/path_01").json()
        first = p["courses"][0]["id"]
        r = s.post(f"{API}/user/course-status", json={"courseId": first, "status": "completed"})
        assert r.status_code == 400

    def test_quiz_flow(self, auth_session):
        s, _, _ = auth_session
        s.post(f"{API}/user/activate-path/path_01")
        p = requests.get(f"{API}/paths/path_01").json()
        first_id = p["courses"][0]["id"]
        # GET quiz - no correct field
        r = s.get(f"{API}/quiz/path_01/{first_id}")
        assert r.status_code == 200
        qz = r.json()
        assert len(qz["questions"]) == 3
        for q in qz["questions"]:
            assert "correct" not in q
            assert "options" in q and len(q["options"]) >= 2

        # Submit wrong -> failed (all index 3, correct is 0)
        r = s.post(f"{API}/quiz/submit/path_01/{first_id}", json={"answers": [3, 3, 3]})
        assert r.status_code == 200
        assert r.json()["passed"] is False
        prog = s.get(f"{API}/user/progress").json()
        assert first_id not in prog["completedCourses"]

        # Submit 1 correct -> still fail
        r = s.post(f"{API}/quiz/submit/path_01/{first_id}", json={"answers": [0, 3, 3]})
        assert r.json()["passed"] is False

        # Submit all correct -> pass
        r = s.post(f"{API}/quiz/submit/path_01/{first_id}", json={"answers": [0, 0, 0]})
        assert r.status_code == 200
        assert r.json()["passed"] is True
        prog = s.get(f"{API}/user/progress").json()
        assert first_id in prog["completedCourses"]
        assert prog["stats"]["completedCount"] >= 1
        assert prog["stats"]["completedHours"] > 0

    def test_quiz_gated_prereqs(self, auth_session):
        s, _, _ = auth_session
        s.post(f"{API}/user/activate-path/path_01")
        p = requests.get(f"{API}/paths/path_01").json()
        gated = next((c for c in p["courses"] if c.get("prerequisites")), None)
        if not gated:
            pytest.skip("No gated course in path_01")
        r = s.get(f"{API}/quiz/path_01/{gated['id']}")
        assert r.status_code == 409

    def test_user_isolation(self):
        s1 = requests.Session()
        r1, _, _ = _register(s1)
        t1 = r1.json()["token"]
        s1.headers.update({"Authorization": f"Bearer {t1}"})

        s2 = requests.Session()
        r2, _, _ = _register(s2)
        t2 = r2.json()["token"]
        s2.headers.update({"Authorization": f"Bearer {t2}"})

        s1.post(f"{API}/user/activate-path/path_01")
        p = requests.get(f"{API}/paths/path_01").json()
        first_id = p["courses"][0]["id"]
        s1.post(f"{API}/quiz/submit/path_01/{first_id}", json={"answers": [0, 0, 0]})

        p1 = s1.get(f"{API}/user/progress").json()
        p2 = s2.get(f"{API}/user/progress").json()
        assert first_id in p1["completedCourses"]
        assert first_id not in p2["completedCourses"]
