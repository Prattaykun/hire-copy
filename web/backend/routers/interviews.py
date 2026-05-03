from fastapi import APIRouter, HTTPException, Depends, status
from typing import List, Optional
from pydantic import BaseModel
from uuid import UUID, uuid4
from datetime import datetime
import json
import os
from io import BytesIO
import textwrap
from .auth import get_current_user
from models import User, Interview, Feedback, Candidate, CandidateStatusEnum, Job, RoleEnum
from database import supabase, get_service_client
from services.email import email_service
from services.groq_service import groq_service

router = APIRouter(prefix="/api/interviews", tags=["interviews"])


# ---------------------------------------------------------------------------
# Shared Cal.com booking sync helper
# ---------------------------------------------------------------------------

def _sync_cal_bookings(service_client, interviews_list: list, cand_id_to_email: dict, cal_key: str) -> None:
    """
    Polls Cal.com v2 API for upcoming bookings and updates any matching interview rows
    (in the DB and mutates the dicts in-place so the caller sees current data).

    interviews_list  – list of interview dicts straight from Supabase
    cand_id_to_email – {candidate_id: email}  used to match attendees
    cal_key          – the interviewer's Cal.com API key
    """
    import requests
    try:
        res = requests.get(
            "https://api.cal.com/v2/bookings",
            params={"status": "upcoming", "take": 100},
            headers={
                "Authorization": f"Bearer {cal_key}",
                "cal-api-version": "2024-08-13",
            },
            timeout=8,
        )
        if res.status_code != 200:
            print(f"[CalSync] v2 API returned {res.status_code}: {res.text[:300]}")
            return
        bookings = res.json().get("data", [])
        if not isinstance(bookings, list):
            bookings = []
    except Exception as e:
        print(f"[CalSync] API error: {e}")
        return

    for bk in bookings:
        # Collect attendee emails from this booking
        attendees = bk.get("attendees", [])
        attendee_emails = {a.get("email", "").lower() for a in attendees}

        start_time = bk.get("start")

        # v2 exposes the actual video-call join URL as `meetingUrl`;
        # fall back to `location` when it looks like a URL (e.g. Google Meet).
        meet_url: str | None = bk.get("meetingUrl") or None
        if not meet_url:
            location = bk.get("location", "") or ""
            if location.startswith("http"):
                meet_url = location

        for interview in interviews_list:
            cand_email = cand_id_to_email.get(str(interview["candidate_id"]), "").lower()
            if not cand_email or cand_email not in attendee_emails:
                continue

            needs_update = (interview.get("status") == "Invited") or (
                meet_url and interview.get("meeting_url") != meet_url
            )
            if not needs_update:
                continue

            update_data: dict = {"status": "Scheduled"}
            if start_time:
                update_data["scheduled_at"] = start_time
            if meet_url:
                update_data["meeting_url"] = meet_url

            service_client.table("interviews").update(update_data).eq("id", interview["id"]).execute()
            service_client.table("job_applications").update(
                {"status": CandidateStatusEnum.interview_scheduled.value}
            ).eq("job_id", interview["job_id"]).eq("candidate_id", interview["candidate_id"]).execute()

            # Mutate in-place so callers immediately see the fresh values
            interview.update(update_data)


def _frontend_job_link(job_id: str) -> str:
    frontend_url = os.environ.get("FRONTEND_URL", "http://localhost:3000").rstrip("/")
    return f"{frontend_url}/find-jobs/{job_id}"


def _fetch_job_and_org_context(service_client, job_id: str) -> tuple[dict, dict]:
    job_response = service_client.table("jobs").select(
        "id, organization_id, title, description, requirements, location, work_arrangement, salary_min, salary_max, salary_currency, pay_period"
    ).eq("id", str(job_id)).limit(1).execute()
    if not job_response.data:
        raise HTTPException(status_code=404, detail="Job not found")
    job = job_response.data[0]

    org_response = service_client.table("organizations").select(
        "id, name, logo, website, linkedin_url"
    ).eq("id", str(job.get("organization_id"))).limit(1).execute()
    organization = org_response.data[0] if org_response.data else {}
    return job, organization


def _compose_job_email_description(job: dict) -> str:
    description = (job.get("description") or "").strip()
    requirements = (job.get("requirements") or "").strip()
    summary = description
    if requirements:
        summary = f"{summary}\n\nRequirements:\n{requirements}" if summary else f"Requirements:\n{requirements}"
    return summary


def _can_progress_to_hire(user: User) -> bool:
    return user.role in [RoleEnum.hiring_manager, RoleEnum.hr_manager, RoleEnum.hr_head, RoleEnum.super_admin]


def _ensure_org_access(user: User, org_id: str) -> None:
    org_ids = [str(oid) for oid in (user.organization_id or [])]
    if org_ids and org_id not in org_ids:
        raise HTTPException(status_code=403, detail="You do not have access to this organization")


def _get_hiring_manager_scoped_job_ids(service_client, org_id: str, user_id: str) -> List[str]:
    jobs_res = (
        service_client
        .table("jobs")
        .select("id")
        .eq("organization_id", org_id)
        .or_(f"hiring_manager_id.eq.{user_id},assigned_to.eq.{user_id}")
        .execute()
    )
    return [row["id"] for row in (jobs_res.data or [])]


def _get_panel_member_job_ids(service_client, org_id: str, panel_member_id: Optional[str]) -> Optional[List[str]]:
    if not panel_member_id:
        return None
    panel_filter = json.dumps([str(panel_member_id)])
    jobs_res = (
        service_client
        .table("jobs")
        .select("id")
        .eq("organization_id", str(org_id))
        .filter("interview_panel", "cs", panel_filter)
        .execute()
    )
    return [row["id"] for row in (jobs_res.data or [])]

