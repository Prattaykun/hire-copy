from fastapi import APIRouter, HTTPException, Depends, BackgroundTasks
from typing import List, Dict, Any, Optional
from uuid import UUID, uuid4
from datetime import datetime
from models import Candidate, Job, CandidateStatusEnum, User
from database import get_supabase, get_service_client
from routers.auth import get_current_user
from langgraph_agent import app as graph_app
from services.gemini_service import gemini_service
from pydantic import BaseModel
import asyncio

router = APIRouter(
    prefix="/api/candidates",
    tags=["candidates"],
)

class SearchQuery(BaseModel):
    query: str
    organization_id: Optional[UUID] = None
    job_id: Optional[UUID] = None
    match_threshold: float = 0.5
    match_count: int = 10


class SourceCandidatesRequest(BaseModel):
    target_accepted_candidates: int = 10
    max_search_rounds: int = 5
    max_results_per_query: int = 20

@router.post("/search", response_model=List[Dict[str, Any]])
async def search_candidates(search_params: SearchQuery):
    """Semantic search for candidates"""
    try:
        # 1. Generate Embedding
        from langchain_openai import OpenAIEmbeddings
        import os
        embeddings = OpenAIEmbeddings(openai_api_key=os.getenv("OPENAI_KEY"))
        embedding = embeddings.embed_query(search_params.query)
        if not embedding:
            raise HTTPException(status_code=500, detail="Failed to generate embedding")
            
        # 2. Call RPC function
        supabase = get_supabase()
        params = {
            "query_embedding": embedding,
            "match_threshold": search_params.match_threshold,
            "match_count": search_params.match_count,
            "filter_org_id": str(search_params.organization_id) if search_params.organization_id else None,
            "filter_job_id": str(search_params.job_id) if search_params.job_id else None
        }
        res = supabase.rpc("match_candidates", params).execute()
        return res.data
        
    except Exception as e:
        print(f"Search Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


async def process_candidate_embedding(job_app_id: str, text: str):
    """Background task to generate and save embedding to job applications"""
    try:
        from langchain_openai import OpenAIEmbeddings
        import os
        embeddings = OpenAIEmbeddings(openai_api_key=os.getenv("OPENAI_KEY"))
        embedding = embeddings.embed_query(text)
        if embedding:
            supabase = get_service_client()
            supabase.table("job_applications").update({"embedding": embedding}).eq("id", job_app_id).execute()
        else:
            print(f"[BACKGROUND] Failed to generate embedding for {job_app_id}", flush=True)
    except Exception as e:
        print(f"[BACKGROUND] Error in embedding task: {e}", flush=True)

@router.get("/{job_id}")
def get_candidates(job_id: UUID):
    supabase = get_supabase()
    # Fetch from job_applications and join identity data
    res = supabase.table("job_applications").select("id, status, source, ai_score, ai_rationale, assessment_responses, created_at, updated_at, candidates(id, email, first_name, last_name, resume_url, linkedin_url)").eq("job_id", str(job_id)).execute()
    
    mapped = []
    for app in res.data:
        cand = app.get("candidates", {})
        if isinstance(cand, list) and len(cand) > 0: cand = cand[0]
        mapped.append({
            "id": app["id"], 
            "candidate_id": cand.get("id"),
            "email": cand.get("email"),
            "first_name": cand.get("first_name"),
            "last_name": cand.get("last_name"),
            "resume_url": cand.get("resume_url"),
            "linkedin_url": cand.get("linkedin_url"),
            "status": app.get("status"),
            "source": app.get("source"),
            "ai_score": app.get("ai_score"),
            "ai_rationale": app.get("ai_rationale"),
            "assessment_responses": app.get("assessment_responses"),
            "created_at": app.get("created_at"),
            "updated_at": app.get("updated_at")
        })
    return mapped

@router.get("/org/{org_id}")
def get_candidates_by_org(org_id: UUID):
    supabase = get_supabase()
    res = supabase.table("job_applications").select("id, job_id, status, source, ai_score, ai_rationale, assessment_responses, created_at, updated_at, candidates(id, email, first_name, last_name, resume_url, linkedin_url)").eq("organization_id", str(org_id)).order("created_at", desc=True).execute()
    
    mapped = []
    cand_job_pairs = []  # [(candidate_id, job_id, app_index), ...]
    for idx, app in enumerate(res.data):
        cand = app.get("candidates", {})
        if isinstance(cand, list) and len(cand) > 0: cand = cand[0]
        row = {
            "id": app["id"],
            "candidate_id": cand.get("id"),
            "job_id": app.get("job_id"),
            "email": cand.get("email"),
            "first_name": cand.get("first_name"),
            "last_name": cand.get("last_name"),
            "resume_url": cand.get("resume_url"),
            "linkedin_url": cand.get("linkedin_url"),
            "status": app.get("status"),
            "source": app.get("source"),
            "ai_score": app.get("ai_score"),
            "ai_rationale": app.get("ai_rationale"),
            "created_at": app.get("created_at"),
            "interview": None
        }
        mapped.append(row)
        if cand.get("id") and app.get("job_id"):
            cand_job_pairs.append((cand.get("id"), app.get("job_id"), idx))

    # Bulk-fetch interviews for all candidate+job pairs and attach them
    if cand_job_pairs:
        from database import get_service_client
        service_client = get_service_client()
        cand_ids = list(set(pair[0] for pair in cand_job_pairs))
        ints_res = service_client.table("interviews").select("*").in_("candidate_id", cand_ids).execute()
        # Build a lookup: (candidate_id, job_id) -> interview
        ints_lookup = {}
        for inv in (ints_res.data or []):
            key = (inv["candidate_id"], inv.get("job_id"))
            ints_lookup[key] = inv
        for cand_id, job_id_val, idx in cand_job_pairs:
            interview = ints_lookup.get((cand_id, str(job_id_val))) or ints_lookup.get((cand_id, job_id_val))
            if interview:
                mapped[idx]["interview"] = interview

    return mapped

async def process_org_resync(org_id: str):
    """Background task to regenerate embeddings for an entire organization's candidates."""
    try:
        from langchain_openai import OpenAIEmbeddings
        import os
        from database import get_service_client
        supabase = get_service_client()
        
        # Get all applications for this org that have no embedding
        res = supabase.table("job_applications").select("id, ai_rationale, candidates(first_name, last_name, linkedin_url)").eq("organization_id", org_id).is_("embedding", "null").execute()
        
        if not res.data:
            print(f"No candidates need resync for org {org_id}")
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
                    print(f"[RESYNC ORG] Generated embedding for {app['id']}")
            except Exception as e:
                print(f"[RESYNC ORG] Failed for {app['id']}: {e}")
                
    except Exception as e:
        print(f"[RESYNC ORG] Fatal error during resync for org {org_id}: {e}")

@router.post("/org/{org_id}/resync-embeddings")
async def resync_org_embeddings(org_id: str, background_tasks: BackgroundTasks):
    """Trigger background resynchronization of embeddings for this organization's missing candidates"""
    background_tasks.add_task(process_org_resync, org_id)
    return {"message": "Org resync started in background"}

@router.post("/source/{job_id}", response_model=List[Any])
async def source_candidates_for_job(
    job_id: UUID,
    background_tasks: BackgroundTasks,
    source_options: Optional[SourceCandidatesRequest] = None
):
    print(f"\n[API] Received Sourcing Request for Job ID: {job_id}", flush=True)
    # Use Service Client to bypass RLS for insertion
    supabase = get_service_client()
    
    # 1. Fetch Job Details to get Organization ID
    job_res = supabase.table("jobs").select("*").eq("id", str(job_id)).execute()
    if not job_res.data:
        print(f"[API] Job {job_id} not found", flush=True)
        raise HTTPException(status_code=404, detail="Job not found")
    job = job_res.data[0]
    org_id = job.get('organization_id')
    
    print(f"[API] Sourcing for '{job['title']}' (Org: {org_id})", flush=True)
    
    target_accepted_candidates = max(1, min((source_options.target_accepted_candidates if source_options else 10), 50))
    max_search_rounds = max(1, min((source_options.max_search_rounds if source_options else 5), 10))
    max_results_per_query = max(5, min((source_options.max_results_per_query if source_options else 20), 50))

    # 2. Run LangGraph Workflow (iteratively until accepted target is reached)
    try:
        print(
            f"[API] Invoking LangGraph Agent with target={target_accepted_candidates}, max_rounds={max_search_rounds}, max_results_per_query={max_results_per_query}",
            flush=True
        )
        accepted_candidates: List[Dict[str, Any]] = []
        seen_urls = set()

        def score_value(candidate: Dict[str, Any]) -> int:
            try:
                return int(candidate.get("ai_score", 0) or 0)
            except Exception:
                return 0

        for round_idx in range(1, max_search_rounds + 1):
            remaining = target_accepted_candidates - len(accepted_candidates)
            if remaining <= 0:
                break

            initial_state = {
                "job_id": str(job_id),
                "job_title": job['title'],
                "job_description": job['description'],
                "location": job.get('location', "Remote"),
                "skills": job.get('skills', []),
                "candidates": [],
                "fetched_profiles": {},
                "screened_candidates": [],
                "exclude_urls": list(seen_urls),
                "search_round": round_idx,
                "target_accepted_candidates": remaining,
                "max_results_per_query": max_results_per_query,
            }

            result = await graph_app.ainvoke(initial_state)
            round_sourced = result.get("candidates", []) or []
            round_screened = result.get("screened_candidates", []) or []

            for sourced in round_sourced:
                source_url = sourced.get("link")
                if source_url:
                    seen_urls.add(source_url)

            round_screened_sorted = sorted(round_screened, key=score_value, reverse=True)
            accepted_this_round = 0
            for candidate in round_screened_sorted:
                profile_url = candidate.get("linkedin_url")
                if not profile_url:
                    continue
                if profile_url in seen_urls and any(c.get("linkedin_url") == profile_url for c in accepted_candidates):
                    continue
                accepted_candidates.append(candidate)
                accepted_this_round += 1
                if len(accepted_candidates) >= target_accepted_candidates:
                    break

            print(
                f"[API] Round {round_idx}: sourced={len(round_sourced)}, accepted={accepted_this_round}, total_accepted={len(accepted_candidates)}",
                flush=True
            )

            if len(round_sourced) == 0:
                print("[API] No more new profiles sourced in this round. Stopping early.", flush=True)
                break

        screened_candidates = sorted(accepted_candidates, key=score_value, reverse=True)[:target_accepted_candidates]
        
        # 3. Save to Database
        saved_candidates = []
        for c in screened_candidates:
            candidate_email = c.get("email")
            candidate_id = None
            
            # Check for existing profile
            if candidate_email:
                exist_res = supabase.table("candidates").select("*").eq("email", candidate_email).execute()
                if exist_res.data:
                    candidate_id = exist_res.data[0]["id"]
                    first_name = exist_res.data[0].get("first_name", "Candidate")
                    last_name = exist_res.data[0].get("last_name", "")
            
            if not candidate_id:
                candidate_id = str(uuid4())
                first_name = c.get("name", "Unknown").split(' ')[0]
                last_name = ' '.join(c.get("name", "Unknown").split(' ')[1:]) or "Candidate"
                
                candidate_data = {
                    "id": candidate_id,
                    "first_name": first_name,
                    "last_name": last_name,
                    "email": candidate_email,
                    "linkedin_url": c.get("linkedin_url"),
                    "created_at": datetime.now().isoformat(),
                    "updated_at": datetime.now().isoformat()
                }
                supabase.table("candidates").insert(candidate_data).execute()
            
            # Create the Job Application link
            app_id = str(uuid4())
            candidate_source = c.get("source") or ("LinkedIn" if "linkedin" in (c.get("linkedin_url") or "") else "GitHub")
            app_data = {
                "id": app_id,
                "candidate_id": candidate_id,
                "job_id": str(job_id),
                "organization_id": org_id,
                "source": f"{candidate_source} (Sourced)",
                "status": "Sourced",
                "ai_score": str(c.get("ai_score")),
                "ai_rationale": c.get("ai_rationale"),
                "created_at": datetime.now().isoformat(),
                "updated_at": datetime.now().isoformat()
            }
            try:
                res = supabase.table("job_applications").insert(app_data).execute()
                if res.data:
                    print(f"[API] Sourced Candidate: {app_data['candidate_id']} for job {job_id}", flush=True)
                    
                    # Create unified mapped response matching the frontend expectations
                    mapped_entry = {
                        "id": res.data[0]["id"],
                        "candidate_id": candidate_id,
                        "email": candidate_email,
                        "first_name": first_name,
                        "last_name": last_name,
                        "resume_url": None,
                        "linkedin_url": c.get("linkedin_url"),
                        "status": "Sourced",
                        "source": app_data["source"],
                        "ai_score": app_data["ai_score"],
                        "ai_rationale": app_data["ai_rationale"],
                        "assessment_responses": None,
                        "created_at": app_data["created_at"],
                        "updated_at": app_data["updated_at"]
                    }
                    saved_candidates.append(mapped_entry)
                    
                    # Trigger Background OpenAI Embedding for THIS specific Job Application fit
                    embed_text = f"Candidate for {job['title']}. Rationale: {c.get('ai_rationale')}. Skills: {job.get('skills')}"
                    background_tasks.add_task(process_candidate_embedding, app_id, embed_text)

            except Exception as insert_err:
                print(f"Failed to insert application link for {candidate_email}: {insert_err}")
                continue
                
        return saved_candidates
        
    except Exception as e:
        print(f"Sourcing Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

class JobApplicationSchema(BaseModel):
    job_id: UUID

@router.post("/apply")
async def apply_to_job(application: JobApplicationSchema, current_user: User = Depends(get_current_user)):
    """Allow a candidate to apply directly to a job"""
    supabase = get_service_client()
    
    # Check if job exists
    job_res = supabase.table("jobs").select("*").eq("id", str(application.job_id)).execute()
    if not job_res.data:
        raise HTTPException(status_code=404, detail="Job not found")
        
    job = job_res.data[0]
    org_id = job.get('organization_id')
    has_screening_questions = bool(job.get('screening_questions'))
    
    # Check if candidate exists for this email
    existing = supabase.table("candidates").select("*").eq("email", current_user.email).execute()
    
    first_name = current_user.name.split(' ')[0] if current_user.name else "Candidate"
    last_name = ' '.join(current_user.name.split(' ')[1:]) if current_user.name and len(current_user.name.split(' ')) > 1 else ""

    if existing.data:
        candidate_id = existing.data[0]["id"]
        
        # Check if already applied
        app_check = supabase.table("job_applications").select("id").eq("candidate_id", candidate_id).eq("job_id", str(application.job_id)).execute()
        if app_check.data:
            raise HTTPException(status_code=400, detail="You have already applied for this position")
            
        app_data = {
            "candidate_id": candidate_id,
            "job_id": str(application.job_id),
            "organization_id": org_id,
            "status": "Applied",
            "source": "Direct Application",
            "created_at": datetime.now().isoformat(),
            "updated_at": datetime.now().isoformat()
        }
        try:
            result = supabase.table("job_applications").insert(app_data).execute()
            app_id = result.data[0]["id"] if result.data else None
            return {"message": "Application successful", "application_id": app_id, "has_screening_questions": has_screening_questions}
        except Exception as e:
            print(f"Apply Error: {e}")
            raise HTTPException(status_code=500, detail="Failed to submit application")
            
    else:
        # Create entirely new candidate record
        candidate_id = str(uuid4())
        candidate_data = {
            "id": candidate_id,
            "first_name": first_name,
            "last_name": last_name,
            "email": current_user.email,
            "created_at": datetime.now().isoformat(),
            "updated_at": datetime.now().isoformat()
        }
        
        app_data = {
            "candidate_id": candidate_id,
            "job_id": str(application.job_id),
            "organization_id": org_id,
            "status": "Applied",
            "source": "Direct Application",
            "created_at": datetime.now().isoformat(),
            "updated_at": datetime.now().isoformat()
        }

        try:
            supabase.table("candidates").insert(candidate_data).execute()
            result = supabase.table("job_applications").insert(app_data).execute()
            app_id = result.data[0]["id"] if result.data else None
            return {"message": "Application successful", "application_id": app_id, "has_screening_questions": has_screening_questions}
        except Exception as e:
            print(f"Apply Error: {e}")
            raise HTTPException(status_code=500, detail="Failed to submit application")

# ── Assessment Submission ─────────────────────────────────────────────────────

class AssessmentSubmission(BaseModel):
    responses: List[Dict[str, Any]]  # [{question_id, question, type, answer}]

async def process_assessment_scoring(app_id: str, job_id: str, responses: list):
    """Background task: score assessment responses with AI and update ai_score/ai_rationale."""
    try:
        from services.groq_service import groq_service
        from database import get_service_client as _sc
        supa = _sc()

        job_res = supa.table("jobs").select("title, description, screening_questions").eq("id", job_id).single().execute()
        if not job_res.data:
            print(f"[ASSESSMENT] Job {job_id} not found for scoring")
            return

        job = job_res.data
        questions = job.get("screening_questions") or []

        # Build question->answer mapping
        qa_map = {r.get("question_id") or r.get("id", ""): r.get("answer", "") for r in responses}
        questions_and_answers = [
            {"question": q.get("question", ""), "type": q.get("type", "text"), "answer": qa_map.get(q.get("id", ""), "(no answer)")}
            for q in questions
        ] or responses  # Fall back to raw responses if no structured questions

        result = await groq_service.score_assessment_responses(
            job_title=job.get("title", ""),
            job_description=job.get("description", ""),
            questions_and_answers=questions_and_answers,
        )

        score = result.get("score", 0)
        rationale = result.get("rationale", "")

        supa.table("job_applications").update({
            "ai_score": str(score),
            "ai_rationale": rationale,
            "status": "Assessment Completed",
            "updated_at": datetime.now().isoformat()
        }).eq("id", app_id).execute()

        print(f"[ASSESSMENT] Scored {app_id}: {score}%")
    except Exception as e:
        print(f"[ASSESSMENT] Scoring error for {app_id}: {e}")

@router.post("/{app_id}/submit-assessment")
async def submit_assessment(
    app_id: str,
    submission: AssessmentSubmission,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user)
):
    """Save assessment responses and trigger AI scoring in background."""
    supabase = get_service_client()

    cands_res = supabase.table("candidates").select("id").eq("email", current_user.email).execute()
    if not cands_res.data:
        raise HTTPException(status_code=404, detail="Candidate not found")
    cand_ids = [c["id"] for c in cands_res.data]

    app_res = supabase.table("job_applications").select("id, job_id").eq("id", app_id).in_("candidate_id", cand_ids).execute()
    if not app_res.data:
        raise HTTPException(status_code=403, detail="Application not found or access denied")

    job_id = str(app_res.data[0]["job_id"])

    supabase.table("job_applications").update({
        "assessment_responses": submission.responses,
        "status": "Assessment Pending",
        "updated_at": datetime.now().isoformat()
    }).eq("id", app_id).execute()

    background_tasks.add_task(process_assessment_scoring, app_id, job_id, submission.responses)

    return {"message": "Assessment submitted. Responses are being evaluated."}


@router.get("/me/applications")
async def get_my_applications(current_user: User = Depends(get_current_user)):
    """Fetch all applications and attached interviews for the strictly authenticated candidate"""
    supabase = get_supabase()
    
    if not current_user.role or current_user.role.lower() != 'candidate':
        raise HTTPException(status_code=403, detail="Only candidates can view their applications")
        
    # Find candidate identity
    cands_res = supabase.table("candidates").select("id").eq("email", current_user.email).execute()
    if not cands_res.data:
        return []
        
    cand_ids = [c["id"] for c in cands_res.data]
    
    # Fetch job_applications
    apps_res = supabase.table("job_applications").select("id, status, created_at, job_id, candidate_id, schedule_link").in_("candidate_id", cand_ids).order("created_at", desc=True).execute()
    if not apps_res.data:
        return []
        
    apps = apps_res.data
    job_ids = list(set([a["job_id"] for a in apps]))
    
    # Fetch job details
    jobs_map = {}
    if job_ids:
        jobs_res = supabase.table("jobs").select("id, title, location, organization_id").in_("id", job_ids).execute()
        jobs_map = {j["id"]: j for j in jobs_res.data}
    
    # Fetch interviews
    interviews_data = []
    if cand_ids:
        interviews_res = supabase.table("interviews").select("*").in_("candidate_id", cand_ids).execute()
        interviews_data = interviews_res.data or []

    # Sync Cal.com bookings for each unique interviewer so candidates see confirmed time + join link
    if interviews_data:
        from routers.interviews import _sync_cal_bookings
        import os
        interviewer_ids = list({i["interviewer_id"] for i in interviews_data if i.get("interviewer_id")})
        if interviewer_ids:
            # Bulk-fetch all involved interviewers' cal_keys in one query
            users_res = get_service_client().table("users").select("id, cal_key").in_("id", interviewer_ids).execute()
            interviewer_cal_keys = {u["id"]: u["cal_key"] for u in (users_res.data or []) if u.get("cal_key")}

            # Build a candidate_id → email map for matching
            cands_email_res = get_service_client().table("candidates").select("id, email").in_("id", cand_ids).execute()
            cand_id_to_email = {c["id"]: c["email"] for c in (cands_email_res.data or [])}

            # Group interviews by interviewer and sync per unique cal_key
            for interviewer_id, cal_key in interviewer_cal_keys.items():
                interviewer_interviews = [i for i in interviews_data if i.get("interviewer_id") == interviewer_id]
                if interviewer_interviews:
                    _sync_cal_bookings(get_service_client(), interviewer_interviews, cand_id_to_email, cal_key)

    results = []
    for a in apps:
        job = jobs_map.get(a["job_id"])
        
        interview = None
        for i_data in interviews_data:
            if i_data["candidate_id"] == a["candidate_id"] and i_data["job_id"] == a["job_id"]:
                interview = i_data
                break
                
        results.append({
            "application_id": a["id"],
            "status": a.get("status"),
            "applied_at": a.get("created_at"),
            "schedule_link": a.get("schedule_link"),
            "job": job,
            "interview": interview
        })
            
    return results

class CandidateUpdate(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    linkedin_url: Optional[str] = None
    resume_url: Optional[str] = None

@router.put("/me")
async def update_my_candidate_profile(
    update_data: CandidateUpdate,
    current_user: User = Depends(get_current_user)
):
    """Updates candidate-specific details in the candidates table"""
    if not current_user.role or current_user.role.lower() != 'candidate':
        raise HTTPException(status_code=403, detail="Only candidates can update candidate profiles")
        
    supabase = get_service_client()
    
    # Check if candidate exists for this email
    existing = supabase.table("candidates").select("*").eq("email", current_user.email).execute()
    
    cand_payload = {k: v for k, v in update_data.model_dump().items() if v is not None}
    cand_payload["updated_at"] = datetime.now().isoformat()
    
    try:
        if existing.data:
            # Update all candidate records associated with this email
            for cand in existing.data:
                supabase.table("candidates").update(cand_payload).eq("id", cand["id"]).execute()
            return {"message": "Candidate profile updated"}
        else:
            # Insert core candidate structure since none exists yet
            cand_payload["id"] = str(uuid4())
            cand_payload["email"] = current_user.email
            if "first_name" not in cand_payload:
                cand_payload["first_name"] = (current_user.name or "Candidate").split(' ')[0]
            if "last_name" not in cand_payload:
                cand_payload["last_name"] = ' '.join((current_user.name or "Candidate").split(' ')[1:])
                
            cand_payload["created_at"] = datetime.now().isoformat()
            
            supabase.table("candidates").insert(cand_payload).execute()
            return {"message": "Candidate profile created"}
    except Exception as e:
        print(f"Candidate Profile Update Error: {e}")
        raise HTTPException(status_code=500, detail="Failed to update candidate details")
