from enum import Enum
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field, EmailStr, field_validator, validator
from uuid import UUID, uuid4
from datetime import datetime

class EmployeeCountEnum(str, Enum):
    one_to_50 = "1-50"
    fifty_one_to_200 = "51-200"
    two_hundred_one_to_500 = "201-500"
    five_hundred_one_to_1000 = "501-1000"
    one_thousand_one_to_2000 = "1001-2000"
    two_thousand_plus = "2000+"

class RoleEnum(str, Enum):
    super_admin = "Super Admin"
    hr_head = "HR Head"
    hr_manager = "HR Manager"
    hiring_manager = "Hiring Manager"
    interviewer = "Interviewer"
    candidate = "Candidate"

class JobStatusEnum(str, Enum):
    draft = "Draft"
    published = "Published"
    in_progress = "In Progress"
    on_hold = "On Hold"
    closed = "Closed"

class CandidateStatusEnum(str, Enum):
    sourced = "Sourced"
    invited = "Invited"
    applied = "Applied"
    assessment_pending = "Assessment Pending"
    assessment_completed = "Assessment Completed"
    interview_scheduled = "Interview Scheduled" # New
    interview_completed = "Interview Completed" # New
    offer_extended = "Offer Extended" # New
    offer_accepted = "Offer Accepted" # New
    rejected = "Rejected"

class Department(BaseModel):
    id: UUID = Field(default_factory=uuid4)
    name: str
    memberCount: int = 0
    organization_id: Optional[UUID] = None # Optional for creation payload, set by backend
    managerId: Optional[str] = None
    parent_department_id: Optional[str] = None

class Organization(BaseModel):
    id: UUID = Field(default_factory=uuid4)
    name: str
    domain: Optional[str] = None
    linkedin_url: Optional[str] = None
    employees: Optional[EmployeeCountEnum] = None
    industry: Optional[str] = None
    logo: Optional[str] = None
    website: Optional[str] = None # Added
    settings: Optional[Dict[str, Any]] = None
    created_at: datetime = Field(default_factory=datetime.now)
    updated_at: datetime = Field(default_factory=datetime.now)

    @field_validator('settings', mode='before')
    @classmethod
    def parse_settings(cls, v):
        if isinstance(v, str):
            try:
                import json
                return json.loads(v)
            except:
                return {} # Default to empty dict if failed
        return v

class OrganizationCreate(BaseModel):
    name: str
    domain: Optional[str] = None
    linkedin_url: Optional[str] = None
    industry: Optional[str] = None
    logo: Optional[str] = None
    employees: Optional[EmployeeCountEnum] = None

class User(BaseModel):
    id: UUID = Field(default_factory=uuid4)
    email: EmailStr
    name: Optional[str] = None
    role: RoleEnum = RoleEnum.candidate
    organization_id: Optional[List[UUID]] = None
    avatar_url: Optional[str] = None
    meeting_url: Optional[str] = None # Cal.com or other meeting link (legacy)
    cal_key: Optional[str] = None
    cal_username: Optional[str] = None
    is_active: bool = True
    created_at: datetime = Field(default_factory=datetime.now)

    @field_validator('organization_id', mode='before')
    @classmethod
    def parse_org_id(cls, v):
        if v is None:
            return None
        # Backwards compatibility: if a scalar string or UUID comes back, wrap it in a list.
        if isinstance(v, (str, UUID)):
            return [v]
        return v

class Job(BaseModel):
    id: UUID = Field(default_factory=uuid4)
    organization_id: UUID
    title: str
    description: str
    department_id: Optional[UUID] = None
    seniority_level: Optional[str] = None
    skills: Optional[List[str]] = None
    
    # Job Settings
    salary_min: Optional[int] = None
    salary_max: Optional[int] = None
    salary_currency: str = "USD"
    is_salary_visible: bool = False
    
    location: Optional[str] = None
    work_arrangement: Optional[str] = "Onsite" # Remote, Hybrid, Onsite
    opening_count: int = 1
    
    screening_questions: Optional[List[Dict[str, Any]]] = None
    requirements: Optional[str] = None # Text area input
    
    status: JobStatusEnum = JobStatusEnum.draft
    created_by: UUID
    assigned_to: Optional[UUID] = None # HR Manager assignment
    hiring_manager_id: Optional[UUID] = None # Specific Hiring Manager
    hiring_manager_name: Optional[str] = None # For display

    pay_period: Optional[str] = "Annual" # Hourly, Monthly, Annual
    interview_panel: Optional[List[str]] = None # List of user IDs for interview panel
    organization: Optional[Dict[str, Any]] = None # Joined organization details
    
    embedding: Optional[List[float]] = None # Vector(3072)
    created_at: datetime = Field(default_factory=datetime.now)
    updated_at: datetime = Field(default_factory=datetime.now)

    @field_validator('embedding', mode='before')
    @classmethod
    def parse_embedding(cls, v):
        if isinstance(v, str):
            try:
                import json
                return json.loads(v)
            except:
                return []
        return v
    
    @field_validator('requirements', mode='before')
    @classmethod
    def parse_requirements(cls, v):
        # If DB returns a Dict (JSONB), convert to String for frontend Textarea
        if isinstance(v, dict):
            if not v:
                return ""
            import json
            return json.dumps(v, indent=2)
        if not v: return ""
        return v

class JobUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    department_id: Optional[UUID] = None
    seniority_level: Optional[str] = None
    skills: Optional[List[str]] = None
    salary_min: Optional[int] = None
    salary_max: Optional[int] = None
    salary_currency: Optional[str] = None
    is_salary_visible: Optional[bool] = None
    location: Optional[str] = None
    work_arrangement: Optional[str] = None
    opening_count: Optional[int] = None
    screening_questions: Optional[List[Dict[str, Any]]] = None
    requirements: Optional[str] = None
    status: Optional[JobStatusEnum] = None
    assigned_to: Optional[UUID] = None
    hiring_manager_id: Optional[UUID] = None
    interview_panel: Optional[List[str]] = None
    pay_period: Optional[str] = None
    
    @field_validator('screening_questions', mode='before')
    @classmethod
    def parse_screening_questions(cls, v):
        if isinstance(v, str):
            try:
                import json
                return json.loads(v)
            except:
                return []
        return v
    
    @field_validator('skills', mode='before')
    @classmethod
    def parse_skills(cls, v):
        if isinstance(v, str):
            # If it looks like a JSON list
            if v.strip().startswith('['):
                try:
                    import json
                    return json.loads(v)
                except:
                    pass
            # Fallback for comma-separated string
            return [s.strip() for s in v.split(',') if s.strip()]
        return v

class Candidate(BaseModel):
    id: UUID = Field(default_factory=uuid4)
    email: Optional[EmailStr] = None
    first_name: str
    last_name: str
    resume_url: Optional[str] = None
    linkedin_url: Optional[str] = None
    embedding: Optional[List[float]] = None # Vector(3072) for resume/profile matching
    created_at: datetime = Field(default_factory=datetime.now)
    updated_at: datetime = Field(default_factory=datetime.now)

class JobApplication(BaseModel):
    id: UUID = Field(default_factory=uuid4)
    candidate_id: UUID
    job_id: UUID
    organization_id: UUID
    status: str = "Applied"
    source: str = "Direct Application"
    ai_score: Optional[float] = None
    ai_rationale: Optional[str] = None
    assessment_responses: Optional[Dict[str, Any]] = None
    embedding: Optional[List[float]] = None # OpenAI Job Fit embedding Vector
    created_at: datetime = Field(default_factory=datetime.now)
    updated_at: datetime = Field(default_factory=datetime.now)
    hired_at: Optional[datetime] = None

class Assessment(BaseModel):
    id: UUID = Field(default_factory=uuid4)
    job_id: UUID
    questions: List[Dict[str, Any]]
    created_by: UUID
    is_active: bool = True
    created_at: datetime = Field(default_factory=datetime.now)

class Interview(BaseModel):
    id: UUID = Field(default_factory=uuid4)
    candidate_id: UUID
    interviewer_id: UUID
    job_id: UUID
    meeting_url: Optional[str] = None
    status: str = "Invited"
    created_at: datetime = Field(default_factory=datetime.now)
    updated_at: datetime = Field(default_factory=datetime.now)

class Feedback(BaseModel):
    id: UUID = Field(default_factory=uuid4)
    candidate_id: UUID
    interviewer_id: UUID
    job_id: UUID
    rating: int = Field(..., ge=1, le=5)
    comments: Optional[str] = None
    decision: str # Strong Hire, Hire, No Hire...
    created_at: datetime = Field(default_factory=datetime.now)

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str
    role: Optional[RoleEnum] = None

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: UUID
    email: EmailStr
    name: str
    role: str
    avatar_url: Optional[str] = None
    cal_key: Optional[str] = None
    cal_username: Optional[str] = None