@router.get("/event-types")
async def get_event_types(current_user: User = Depends(get_current_user)):
    """
    Fetch Cal.com event types for the configured API Key.
    """
    from services.cal_service import cal_service
    return cal_service.get_event_types(
        api_key=current_user.cal_key, 
        username=current_user.cal_username
    )

# Request Models
class InviteCandidateRequest(BaseModel):
    candidate_id: UUID
    cal_link: str
    message: Optional[str] = None

class UpdateInterviewRequest(BaseModel):
    cal_link: str
    message: Optional[str] = None
    resend_email: bool = True

class SubmitFeedbackRequest(BaseModel):
    candidate_id: UUID
    job_id: UUID
    rating: int
    comments: Optional[str] = None
    decision: str # Strong Hire, Hire, No Hire...


class OfferLetterGenerateRequest(BaseModel):
    candidate_id: UUID
    job_id: UUID


class HireOfferLetterGenerateRequest(BaseModel):
    job_application_id: UUID


class OfferLetterSendRequest(BaseModel):
    candidate_id: UUID
    job_id: UUID
    offer_markdown: str
    email_message: Optional[str] = None


class HireOfferLetterSendRequest(BaseModel):
    job_application_id: UUID
    offer_markdown: str
    email_message: Optional[str] = None


class HirePanelStatusUpdateRequest(BaseModel):
    status: str


def _markdown_to_plain(md_text: str) -> str:
    import re
    if not md_text:
        return ""
    cleaned = md_text
    cleaned = re.sub(r"^\s{0,3}#{1,6}\s*", "", cleaned, flags=re.MULTILINE)
    cleaned = re.sub(r"\*\*(.*?)\*\*", r"\1", cleaned)
    cleaned = re.sub(r"__(.*?)__", r"\1", cleaned)
    cleaned = re.sub(r"\*(.*?)\*", r"\1", cleaned)
    cleaned = re.sub(r"_(.*?)_", r"\1", cleaned)
    cleaned = re.sub(r"`([^`]*)`", r"\1", cleaned)
    cleaned = re.sub(r"^\s*[-*+]\s+", "• ", cleaned, flags=re.MULTILINE)
    cleaned = re.sub(r"^\s*\d+\.\s+", "• ", cleaned, flags=re.MULTILINE)
    return cleaned.strip()


def _generate_offer_pdf(
    candidate_name: str,
    job_title: str,
    org_name: str,
    markdown_text: str,
    org_logo: Optional[str] = None,
    org_industry: Optional[str] = None,
    org_domain: Optional[str] = None,
    org_linkedin_url: Optional[str] = None,
) -> bytes:
    try:
        from reportlab.lib.pagesizes import A4
        from reportlab.pdfgen import canvas
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"PDF generator unavailable. Install reportlab. ({e})")

    plain_text = _markdown_to_plain(markdown_text)
    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=A4)
    width, height = A4
    y = height - 48

    if org_logo:
        try:
            import requests
            from reportlab.lib.utils import ImageReader

            resp = requests.get(org_logo, timeout=6)
            if resp.status_code == 200:
                logo = ImageReader(BytesIO(resp.content))
                pdf.drawImage(logo, 40, y - 28, width=100, height=28, preserveAspectRatio=True, mask='auto')
                y -= 36
        except Exception:
            pass

    title = f"Offer Letter - {job_title}"
    pdf.setFont("Helvetica-Bold", 14)
    pdf.drawString(40, y, title)
    y -= 22
    pdf.setFont("Helvetica", 10)
    pdf.drawString(40, y, f"Candidate: {candidate_name}")
    y -= 14
    pdf.drawString(40, y, f"Organization: {org_name}")
    if org_industry:
        y -= 14
        pdf.drawString(40, y, f"Industry: {org_industry}")
    if org_domain:
        y -= 14
        pdf.drawString(40, y, f"Domain: {org_domain}")
    if org_linkedin_url:
        y -= 14
        pdf.drawString(40, y, f"LinkedIn: {org_linkedin_url}")
    y -= 24

    pdf.setFont("Helvetica", 11)
    for raw_line in plain_text.splitlines():
        line = raw_line.strip() or ""
        wrapped = textwrap.wrap(line, width=100) if line else [""]
        for part in wrapped:
            if y < 50:
                pdf.showPage()
                y = height - 48
                pdf.setFont("Helvetica", 11)
            pdf.drawString(40, y, part)
            y -= 14
        if not line:
            y -= 4

    pdf.save()
    buffer.seek(0)
    return buffer.read()

# Endpoints

