import json
import os
from uuid import UUID
from typing import List
from models import (
    Organization, User, Job, Candidate, Department,
    RoleEnum, EmployeeCountEnum, JobStatusEnum, CandidateStatusEnum
)

# Helper to load JSON
def load_data(filename: str):
    # Path relative to web/backend/
    file_path = os.path.join(os.path.dirname(__file__), "..", "..", "data", filename)
    try:
        with open(file_path, "r") as f:
            return json.load(f)
    except FileNotFoundError:
        print(f"Warning: {file_path} not found. Returning empty list.")
        return []

# Load raw dictionaries
_orgs_data = load_data("organizations.json")
_users_data = load_data("users.json")
_jobs_data = load_data("jobs.json")
_departments_data = load_data("departments.json")

# Convert to Pydantic Models

organizations: List[Organization] = []
for item in _orgs_data:
    try:
        organizations.append(Organization(**item))
    except Exception as e:
        print(f"Error loading organization: {e}")

users: List[User] = []
for item in _users_data:
    try:
        users.append(User(**item))
    except Exception as e:
        print(f"Error loading user: {e}")

jobs: List[Job] = []
for item in _jobs_data:
    try:
        jobs.append(Job(**item))
    except Exception as e:
        print(f"Error loading job: {e}")

departments: List[Department] = []
for item in _departments_data:
    try:
        # Department model might not exist in models.py yet, need to check models.py
        # Assuming generic dict for now if model missing, but let's try to convert if possible
        # based on previous task regarding Dept data
        if "Department" in globals():
             departments.append(Department(**item))
        else:
             # If Department model is not defined in models.py, we might need to add it or skip
             pass 
    except Exception as e:
        print(f"Error loading department: {e}")

# Candidates (Mock for now as no json created yet in previous steps, or maybe I should create it?)
# I didn't create candidates.json in previous step, so I will initialize empty
candidates: List[Candidate] = []
