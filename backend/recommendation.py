import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
import json
from pathlib import Path
from catalog_source import ALL_PATHS

ROOT_DIR = Path(__file__).parent
def recommend_path(user_skills: list, user_goal: str, experience_level: str):
    """
    TF-IDF + Cosine similarity recommendation logic matching index1.html
    """
    # Create corpus combining skills and description for each path
    corpus = []
    for path in ALL_PATHS:
        path_text = f"{path['title']} {path['category']} {path['description']} " + " ".join(path['skills'])
        for course in path['courses']:
            path_text += f" {course['title']} {course['description']} " + " ".join(course['skills'])
        corpus.append(path_text)
    
    # User profile text
    skills_str = " ".join(user_skills)
    user_text = f"{user_goal} {experience_level} {skills_str}"
    
    documents = corpus + [user_text]
    
    vectorizer = TfidfVectorizer(stop_words='english')
    tfidf_matrix = vectorizer.fit_transform(documents)
    
    # Cosine similarity between user profile (last document) and all paths
    user_vector = tfidf_matrix[-1]
    path_vectors = tfidf_matrix[:-1]
    
    similarities = cosine_similarity(user_vector, path_vectors).flatten()
    
    best_idx = int(np.argmax(similarities))
    match_score = float(similarities[best_idx])
    
    # Ensure score is formatted nicely (e.g., 70% to 98%)
    normalized_score = min(max(int(match_score * 100 + 40), 75), 98)
    
    selected_path = ALL_PATHS[best_idx]
    
    return {
        "recommended_path": selected_path,
        "match_score": normalized_score,
        "all_similarities": {ALL_PATHS[i]['id']: float(similarities[i]) for i in range(len(ALL_PATHS))}
    }

def perform_skill_gap_analysis(user_skills: list, path: dict):
    """
    Analyzes skills the user has vs skills missing for the path
    """
    user_skills_lower = [s.lower().strip() for s in user_skills]
    path_skills = path['skills']
    
    acquired = []
    missing = []
    
    for skill in path_skills:
        if any(us in skill.lower() or skill.lower() in us for us in user_skills_lower):
            acquired.append(skill)
        else:
            missing.append(skill)
            
    return {
        "acquired_skills": acquired,
        "missing_skills": missing,
        "gap_percentage": int((len(missing) / max(len(path_skills), 1)) * 100)
    }