@router.post("/invite")
async def invite_candidate(request: InviteCandidateRequest, current_user: User = Depends(get_current_user)):
    """
    Invite a candidate to an interview.
    Sends an email (simulated for now) with the Cal.com link.
    Updates candidate status to 'Invited'.
    """
    # Validate the cal_link is valid (not containing "undefined")
    if not request.cal_link or "undefined" in request.cal_link.lower():
        raise HTTPException(
            status_code=400,
            detail="Invalid calendar link. Please configure your Cal.com account properly before inviting candidates."
        )
    
    # 1. Verify Candidate exists
    print(f"DEBUG: Searching for candidate_id: {request.candidate_id} (type: {type(request.candidate_id)})")
    candidate_response = get_service_client().table("candidates").select("*").eq("id", str(request.candidate_id)).execute()
    print(f"DEBUG: candidate_response: {candidate_response.data}")
    if not candidate_response.data:
        raise HTTPException(status_code=404, detail="Candidate not found")
    candidate = candidate_response.data[0]

    # 1.5 Fetch Job Application to link candidate to job
    app_res = get_service_client().table("job_applications").select("job_id").eq("candidate_id", str(request.candidate_id)).order("created_at", desc=True).limit(1).execute()
    if not app_res.data:
        raise HTTPException(status_code=404, detail="No job connection found for candidate")
    job_id = app_res.data[0]['job_id']

    # 1.75 Check for duplicate interview (same candidate + same job)
    existing_inv_res = get_service_client().table("interviews").select("*").eq("candidate_id", str(request.candidate_id)).eq("job_id", job_id).execute()
    if existing_inv_res.data:
        existing = existing_inv_res.data[0]
        raise HTTPException(
            status_code=409,
            detail={"message": "An interview already exists for this candidate and job.", "interview": existing}
        )

    service_client = get_service_client()

    # 2. Verify Job exists and fetch org context for rich email
    job, organization = _fetch_job_and_org_context(service_client, job_id)
    job_link = _frontend_job_link(job_id)
    job_email_description = _compose_job_email_description(job)

    # 3. Send Email via SMTP (async)
    email_sent = await email_service.send_invite_email(
        to_email=candidate['email'],
        candidate_name=f"{candidate['first_name']} {candidate['last_name']}",
        job_title=job['title'],
        cal_link=request.cal_link,
        custom_message=request.message,
        job_description=job_email_description,
        job_link=job_link,
        organization_name=organization.get("name"),
        organization_logo=organization.get("logo"),
        organization_website=organization.get("website"),
        organization_linkedin_url=organization.get("linkedin_url"),
    )
    if not email_sent:
        print(f"Failed to send email to {candidate['email']}, but continuing with DB updates.")
    
    # 4. Create Interview Record (Initial placeholder)
    interview_data = {
        "id": str(uuid4()),
        "candidate_id": str(request.candidate_id),
        "interviewer_id": str(current_user.id),
        "job_id": job_id,
        "meeting_url": request.cal_link,
        "status": "Invited",
        "duration_minutes": "30", # Schema specifies text
        "scheduled_at": datetime.now().isoformat(), # Placeholder since it's required by DB
        "feedback": "", # Schema specifies NOT NULL text
        "created_at": datetime.now().isoformat() # Schema specifies NOT NULL timestamp
    }
    service_client.table("interviews").insert(interview_data).execute()

    # 5. Update Candidate Status inside the relevant job application
    service_client.table("job_applications").update({
        "status": CandidateStatusEnum.invited.value,
        "schedule_link": request.cal_link,
        "updated_at": datetime.now().isoformat(),
    }).eq("job_id", job_id).eq("candidate_id", str(request.candidate_id)).execute()

    return {"message": "Candidate invited successfully"}

@router.patch("/{interview_id}")
async def update_interview(interview_id: UUID, request: UpdateInterviewRequest, current_user: User = Depends(get_current_user)):
    """
    Update an existing interview row (change cal link, optionally resend email).
    Used by the 'Already Invited' modal to edit the existing invite.
    """
    service_client = get_service_client()

    # Fetch the interview
    int_res = service_client.table("interviews").select("*").eq("id", str(interview_id)).execute()
    if not int_res.data:
        raise HTTPException(status_code=404, detail="Interview not found")
    interview = int_res.data[0]

    # Update meeting URL
    service_client.table("interviews").update({"meeting_url": request.cal_link}).eq("id", str(interview_id)).execute()
    service_client.table("job_applications").update({
        "schedule_link": request.cal_link,
        "updated_at": datetime.now().isoformat(),
    }).eq("job_id", interview["job_id"]).eq("candidate_id", interview["candidate_id"]).execute()

    # Optionally resend the invitation email
    if request.resend_email:
        candidate_res = service_client.table("candidates").select("*").eq("id", interview["candidate_id"]).execute()
        if candidate_res.data:
            candidate = candidate_res.data[0]
            job, organization = _fetch_job_and_org_context(service_client, interview["job_id"])
            await email_service.send_invite_email(
                to_email=candidate["email"],
                candidate_name=f"{candidate['first_name']} {candidate['last_name']}",
                job_title=job["title"],
                cal_link=request.cal_link,
                custom_message=request.message,
                job_description=_compose_job_email_description(job),
                job_link=_frontend_job_link(interview["job_id"]),
                organization_name=organization.get("name"),
                organization_logo=organization.get("logo"),
                organization_website=organization.get("website"),
                organization_linkedin_url=organization.get("linkedin_url"),
            )

    return {"message": "Interview updated successfully"}


