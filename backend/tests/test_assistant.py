"""Tests for the /api/assistant/ask Gemini-powered endpoint."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://skill-gap-analyzer-59.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"


def _email():
    return f"asst_{uuid.uuid4().hex[:10]}@example.com"


def _new_authed_session(profile=None):
    s = requests.Session()
    email = _email()
    r = s.post(f"{API}/auth/register", json={"email": email, "password": "Password123!", "name": "Asst Tester"})
    assert r.status_code == 200, r.text
    token = r.json()["token"]
    s.headers.update({"Authorization": f"Bearer {token}"})
    if profile:
        rp = s.post(f"{API}/user/profile", json=profile)
        assert rp.status_code == 200, rp.text
    return s, email


class TestAssistant:
    def test_requires_auth(self):
        r = requests.post(f"{API}/assistant/ask", json={"message": "hi"})
        assert r.status_code == 401, r.text

    def test_empty_message_400(self):
        s, _ = _new_authed_session()
        r = s.post(f"{API}/assistant/ask", json={"message": "  "})
        assert r.status_code == 400, r.text

    def test_basic_reply_shape(self):
        s, _ = _new_authed_session(profile={
            "skills": ["Python", "SQL"],
            "experienceLevel": "Beginner",
            "goal": "Become a data scientist",
            "interests": "NLP and healthcare",
        })
        r = s.post(f"{API}/assistant/ask", json={"message": "Hello, brief hi"})
        assert r.status_code == 200, r.text
        body = r.json()
        assert "reply" in body and isinstance(body["reply"], str) and body["reply"].strip()
        assert "activePathId" in body and body["activePathId"]

    def test_why_this_path_is_grounded(self):
        s, _ = _new_authed_session(profile={
            "skills": ["Python", "SQL"],
            "experienceLevel": "Beginner",
            "goal": "Become a data scientist",
            "interests": "NLP and healthcare",
        })
        r = s.post(f"{API}/assistant/ask", json={"message": "Why was this path recommended?"})
        assert r.status_code == 200, r.text
        reply = r.json()["reply"].lower()
        # Should NOT be a refusal
        assert "context does not specify" not in reply
        assert "cannot answer" not in reply
        # Should mention at least one grounding signal
        signals = ["data scientist", "python", "sql", "nlp", "healthcare", "data", "science"]
        assert any(sig in reply for sig in signals), f"No grounding signals in reply: {reply}"

    def test_what_should_i_learn_next_refs_unlocked(self):
        s, _ = _new_authed_session(profile={
            "skills": ["Python"],
            "experienceLevel": "Beginner",
            "goal": "Become a data scientist",
            "interests": "",
        })
        prog = s.get(f"{API}/user/progress").json()
        path = prog["activePath"]
        completed = set(prog["completedCourses"])
        skipped = set(prog["skippedCourses"])

        def is_unlocked(c):
            return all(req in completed or req in skipped for req in c.get("prerequisites", []))

        unlocked_next = [c for c in path["courses"] if c["id"] not in completed and c["id"] not in skipped and is_unlocked(c)]
        assert unlocked_next, "expected at least one unlocked next course"
        r = s.post(f"{API}/assistant/ask", json={"message": "What should I learn next?"})
        assert r.status_code == 200, r.text
        reply = r.json()["reply"].lower()
        assert any(c["title"].lower() in reply for c in unlocked_next), f"No unlocked course title in reply: {reply}"

    def test_skill_gaps_reference_missing(self):
        s, _ = _new_authed_session(profile={
            "skills": ["Python"],
            "experienceLevel": "Beginner",
            "goal": "Become a data scientist",
            "interests": "",
        })
        prog = s.get(f"{API}/user/progress").json()
        missing = [m.lower() for m in prog["skillGap"]["missing_skills"]]
        assert missing, "expected some missing skills for fresh data-science profile"
        r = s.post(f"{API}/assistant/ask", json={"message": "What are my skill gaps?"})
        assert r.status_code == 200
        reply = r.json()["reply"].lower()
        assert any(m in reply for m in missing), f"None of missing skills {missing[:6]} found in: {reply}"

    def test_can_i_skip_explanation(self):
        s, _ = _new_authed_session(profile={
            "skills": ["Python"],
            "experienceLevel": "Beginner",
            "goal": "Become a data scientist",
            "interests": "",
        })
        r = s.post(f"{API}/assistant/ask", json={"message": "Can I skip this course?"})
        assert r.status_code == 200
        reply = r.json()["reply"].lower()
        # Must convey: prereq satisfied, no course-complete XP (or 10 vs 50)
        assert "prerequisite" in reply or "prereq" in reply or "unlock" in reply
        assert "50" in reply or "not count" in reply or "does not count" in reply or "no xp" in reply or "10" in reply or "completed" in reply

    def test_interests_persisted_on_profile(self):
        s, _ = _new_authed_session(profile={
            "skills": ["Python"],
            "experienceLevel": "Beginner",
            "goal": "Become a data scientist",
            "interests": "computer vision and robotics",
        })
        prog = s.get(f"{API}/user/progress").json()
        assert prog["user"].get("interests") == "computer vision and robotics"
        me = s.get(f"{API}/auth/me").json()
        assert me.get("interests") == "computer vision and robotics"
