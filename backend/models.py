from pydantic import BaseModel, Field, ConfigDict
from typing import List, Dict, Any, Optional
import uuid
from datetime import datetime, timezone

class UserRegister(BaseModel):
    email: str
    password: str
    name: Optional[str] = "Learner"

class UserLogin(BaseModel):
    email: str
    password: str

class ProfileSetup(BaseModel):
    skills: List[str] = []
    experienceLevel: str = "Beginner"
    goal: str = "Become a full-stack developer"
    interests: Optional[str] = ""

class AssistantAsk(BaseModel):
    message: str

class QuizSubmit(BaseModel):
    answers: List[int] = [] # list of selected option indices

class ProgressUpdate(BaseModel):
    courseId: str
    status: str # "completed", "skipped", "reset"

class TokenResponse(BaseModel):
    token: str
    user: Dict[str, Any]