@router.post("/resend-invite")
async def resend_invite(request: InviteCandidateRequest, current_user: User = Depends(get_current_user)):
    """
    Resends an interview invitation email with the Cal.com link to an already invited candidate.
    """
    # Validate the cal_link is valid (not containing "undefined")
    if not request.cal_link or "undefined" in request.cal_link.lower():
        raise HTTPException(
            status_code=400,
            detail="Invalid calendar link. Please configure your Cal.com account properly before resending invites."
        )
    
    # 1. Verify Candidate exists
    candidate_response = get_service_client().table("candidates").select("*").eq("id", str(request.candidate_id)).execute()
    if not candidate_response.data:
        raise HTTPException(status_code=404, detail="Candidate not found")
    candidate = candidate_response.data[0]

    # 1.5 Fetch Job Application to link candidate to job
    app_res = get_service_client().table("job_applications").select("job_id, status").eq("candidate_id", str(request.candidate_id)).order("created_at", desc=True).limit(1).execute()
    if not app_res.data:
        raise HTTPException(status_code=404, detail="No job connection found for candidate")
    
    app_data = app_res.data[0]
    job_id = app_data['job_id']
    
    if app_data['status'] not in [CandidateStatusEnum.invited.value, CandidateStatusEnum.interview_scheduled.value]:
        raise HTTPException(status_code=400, detail=f"Cannot resend invite for a candidate in '{app_data['status']}' status.")

    service_client = get_service_client()

    # 2. Verify Job exists and fetch org context for rich email
    job, organization = _fetch_job_and_org_context(service_client, job_id)
    job_link = _frontend_job_link(job_id)

    # 3. Send Email via SMTP (async)
    email_sent = await email_service.send_invite_email(
        to_email=candidate['email'],
        candidate_name=f"{candidate['first_name']} {candidate['last_name']}",
        job_title=job['title'],
        cal_link=request.cal_link,
        custom_message=request.message,
        job_description=_compose_job_email_description(job),
        job_link=job_link,
        organization_name=organization.get("name"),
        organization_logo=organization.get("logo"),
        organization_website=organization.get("website"),
        organization_linkedin_url=organization.get("linkedin_url"),
    )
    
    if not email_sent:
        raise HTTPException(status_code=500, detail="Failed to send email. Check SMTP credentials.")

    service_client.table("job_applications").update({
        "schedule_link": request.cal_link,
        "updated_at": datetime.now().isoformat(),
    }).eq("job_id", job_id).eq("candidate_id", str(request.candidate_id)).execute()

    return {"message": "Invitation resent successfully"}

@router.post("/feedback")
async def submit_feedback(request: SubmitFeedbackRequest, current_user: User = Depends(get_current_user)):
    """
    Submit feedback for a candidate.
    Updates candidate status to 'Interview Completed' (or similar logic).
    """
    # 1. Verify Candidate
    candidate_response = get_service_client().table("candidates").select("*").eq("id", str(request.candidate_id)).execute()
    if not candidate_response.data:
        raise HTTPException(status_code=404, detail="Candidate not found")

    # 2. Insert Feedback
    feedback_data = {
        "candidate_id": str(request.candidate_id),
        "interviewer_id": str(current_user.id),
        "job_id": str(request.job_id),
        "rating": request.rating,
        "comments": request.comments,
        "decision": request.decision
    }
    
    result = get_service_client().table("feedbacks").insert(feedback_data).execute()
    if not result.data:
         raise HTTPException(status_code=500, detail="Failed to submit feedback")

    # 3. Update Candidate Status (optional, depending on workflow)
    # For now, let's mark as 'Interview Completed' if not already
    get_service_client().table("job_applications").update({"status": CandidateStatusEnum.interview_completed.value}).eq("job_id", str(request.job_id)).eq("candidate_id", str(request.candidate_id)).execute()

    return {"message": "Feedback submitted successfully", "id": result.data[0]['id']}

@router.get("/pending/{org_id}")
async def get_pending_interviews_for_org(
    org_id: UUID,
    panel_member_id: Optional[UUID] = None,
    current_user: User = Depends(get_current_user),
):
    """
    Fetch all Active Jobs for the organization,
    nested with Candidates needing interviews (Sourced, Applied) or Scheduled.
    """
    if panel_member_id and str(panel_member_id) != str(current_user.id):
        raise HTTPException(status_code=403, detail="You can only access your own interview-panel view")

    service_client = get_service_client()
    panel_job_ids = _get_panel_member_job_ids(service_client, str(org_id), str(panel_member_id) if panel_member_id else None)
    if panel_member_id and not panel_job_ids:
        return []

    # 1. Fetch all Published Jobs
    jobs_query = service_client.table("jobs").select("id, title, status, location").eq("organization_id", str(org_id)).in_("status", ["Published", "Draft"])
    if panel_job_ids is not None:
        jobs_query = jobs_query.in_("id", panel_job_ids)
    jobs_response = jobs_query.execute()
    jobs = jobs_response.data

    # Extract Job IDs
    job_ids = [j["id"] for j in jobs]
    if not job_ids:
        return []

    # 2. Fetch candidates for those jobs in interviewing phases
    valid_statuses = [
        CandidateStatusEnum.sourced.value, 
        CandidateStatusEnum.applied.value, 
        CandidateStatusEnum.invited.value, 
        CandidateStatusEnum.assessment_completed.value
    ]
    
    # Query job_applications instead of candidates since status was normalized
    apps_query = service_client.table("job_applications").select(
        "id, job_id, status, ai_score, candidates(id, first_name, last_name, email, linkedin_url)"
    ).eq("organization_id", str(org_id)).in_("status", valid_statuses)
    if panel_job_ids is not None:
        apps_query = apps_query.in_("job_id", panel_job_ids)
    apps_res = apps_query.execute()
    
    candidates = []
    for app in apps_res.data:
        cand_info = app.get("candidates")
        if not cand_info: continue
        if isinstance(cand_info, list): cand_info = cand_info[0]
        
        candidates.append({
            "id": cand_info["id"],
            "job_application_id": app["id"],
            "job_id": app["job_id"],
            "first_name": cand_info["first_name"],
            "last_name": cand_info["last_name"],
            "email": cand_info["email"],
            "linkedin_url": cand_info["linkedin_url"],
            "status": app["status"],
            "ai_score": app["ai_score"]
        })
    
    # 3. Fetch interview rows specifically to get meeting_url if they are scheduled
    cand_ids = [c["id"] for c in candidates]
    interviews_map = {}
    if cand_ids:
        interviews_res = service_client.table("interviews").select("*").in_("candidate_id", cand_ids).execute()
        for i in interviews_res.data:
            interviews_map[i["candidate_id"]] = i

    # 3b. Sync Cal.com bookings so "Invited" rows flip to "Scheduled" with correct time/link
    cal_key = current_user.cal_key or os.environ.get("CAL_KEY")
    if cal_key and interviews_map:
        cand_id_to_email = {c["id"]: c["email"] for c in candidates}
        _sync_cal_bookings(service_client, list(interviews_map.values()), cand_id_to_email, cal_key)

    # 4. Assemble the nested structure
    # Format: [ { job: {...}, candidates: [ {...}, {...} ] } ]
    structured_data = []
    
    for job in jobs:
        job_cands = [c for c in candidates if c["job_id"] == job["id"]]
        
        # Attach interview data if exists
        for c in job_cands:
            if c["id"] in interviews_map:
                c["interview"] = interviews_map[c["id"]]
                
        if len(job_cands) > 0: # Only return jobs that have actionable candidates
            structured_data.append({
                "job": job,
                "candidates": job_cands
            })
            
    return structured_data

