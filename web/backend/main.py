from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from typing import List
from uuid import UUID

from models import Job, Candidate, Organization, User, Department
import mock_data
import os

from routers import auth, jobs, organization, candidates, analytics, interviews

app = FastAPI(title="AI Recruitment Platform API")

app.include_router(auth.router)
app.include_router(jobs.router)
app.include_router(organization.router)
app.include_router(candidates.router)
app.include_router(analytics.router)
app.include_router(interviews.router)

# Force reload 5

# Trigger reload 1
# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Allow all for dev
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from fastapi.responses import HTMLResponse

@app.get("/", response_class=HTMLResponse)
def read_root():
    frontend_url = os.getenv("FRONTEND_URL", "http://localhost:3000").strip()
    return f"""
    <html>
        <head>
            <title>Redirecting...</title>
            <script>
                // This script acts as a bridge for Supabase redirects.
                // If Supabase redirects here (backend) instead of frontend, we bounce it to localhost:3000.
                
                const frontendUrl = "{frontend_url}/auth/callback";
                const hash = window.location.hash;
                const search = window.location.search;
                
                if (hash || search) {{
                    // Redirect with existing parameters
                    window.location.href = frontendUrl + search + hash;
                }} else {{
                    // Just show the welcome message if no auth params
                    document.body.innerHTML = '<h1>Hiring Assistant API</h1><p>Running...</p>';
                }}
            </script>
        </head>
        <body>
            <p>Redirecting to application...</p>
        </body>
    </html>
    """



@app.get("/api/jobs/", response_model=List[Job])
def get_jobs():
    return mock_data.jobs

@app.get("/api/candidates/", response_model=List[Candidate])
def get_candidates():
    return mock_data.candidates

@app.post("/api/jobs/", response_model=Job)
def create_job(job: Job):
    mock_data.jobs.append(job)
    return job

@app.get("/api/users/", response_model=List[User])
def get_users():
    return mock_data.users


