import json
from pathlib import Path
from recommendation import recommend_path, perform_skill_gap_analysis

ROOT_DIR = Path(__file__).parent
with open(ROOT_DIR / 'paths_data.json', 'r') as f:
    ALL_PATHS = json.load(f)

def test_recommendation():
    res = recommend_path(["Python", "Pandas", "Scikit-Learn"], "Build AI models", "Intermediate")
    assert "recommended_path" in res
    assert res["recommended_path"]["id"] == "path-2" # AI & ML path

def test_skill_gap():
    path = ALL_PATHS[0]
    gap = perform_skill_gap_analysis(["JavaScript", "HTML"], path)
    assert "CSS" in gap["missing_skills"]
    assert "JavaScript" in gap["acquired_skills"]