@router.get("/candidate/me")
async def get_my_interviews(current_user: User = Depends(get_current_user)):
    """
    Returns active interviews for the currently logged in candidate profile.
    """
    if current_user.role != RoleEnum.candidate:
         raise HTTPException(status_code=403, detail="Only candidates can access their schedule")
         
    # Find candidate record matching this user's email
    cands_res = get_service_client().table("candidates").select("id").eq("email", current_user.email).execute()
    
    if not cands_res.data:
        return []
        
    cand_ids = [c["id"] for c in cands_res.data]
    
    # Fetch all interviews
    ints_res = get_service_client().table("interviews").select("*, jobs(title, organization_id)").in_("candidate_id", cand_ids).in_("status", ["Invited", "Scheduled"]).execute()
    
    return ints_res.data

@router.get("/scheduled/{org_id}")
async def get_scheduled_interviews_for_org(
    org_id: UUID,
    panel_member_id: Optional[UUID] = None,
    interviewer_id: Optional[UUID] = None,
    current_user: User = Depends(get_current_user),
):
    """
    Fetch all Scheduled/Invited interviews for the organization (Interviewer View).
    Queries directly via jobs → interviews to avoid fragile join chains.
    """
    if panel_member_id and str(panel_member_id) != str(current_user.id):
        raise HTTPException(status_code=403, detail="You can only access your own interview-panel view")
    if interviewer_id and str(interviewer_id) != str(current_user.id):
        raise HTTPException(status_code=403, detail="You can only access your own interviewer schedule")

    service_client = get_service_client()
    panel_job_ids = _get_panel_member_job_ids(service_client, str(org_id), str(panel_member_id) if panel_member_id else None)
    if panel_member_id and not panel_job_ids:
        return []

    # 1. Get all jobs for this org with their titles
    jobs_query = service_client.table("jobs").select("id, title").eq("organization_id", str(org_id))
    if panel_job_ids is not None:
        jobs_query = jobs_query.in_("id", panel_job_ids)
    jobs_res = jobs_query.execute()
    if not jobs_res.data:
        return []
    jobs_dict = {j["id"]: j["title"] for j in jobs_res.data}
    job_ids = list(jobs_dict.keys())

    # 2. Fetch interviews for those jobs with Invited/Scheduled status, ordered by scheduled_at ascending
    ints_query = service_client.table("interviews").select("*").in_("job_id", job_ids).in_("status", ["Invited", "Scheduled"]) 
    if interviewer_id is not None:
        ints_query = ints_query.eq("interviewer_id", str(interviewer_id))
    ints_res = ints_query.order("scheduled_at", desc=False).execute()
    if not ints_res.data:
        return []

    # 3. Fetch candidate info directly (no fragile join chain)
    cand_ids = list(set(i["candidate_id"] for i in ints_res.data))
    cands_res = service_client.table("candidates").select("id, first_name, last_name, email").in_("id", cand_ids).execute()
    cand_dict = {c["id"]: c for c in cands_res.data}
    cand_id_to_email = {c["id"]: c["email"] for c in cands_res.data}

    # 4. Sync Cal.com bookings (Invited → Scheduled + real video URL / start time)
    cal_key = current_user.cal_key or os.environ.get("CAL_KEY")
    if cal_key:
        _sync_cal_bookings(service_client, ints_res.data, cand_id_to_email, cal_key)

    # 5. Build response
    results = []
    for i in ints_res.data:
        cand = cand_dict.get(i["candidate_id"])
        if cand:
            i["candidate"] = cand
            i["job_title"] = jobs_dict.get(i.get("job_id"), "Unknown Job")
            results.append(i)

    return results


