from fastapi import APIRouter, HTTPException, Depends, BackgroundTasks
from enum import Enum
from typing import List, Dict, Any, Optional
from pydantic import BaseModel
from uuid import UUID, uuid4
from datetime import datetime
import json
from models import Job, JobUpdate, User, RoleEnum
from database import get_supabase, get_service_client
from routers.auth import get_current_user

router = APIRouter(
    prefix="/api/jobs",
    tags=["jobs"],
)

EDIT_ALLOWED_ROLES = {
    RoleEnum.super_admin.value,
    RoleEnum.hr_head.value,
    RoleEnum.hr_manager.value,
}

PANEL_ALLOWED_ROLES = {
    RoleEnum.super_admin.value,
    RoleEnum.hr_head.value,
    RoleEnum.hr_manager.value,
    RoleEnum.hiring_manager.value,
    RoleEnum.interviewer.value,
}


def _role_value(role: Any) -> str:
    if isinstance(role, Enum):
        return str(role.value)
    return str(role or "")


def _user_has_org_access(current_user: User, organization_id: str) -> bool:
    user_orgs = [str(org_id) for org_id in (current_user.organization_id or [])]
    return organization_id in user_orgs


def _validate_team_membership_for_job(
    organization_id: str,
    hiring_manager_id: Optional[str],
    interview_panel: Optional[List[str]],
) -> None:
    user_ids = set()
    if hiring_manager_id:
        user_ids.add(str(hiring_manager_id))
    if interview_panel:
        user_ids.update(str(member_id) for member_id in interview_panel)

    if not user_ids:
        return

    service_client = get_service_client()
    users_res = (
        service_client
        .table("users")
        .select("id, role, organization_id")
        .in_("id", list(user_ids))
        .execute()
    )
    users = users_res.data or []
    user_map = {str(row.get("id")): row for row in users}

    missing_users = [uid for uid in user_ids if uid not in user_map]
    if missing_users:
        raise HTTPException(status_code=400, detail="One or more selected team members were not found")

    for uid, row in user_map.items():
        org_ids = [str(org_id) for org_id in (row.get("organization_id") or [])]
        if organization_id not in org_ids:
            raise HTTPException(status_code=400, detail="Selected team members must belong to the same organization")

    if interview_panel:
        invalid_panel_roles = []
        for member_id in interview_panel:
            member = user_map.get(str(member_id))
            role = member.get("role") if member else None
            if role not in PANEL_ALLOWED_ROLES:
                invalid_panel_roles.append(str(member_id))
        if invalid_panel_roles:
            raise HTTPException(status_code=400, detail="Interview panel contains users with invalid roles")

@router.get("/", response_model=List[Job])
def get_jobs(
    organization_id: str = None,
    status: str = None,
    hiring_manager_id: str = None,
    interview_panel_member_id: str = None,
):
    supabase = get_supabase()
    query = supabase.table("jobs").select("*")
    if organization_id:
        query = query.eq("organization_id", organization_id)
        if status:
            query = query.eq("status", status)
    else:
        effective_status = status if status else "Published"
        query = query.eq("status", effective_status)
        query = query.order("created_at", desc=True)

    if hiring_manager_id:
        query = query.eq("hiring_manager_id", hiring_manager_id)

    if interview_panel_member_id:
        query = query.filter("interview_panel", "cs", json.dumps([str(interview_panel_member_id)]))
        
    res = query.execute()
    jobs = res.data
    
    if not jobs:
        return []
        
    # Fetch organizations mapped to these jobs
    org_ids = list(set([j["organization_id"] for j in jobs if j.get("organization_id")]))
    if org_ids:
        org_res = supabase.table("organizations").select("id, name, logo").in_("id", org_ids).execute()
        # Map DB 'logo' to API 'logo_url' to fulfill the Job Pydantic Model definition
        org_map = {o["id"]: {"id": o["id"], "name": o["name"], "logo_url": o.get("logo")} for o in org_res.data}
        for job in jobs:
            if job.get("organization_id") in org_map:
                job["organization"] = org_map[job["organization_id"]]
                
    return jobs

