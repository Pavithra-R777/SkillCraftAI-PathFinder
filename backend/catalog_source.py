import json
import re
from pathlib import Path
from urllib.request import urlopen

SOURCE_URL = "https://customer-assets-4nw71qhi.emergentagent.net/job_3dd8ba46-9999-4b91-a437-bfa626e04431/artifacts/q6wc84au_index1.html"

def _quiz(node):
    skill = node["skills"][0]
    answer_type = "Project" if node["type"] == "project" else "Course"
    values = [str(node["hours"]), str(node["hours"] + 5), str(max(2, node["hours"] - 4)), str(node["hours"] + 9)]
    return [
        {"question": f"Which skill is primarily targeted by {node['title']}?", "options": [skill, "Communication", "Research", "Leadership"], "correct": 0},
        {"question": f"What type of learning unit is {node['title']}?", "options": [answer_type, "Certification", "Quiz", "Workshop"], "correct": 0},
        {"question": f"Approximately how many hours does {node['title']} require to complete?", "options": values, "correct": 0},
    ]

def _normalize(raw):
    output = []
    for path in raw:
        courses = []
        quizzes = {}
        for milestone in path["milestones"]:
            for node in milestone["nodes"]:
                course = {"id": node["id"], "title": node["title"], "description": node.get("description", ""),
                          "skills": node["skills"], "hours": node["hours"], "type": node["type"],
                          "prerequisites": node.get("prereqs", []), "milestone": milestone["title"]}
                courses.append(course)
                quizzes[node["id"]] = _quiz(node)
        output.append({"id": path["id"], "title": path["title"], "category": path["domain"],
                       "description": path["description"], "skills": path["target_skills"],
                       "totalHours": sum(course["hours"] for course in courses), "courses": courses, "quizzes": quizzes,
                       "milestones": path["milestones"]})
    return output

def load_catalog():
    try:
        html = urlopen(SOURCE_URL, timeout=10).read().decode("utf-8")
        match = re.search(r"(?:const|let|var)\s+CATALOG\s*=\s*(\[.*?\])\s*;", html, re.S)
        if match:
            catalog = _normalize(json.loads(match.group(1)))
            if len(catalog) == 20:
                return catalog
    except Exception:
        pass
    with open(Path(__file__).parent / "paths_data.json", "r") as file:
        return json.load(file)

ALL_PATHS = load_catalog()