@router.get("/completed/{org_id}")
async def get_completed_interviews_for_org(
    org_id: UUID,
    panel_member_id: Optional[UUID] = None,
    current_user: User = Depends(get_current_user),
):
    """Fetch candidates whose interviews are completed or progressed beyond completion."""
    if panel_member_id and str(panel_member_id) != str(current_user.id):
        raise HTTPException(status_code=403, detail="You can only access your own interview-panel view")

    service_client = get_service_client()
    panel_job_ids = _get_panel_member_job_ids(service_client, str(org_id), str(panel_member_id) if panel_member_id else None)
    if panel_member_id and not panel_job_ids:
        return []

    rows_query = service_client.table("job_applications").select(
        "id, candidate_id, job_id, status, ai_score, ai_rationale, schedule_link, updated_at"
    ).eq("organization_id", str(org_id)).in_("status", [
        CandidateStatusEnum.interview_completed.value,
        CandidateStatusEnum.offer_extended.value,
        CandidateStatusEnum.offer_accepted.value,
        "Hired",
    ])
    if panel_job_ids is not None:
        rows_query = rows_query.in_("job_id", panel_job_ids)
    rows = rows_query.order("updated_at", desc=True).execute()

    apps = rows.data or []
    if not apps:
        return []

    candidate_ids = list({a["candidate_id"] for a in apps})
    job_ids = list({a["job_id"] for a in apps})

    cands_res = service_client.table("candidates").select("id, first_name, last_name, email, linkedin_url").in_("id", candidate_ids).execute()
    jobs_res = service_client.table("jobs").select("id, title, location").in_("id", job_ids).execute()
    ints_res = service_client.table("interviews").select("id, candidate_id, job_id, meeting_url, status, scheduled_at").in_("candidate_id", candidate_ids).execute()
    fbs_res = service_client.table("feedbacks").select("id, candidate_id, job_id, rating, decision, comments, created_at").in_("candidate_id", candidate_ids).execute()

    cand_map = {c["id"]: c for c in (cands_res.data or [])}
    job_map = {j["id"]: j for j in (jobs_res.data or [])}
    int_map = {(i["candidate_id"], i["job_id"]): i for i in (ints_res.data or [])}

    fb_map = {}
    for fb in (fbs_res.data or []):
        key = (fb["candidate_id"], fb["job_id"])
        fb_map.setdefault(key, []).append(fb)

    out = []
    for app in apps:
        key = (app["candidate_id"], app["job_id"])
        out.append({
            "application_id": app["id"],
            "status": app.get("status"),
            "ai_score": app.get("ai_score"),
            "ai_rationale": app.get("ai_rationale"),
            "schedule_link": app.get("schedule_link"),
            "candidate": cand_map.get(app["candidate_id"]),
            "job": job_map.get(app["job_id"]),
            "interview": int_map.get(key),
            "feedbacks": fb_map.get(key, []),
        })

    return out


@router.get("/details/{candidate_id}/{job_id}")
async def get_interview_candidate_details(candidate_id: UUID, job_id: UUID, current_user: User = Depends(get_current_user)):
    """Complete interview profile payload for scheduled/completed modal."""
    service_client = get_service_client()

    app_res = service_client.table("job_applications").select(
        "id, candidate_id, job_id, organization_id, status, source, ai_score, ai_rationale, assessment_responses, schedule_link, created_at, updated_at"
    ).eq("candidate_id", str(candidate_id)).eq("job_id", str(job_id)).limit(1).execute()
    if not app_res.data:
        raise HTTPException(status_code=404, detail="Application not found")
    app_data = app_res.data[0]

    cand_res = service_client.table("candidates").select("id, first_name, last_name, email, linkedin_url, resume_url").eq("id", str(candidate_id)).limit(1).execute()
    job_res = service_client.table("jobs").select("id, title, description, requirements, location, salary_min, salary_max, salary_currency, pay_period, organization_id").eq("id", str(job_id)).limit(1).execute()
    int_res = service_client.table("interviews").select("*").eq("candidate_id", str(candidate_id)).eq("job_id", str(job_id)).limit(1).execute()
    fb_res = service_client.table("feedbacks").select("id, rating, comments, decision, interviewer_id, created_at, updated_at").eq("candidate_id", str(candidate_id)).eq("job_id", str(job_id)).order("created_at", desc=True).execute()

    job = job_res.data[0] if job_res.data else None
    org = None
    if job and job.get("organization_id"):
        org_res = service_client.table("organizations").select("id, name, logo, website, linkedin_url").eq("id", str(job["organization_id"])).limit(1).execute()
        org = org_res.data[0] if org_res.data else None

    return {
        "application": app_data,
        "candidate": cand_res.data[0] if cand_res.data else None,
        "job": job,
        "organization": org,
        "interview": int_res.data[0] if int_res.data else None,
        "feedbacks": fb_res.data or [],
    }


@router.post("/offer-letter/generate")
async def generate_offer_letter(request: OfferLetterGenerateRequest, current_user: User = Depends(get_current_user)):
    service_client = get_service_client()

    app_res = service_client.table("job_applications").select("id").eq("candidate_id", str(request.candidate_id)).eq("job_id", str(request.job_id)).limit(1).execute()
    if not app_res.data:
        raise HTTPException(status_code=404, detail="Application not found")

    candidate_res = service_client.table("candidates").select("first_name, last_name, email").eq("id", str(request.candidate_id)).limit(1).execute()
    job_res = service_client.table("jobs").select("id, title, description, salary_min, salary_max, salary_currency, pay_period, location, work_arrangement, organization_id").eq("id", str(request.job_id)).limit(1).execute()
    if not candidate_res.data or not job_res.data:
        raise HTTPException(status_code=404, detail="Candidate or job not found")

    candidate = candidate_res.data[0]
    job = job_res.data[0]
    org_res = service_client.table("organizations").select("id, name, logo, industry, domain, linkedin_url").eq("id", str(job["organization_id"])).limit(1).execute()
    org = org_res.data[0] if org_res.data else {"name": "Hiring Team", "logo": None, "industry": None, "domain": None, "linkedin_url": None}

    candidate_name = f"{candidate.get('first_name', '')} {candidate.get('last_name', '')}".strip() or "Candidate"
    markdown = await groq_service.generate_offer_letter_markdown(
        candidate_name=candidate_name,
        job_title=job.get("title", "Role"),
        organization_name=org.get("name", "Hiring Team"),
        organization_logo=org.get("logo"),
        organization_industry=org.get("industry"),
        job_description=job.get("description", ""),
        salary_min=job.get("salary_min"),
        salary_max=job.get("salary_max"),
        salary_currency=job.get("salary_currency"),
        pay_period=job.get("pay_period"),
        location=job.get("location"),
        work_arrangement=job.get("work_arrangement"),
    )

    return {
        "offer_markdown": markdown,
        "candidate": candidate,
        "job": job,
        "organization": org,
    }