class SearchQuery(BaseModel):
    query: str
    organization_id: Optional[UUID] = None
    match_threshold: float = 0.5
    match_count: int = 10

@router.post("/search", response_model=List[Dict[str, Any]])
async def search_jobs(search_params: SearchQuery):
    """Semantic Hybrid search for jobs"""
    try:
        from langchain_openai import OpenAIEmbeddings
        import os
        embeddings = OpenAIEmbeddings(openai_api_key=os.getenv("OPENAI_KEY"))
        embedding = embeddings.embed_query(search_params.query)
        if not embedding:
            raise HTTPException(status_code=500, detail="Failed to generate embedding")
            
        supabase = get_supabase()
        params = {
            "query_embedding": embedding,
            "match_threshold": search_params.match_threshold,
            "match_count": search_params.match_count,
            "filter_org_id": str(search_params.organization_id) if search_params.organization_id else None
        }
        res = supabase.rpc("match_jobs", params).execute()
        return res.data
        
    except Exception as e:
        print(f"Job Search Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))
async def update_job_embedding(job_id: str, job_data: dict, token: str = None):
    try:
        from langchain_openai import OpenAIEmbeddings
        import os
        # Use authenticated client if token is provided
        if token:
            from supabase import create_client
            import os
            url: str = os.environ.get("SUPABASE_URL")
            key: str = os.environ.get("SUPABASE_KEY")
            client = create_client(url, key)
            client.postgrest.auth(token)
        else:
            client = get_supabase()
        
        # Construct rich text for embedding
        description = job_data.get('description', '')
        title = job_data.get('title', '')
        requirements = job_data.get('requirements', '')
        location = job_data.get('location', '')
        currency = job_data.get('salary_currency', 'USD')
        min_sal = job_data.get('salary_min')
        max_sal = job_data.get('salary_max')
        period = job_data.get('pay_period', 'Annual')
        
        salary_text = ""
        if min_sal and max_sal:
            salary_text = f"Salary: {min_sal} - {max_sal} {currency} ({period})"
            
        embedding_text = f"{title}\n\n{description}\n\nRequirements:\n{requirements}\n\nLocation: {location}\n{salary_text}"
        
        # Generate OpenAI embedding
        embeddings = OpenAIEmbeddings(openai_api_key=os.getenv("OPENAI_KEY"))
        embedding = embeddings.embed_query(embedding_text)
        
        # Update job in DB
        if embedding:
            client.table("jobs").update({"embedding": embedding}).eq("id", job_id).execute()
            print(f"Background: Updated embedding for job {job_id}")
    except Exception as e:
        print(f"Background: Failed to update embedding for job {job_id}: {e}")

from fastapi import APIRouter, HTTPException, Depends, BackgroundTasks, Request
# ...

@router.post("/", response_model=Job)
async def create_job(job: Job, background_tasks: BackgroundTasks, request: Request):
    auth_header = request.headers.get("Authorization")
    # Use the token from the request to authenticate with Supabase
    # This ensures RLS policies for 'authenticated' users are applied
    supabase = get_supabase()
    
    # We need to pass the JWT to the supabase client. 
    # Since supabase-py client is a singleton in database.py, we shouldn't modify it globally.
    # However, we can use the 'auth' attribute to set the session for a *new* client or 
    # just pass the header in the request.
    # But supabase-py doesn't easily support per-request headers on the singleton.
    # Pattern: Create a new client or clone it with the token.
    # Actually, the simplest way with supabase-py is to instantiate a fresh client 
    # if we want to be safe, OR use the postgrest client directly with auth.
    
    # Better approach: initialize a local client for this request using the same URL/Key 
    # but with the user's token.
    # But that's expensive.
    
    # Alternative: Use the service_role key if we had it, but we don't.
    # So we MUST use the user's token.
    
    token = auth_header.replace("Bearer ", "") if auth_header else None
    
    if token:
         try:
             import jwt
             # Decode without verification just to see the claims (Supabase verifies it)
             decoded = jwt.decode(token, options={"verify_signature": False})
             with open("debug_auth.log", "w") as f:
                 f.write(f"Token User ID (sub): {decoded.get('sub')}\n")
                 f.write(f"Token User ID (sub): {decoded.get('sub')}\n")
                 # job_data is not defined yet, skipping detailed payload check in this log
                 f.write(f"Token decoding successful.\n")
                 # Checks moved to avoid pre-assignment error
                 f.write("User ID match check skipped (logs only).\n")
         except Exception as e:
             with open("debug_auth.log", "w") as f:
                 f.write(f"Failed to decode token: {e}\n")

         # Create a new client instance is the safest way to avoid state leak in asyncio
         from supabase import create_client
         import os
         url: str = os.environ.get("SUPABASE_URL")
         key: str = os.environ.get("SUPABASE_KEY")
         client = create_client(url, key)
         client.postgrest.auth(token)
    else:
         client = supabase
         
    # Exclude hydrated display fields from database insert
    job_data = job.model_dump(mode='json', exclude={'hiring_manager_name', 'organization'})  
    
    # Ensure ID is handled if not provided
    if not job_data.get('id'):
         del job_data['id']
    
    # Initialize with zero vector to satisfy NOT NULL constraint immediately
    # 1536 dimensions for text-embedding-3-small
    job_data['embedding'] = [0.0] * 1536
    
    # Requirements and other fields are now handled by frontend or safely nullable via migration
    # Default to empty string if missing, to ensure compatibility with frontend textarea
    if 'requirements' not in job_data or job_data['requirements'] is None:
         job_data['requirements'] = ""

    try:
        res = client.table("jobs").insert(job_data).execute()
        if not res.data:
            raise HTTPException(status_code=400, detail="Failed to create job (No data returned)")
        
        new_job = res.data[0]
        
        # Schedule background task for embedding if description exists
        if job_data.get('description'):
             # Pass the full job_data to generate rich embedding
             background_tasks.add_task(update_job_embedding, new_job['id'], job_data, token)

        return new_job
    except Exception as e:
        error_msg = f"CREATE JOB ERROR: {str(e)}\n"
        print(error_msg)
        # Log to file to allow agent to read it
        with open("debug_error.log", "w") as f:
            f.write(error_msg)
            if hasattr(e, 'code'):
                 f.write(f"Error Code: {e.code}\n")
                 f.write(f"Error Details: {e.details}\n")
                 f.write(f"Error Hint: {e.hint}\n")
            
        # Check if it's a specific Supabase/Postgrest error
        if hasattr(e, 'code'):
             print(f"Error Code: {e.code}")
             print(f"Error Details: {e.details}")
             print(f"Error Hint: {e.hint}")
        raise HTTPException(status_code=500, detail=f"Database Insert Failed: {str(e)}")

@router.put("/{job_id}", response_model=Job)
async def update_job(job_id: UUID, job: JobUpdate, request: Request, current_user: User = Depends(get_current_user)):
    if _role_value(current_user.role) not in EDIT_ALLOWED_ROLES:
        raise HTTPException(status_code=403, detail="Only Super Admin, HR Head, and HR Manager can edit jobs")

    auth_header = request.headers.get("Authorization")
    
    service_client = get_service_client()
    job_res = service_client.table("jobs").select("id, organization_id").eq("id", str(job_id)).limit(1).execute()
    if not job_res.data:
        raise HTTPException(status_code=404, detail="Job not found")

    existing_job = job_res.data[0]
    organization_id = str(existing_job.get("organization_id"))
    if not _user_has_org_access(current_user, organization_id):
        raise HTTPException(status_code=403, detail="You do not have access to edit jobs for this organization")

    # Exclude ID from update payload to avoid primary key conflicts if passed
    job_data = job.model_dump(mode='json', exclude_unset=True, exclude={'id', 'created_at', 'organization_id', 'created_by'})

    if "hiring_manager_id" in job_data or "interview_panel" in job_data:
        _validate_team_membership_for_job(
            organization_id=organization_id,
            hiring_manager_id=job_data.get("hiring_manager_id"),
            interview_panel=job_data.get("interview_panel"),
        )
    
    if not job_data:
        # Nothing to update
        res = service_client.table("jobs").select("*").eq("id", str(job_id)).single().execute()
        if not res.data:
            raise HTTPException(status_code=404, detail="Job not found")
        return res.data

    try:
        # Use service client to perform the update (Python-level auth checks have already passed)
        # This is safer than trying to manage RLS with token context in Python
        res = service_client.table("jobs").update(job_data).eq("id", str(job_id)).execute()
        if not res.data:
            raise HTTPException(status_code=404, detail="Job not found or update failed")
        
        # Background task: update embedding
        if auth_header:
            import asyncio
            try:
                token = auth_header.replace("Bearer ", "") if auth_header.startswith("Bearer ") else auth_header
                asyncio.create_task(update_job_embedding(str(job_id), job_data, token=token))
            except Exception:
                pass  # Fail silently for background task
        
        return res.data[0]
    except HTTPException:
        raise
    except Exception as e:
        error_msg = str(e)
        if "JWT expired" in error_msg:
             if auth_header:
                 try:
                     import jwt, time
                     decoded = jwt.decode(token, options={"verify_signature": False})
                     print(f"DEBUG JWT: current_time={int(time.time())}, exp={decoded.get('exp')}, iat={decoded.get('iat')}")
                 except Exception as ex:
                     print(f"DEBUG JWT: Failed to decode - {ex}")
             raise HTTPException(status_code=401, detail="token is expired")
        raise HTTPException(status_code=500, detail=f"Database update failed: {error_msg}")

async def process_job_resync(job_id: str):
    """Background task to regenerate embeddings for a job's candidates."""
    try:
        from langchain_openai import OpenAIEmbeddings
        import os
        from database import get_service_client
        supabase = get_service_client()
        
        # Get all applications for this job that have no embedding
        res = supabase.table("job_applications").select("id, ai_rationale, candidates(first_name, last_name, linkedin_url)").eq("job_id", job_id).is_("embedding", "null").execute()
        
        if not res.data:
            print(f"No candidates need resync for job {job_id}")
            return
            
        embeddings = OpenAIEmbeddings(openai_api_key=os.getenv("OPENAI_KEY"))
        
        for app in res.data:
            cand = app.get("candidates", {})
            if isinstance(cand, list) and len(cand) > 0: cand = cand[0]
            if not cand: cand = {}
            
            text_parts = []
            if cand.get("first_name"): text_parts.append(f"Name: {cand.get('first_name')} {cand.get('last_name', '')}")
            if cand.get("linkedin_url"): text_parts.append(f"LinkedIn: {cand.get('linkedin_url')}")
            if app.get("ai_rationale"): text_parts.append(f"AI Rationale: {app.get('ai_rationale')}")
            
            text = "\n".join(text_parts)
            if not text.strip():
                continue
                
            try:
                embedding = embeddings.embed_query(text)
                if embedding:
                    supabase.table("job_applications").update({"embedding": embedding}).eq("id", app["id"]).execute()
                    print(f"[RESYNC] Generated embedding for {app['id']}")
            except Exception as e:
                print(f"[RESYNC] Failed for {app['id']}: {e}")
                
    except Exception as e:
        print(f"[RESYNC] Fatal error during resync for job {job_id}: {e}")

@router.post("/{job_id}/resync-embeddings")
async def resync_embeddings(job_id: str, background_tasks: BackgroundTasks):
    """Trigger background resynchronization of embeddings for this job's missing candidates"""
    background_tasks.add_task(process_job_resync, job_id)
    return {"message": "Resync started in background"}

@router.get("/{job_id}", response_model=Job)
def get_job(job_id: str):
    supabase = get_supabase()
    res = supabase.table("jobs").select("*").eq("id", job_id).single().execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Job not found")
        
    job_data = res.data
    org_id = job_data.get("organization_id")
    if org_id:
        org_res = supabase.table("organizations").select("id, name, logo").eq("id", org_id).single().execute()
        if org_res.data:
            org_data = org_res.data
            job_data["organization"] = {
                "id": org_data["id"],
                "name": org_data["name"],
                "logo_url": org_data.get("logo")
            }
            
    return job_data

class GenerateJDRequest(BaseModel):
    title: str
    seniority: str
    skills: List[str]

@router.post("/generate", response_model=Dict[str, str])
async def generate_jd(request: GenerateJDRequest):
    from services.groq_service import groq_service
    jd_content = await groq_service.generate_job_description(
        title=request.title,
        seniority=request.seniority,
        skills=request.skills
    )
    return {"description": jd_content}


class GenerateScreeningQuestionsRequest(BaseModel):
    count: int = 7

class GenerateScreeningQuestionsFromJDRequest(BaseModel):
    title: str
    description: str
    count: int = 7

@router.post("/generate-screening-questions")
async def generate_screening_questions_from_jd(request: GenerateScreeningQuestionsFromJDRequest):
    """Generate AI screening questions from a job title and description (no job_id required)."""
    from services.groq_service import groq_service
    questions = await groq_service.generate_screening_questions(
        job_title=request.title,
        job_description=request.description,
        count=request.count,
    )
    return {"questions": questions}


@router.post("/{job_id}/generate-screening-questions")
async def generate_screening_questions(job_id: str, request: GenerateScreeningQuestionsRequest):
    """Generate AI screening questions based on the job description."""
    from services.groq_service import groq_service
    supabase = get_supabase()
    job_res = supabase.table("jobs").select("title, description").eq("id", job_id).single().execute()
    if not job_res.data:
        raise HTTPException(status_code=404, detail="Job not found")
    job = job_res.data
    questions = await groq_service.generate_screening_questions(
        job_title=job.get("title", ""),
        job_description=job.get("description", ""),
        count=request.count,
    )
    return {"questions": questions}


@router.get("/pipeline/{org_id}")
def get_pipeline(org_id: str):
    """
    Returns all jobs for the org with candidate counts per status stage.
    Used by the Pipeline dashboard (HR Manager / Super Admin).
    """
    supabase = get_supabase()

    jobs_res = supabase.table("jobs").select("id, title, status, location, work_arrangement, created_at").eq("organization_id", org_id).order("created_at", desc=True).execute()
    jobs = jobs_res.data or []
    if not jobs:
        return []

    job_ids = [j["id"] for j in jobs]

    # Fetch application counts grouped by (job_id, status)
    apps_res = supabase.table("job_applications").select("job_id, status").in_("job_id", job_ids).execute()
    apps = apps_res.data or []

    # Build funnel dict: {job_id: {status: count}}
    from collections import defaultdict
    funnel: dict = defaultdict(lambda: defaultdict(int))
    for app in apps:
        funnel[app["job_id"]][app["status"]] += 1

    stages = [
        "Sourced", "Applied", "Assessment Pending", "Assessment Completed",
        "Invited", "Interview Scheduled", "Interview Completed",
        "Offer Extended", "Offer Accepted", "Rejected"
    ]

    result = []
    for job in jobs:
        jid = job["id"]
        counts = funnel.get(jid, {})
        funnel_data = {stage: counts.get(stage, 0) for stage in stages}
        result.append({
            "job": job,
            "funnel": funnel_data,
            "total": sum(counts.values()),
        })

    return result