@router.post("/offer-letter/send")
async def send_offer_letter(request: OfferLetterSendRequest, current_user: User = Depends(get_current_user)):
    service_client = get_service_client()

    app_res = service_client.table("job_applications").select("id").eq("candidate_id", str(request.candidate_id)).eq("job_id", str(request.job_id)).limit(1).execute()
    if not app_res.data:
        raise HTTPException(status_code=404, detail="Application not found")
    app_id = app_res.data[0]["id"]

    candidate_res = service_client.table("candidates").select("first_name, last_name, email").eq("id", str(request.candidate_id)).limit(1).execute()
    job_res = service_client.table("jobs").select("id, title, organization_id").eq("id", str(request.job_id)).limit(1).execute()
    if not candidate_res.data or not job_res.data:
        raise HTTPException(status_code=404, detail="Candidate or job not found")

    candidate = candidate_res.data[0]
    job = job_res.data[0]
    org_res = service_client.table("organizations").select("id, name, logo, industry").eq("id", str(job["organization_id"])).limit(1).execute()
    org = org_res.data[0] if org_res.data else {"name": "Hiring Team", "logo": None, "industry": None}

    candidate_name = f"{candidate.get('first_name', '')} {candidate.get('last_name', '')}".strip() or "Candidate"
    pdf_bytes = _generate_offer_pdf(
        candidate_name,
        job.get("title", "Role"),
        org.get("name", "Hiring Team"),
        request.offer_markdown,
        org.get("logo"),
        org.get("industry"),
        org.get("domain"),
        org.get("linkedin_url"),
    )
    pdf_filename = f"offer-letter-{candidate_name.replace(' ', '-').lower()}.pdf"

    sent = await email_service.send_offer_email(
        to_email=candidate.get("email"),
        candidate_name=candidate_name,
        job_title=job.get("title", "Role"),
        organization_name=org.get("name", "Hiring Team"),
        organization_logo=org.get("logo"),
        organization_industry=org.get("industry"),
        organization_domain=org.get("domain"),
        organization_linkedin_url=org.get("linkedin_url"),
        custom_message=request.email_message,
        offer_markdown=request.offer_markdown,
        pdf_bytes=pdf_bytes,
        pdf_filename=pdf_filename,
    )

    if not sent:
        raise HTTPException(status_code=500, detail="Failed to send offer email")

    service_client.table("job_applications").update({
        "status": CandidateStatusEnum.offer_extended.value,
        "updated_at": datetime.now().isoformat(),
    }).eq("id", app_id).execute()

    service_client.table("interviews").delete().eq("candidate_id", str(request.candidate_id)).eq("job_id", str(request.job_id)).execute()

    return {"message": "Offer letter sent successfully"}


@router.get("/hire/job-application/{application_id}")
async def get_hire_application_details(application_id: UUID, current_user: User = Depends(get_current_user)):
    if not _can_progress_to_hire(current_user):
        raise HTTPException(status_code=403, detail="You are not allowed to progress candidates to hire.")

    service_client = get_service_client()
    app_res = service_client.table("job_applications").select(
        "id, candidate_id, job_id, organization_id, status, source, ai_score, ai_rationale, assessment_responses, schedule_link, created_at, updated_at"
    ).eq("id", str(application_id)).limit(1).execute()
    if not app_res.data:
        raise HTTPException(status_code=404, detail="Application not found")

    app_data = app_res.data[0]

    cand_res = service_client.table("candidates").select("id, first_name, last_name, email, linkedin_url, resume_url").eq("id", app_data["candidate_id"]).limit(1).execute()
    job_res = service_client.table("jobs").select("id, title, description, requirements, location, salary_min, salary_max, salary_currency, pay_period, work_arrangement, organization_id").eq("id", app_data["job_id"]).limit(1).execute()
    int_res = service_client.table("interviews").select("*").eq("candidate_id", app_data["candidate_id"]).eq("job_id", app_data["job_id"]).limit(1).execute()
    fb_res = service_client.table("feedbacks").select("id, rating, comments, decision, interviewer_id, created_at, updated_at").eq("candidate_id", app_data["candidate_id"]).eq("job_id", app_data["job_id"]).order("created_at", desc=True).execute()

    job = job_res.data[0] if job_res.data else None
    org = None
    if job and job.get("organization_id"):
        org_res = service_client.table("organizations").select("id, name, logo, website, linkedin_url, industry").eq("id", str(job["organization_id"])).limit(1).execute()
        org = org_res.data[0] if org_res.data else None

    return {
        "application": app_data,
        "candidate": cand_res.data[0] if cand_res.data else None,
        "job": job,
        "organization": org,
        "interview": int_res.data[0] if int_res.data else None,
        "feedbacks": fb_res.data or [],
    }


@router.post("/hire/offer-letter/generate")
async def generate_offer_letter_for_hire(request: HireOfferLetterGenerateRequest, current_user: User = Depends(get_current_user)):
    if not _can_progress_to_hire(current_user):
        raise HTTPException(status_code=403, detail="You are not allowed to progress candidates to hire.")

    service_client = get_service_client()
    app_res = service_client.table("job_applications").select("id, candidate_id, job_id").eq("id", str(request.job_application_id)).limit(1).execute()
    if not app_res.data:
        raise HTTPException(status_code=404, detail="Application not found")

    application = app_res.data[0]
    return await generate_offer_letter(
        OfferLetterGenerateRequest(candidate_id=UUID(application["candidate_id"]), job_id=UUID(application["job_id"])),
        current_user,
    )


@router.post("/hire/offer-letter/send")
async def send_offer_letter_for_hire(request: HireOfferLetterSendRequest, current_user: User = Depends(get_current_user)):
    if not _can_progress_to_hire(current_user):
        raise HTTPException(status_code=403, detail="You are not allowed to progress candidates to hire.")

    service_client = get_service_client()
    app_res = service_client.table("job_applications").select("id, candidate_id, job_id").eq("id", str(request.job_application_id)).limit(1).execute()
    if not app_res.data:
        raise HTTPException(status_code=404, detail="Application not found")

    application = app_res.data[0]
    return await send_offer_letter(
        OfferLetterSendRequest(
            candidate_id=UUID(application["candidate_id"]),
            job_id=UUID(application["job_id"]),
            offer_markdown=request.offer_markdown,
            email_message=request.email_message,
        ),
        current_user,
    )


@router.get("/hire/panel/{org_id}")
async def get_hiring_panel_candidates(org_id: UUID, current_user: User = Depends(get_current_user)):
    if not _can_progress_to_hire(current_user):
        raise HTTPException(status_code=403, detail="You are not allowed to access the hiring panel")

    service_client = get_service_client()
    org_id_str = str(org_id)
    _ensure_org_access(current_user, org_id_str)

    apps_query = service_client.table("job_applications").select(
        "id, candidate_id, job_id, organization_id, status, source, ai_score, ai_rationale, assessment_responses, schedule_link, created_at, updated_at, hired_at"
    ).eq("organization_id", org_id_str).in_("status", [
        CandidateStatusEnum.offer_extended.value,
        CandidateStatusEnum.offer_accepted.value,
        "Hired",
    ])

    if current_user.role == RoleEnum.hiring_manager:
        scoped_job_ids = _get_hiring_manager_scoped_job_ids(service_client, org_id_str, str(current_user.id))
        if not scoped_job_ids:
            return []
        apps_query = apps_query.in_("job_id", scoped_job_ids)

    apps_res = apps_query.order("updated_at", desc=True).execute()
    applications = apps_res.data or []
    if not applications:
        return []

    candidate_ids = list({app["candidate_id"] for app in applications})
    job_ids = list({app["job_id"] for app in applications})

    candidates_res = service_client.table("candidates").select(
        "id, first_name, last_name, email, linkedin_url, resume_url"
    ).in_("id", candidate_ids).execute()
    jobs_res = service_client.table("jobs").select(
        "id, title, status, assigned_to, hiring_manager_id, location"
    ).in_("id", job_ids).execute()

    candidate_map = {row["id"]: row for row in (candidates_res.data or [])}
    job_map = {row["id"]: row for row in (jobs_res.data or [])}

    return [
        {
            **app,
            "candidate": candidate_map.get(app["candidate_id"]),
            "job": job_map.get(app["job_id"]),
        }
        for app in applications
    ]


@router.patch("/hire/panel/{job_application_id}/status")
async def update_hiring_panel_status(
    job_application_id: UUID,
    request: HirePanelStatusUpdateRequest,
    current_user: User = Depends(get_current_user),
):
    if not _can_progress_to_hire(current_user):
        raise HTTPException(status_code=403, detail="You are not allowed to update hiring status")

    next_status = (request.status or "").strip()
    allowed_statuses = {
        CandidateStatusEnum.offer_extended.value,
        CandidateStatusEnum.offer_accepted.value,
        "Hired",
    }
    if next_status not in allowed_statuses:
        raise HTTPException(status_code=400, detail="Invalid status. Allowed: Offer Extended, Offer Accepted, Hired")

    service_client = get_service_client()
    app_res = service_client.table("job_applications").select(
        "id, organization_id, job_id, status"
    ).eq("id", str(job_application_id)).limit(1).execute()
    if not app_res.data:
        raise HTTPException(status_code=404, detail="Job application not found")

    application = app_res.data[0]
    org_id_str = str(application["organization_id"])
    _ensure_org_access(current_user, org_id_str)

    if current_user.role == RoleEnum.hiring_manager:
        scoped_job_ids = _get_hiring_manager_scoped_job_ids(service_client, org_id_str, str(current_user.id))
        if application["job_id"] not in scoped_job_ids:
            raise HTTPException(status_code=403, detail="You can only manage applications for jobs assigned to you")

    update_payload = {
        "status": next_status,
        "updated_at": datetime.now().isoformat(),
        "hired_at": datetime.now().isoformat() if next_status == "Hired" else None,
    }

    updated_res = service_client.table("job_applications").update(update_payload).eq("id", str(job_application_id)).execute()
    if not updated_res.data:
        raise HTTPException(status_code=500, detail="Failed to update hiring status")

    return {"message": "Status updated", "application": updated_res.data[0]}
