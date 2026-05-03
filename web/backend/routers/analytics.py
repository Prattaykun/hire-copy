from fastapi import APIRouter, Depends, HTTPException
from typing import List, Dict, Any, Optional
from uuid import UUID
from database import get_supabase
from pydantic import BaseModel
from datetime import datetime, timezone, timedelta
from routers.auth import get_current_user
from models import User

router = APIRouter(
    prefix="/api/analytics",
    tags=["analytics"],
)

ALLOWED_SUCCESS_METRICS_ROLES = {"Super Admin", "HR Head"}


def _parse_dt(value: Optional[str]) -> Optional[datetime]:
    if not value:
        return None
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except Exception:
        return None


def _days_between(start: Optional[datetime], end: Optional[datetime]) -> Optional[float]:
    if not start or not end:
        return None
    delta = (end - start).total_seconds() / 86400
    if delta < 0:
        return None
    return delta


def _safe_pct(numerator: float, denominator: float) -> float:
    if denominator <= 0:
        return 0.0
    return round((numerator / denominator) * 100, 2)


def _safe_avg(values: List[float], default: float = 0.0) -> float:
    valid = [v for v in values if isinstance(v, (int, float))]
    if not valid:
        return default
    return round(sum(valid) / len(valid), 2)


def _month_key(value: datetime) -> str:
    return value.strftime("%Y-%m")

@router.get("/metrics/{org_id}")
async def get_key_metrics(org_id: UUID):
    """Get high-level metrics for the organization"""
    supabase = get_supabase()
    
    try:
        # Total Jobs
        jobs_res = supabase.table("jobs").select("id", count="exact").eq("organization_id", str(org_id)).execute()
        total_jobs = jobs_res.count

        # Total Candidates (Represented by Total Applications)
        cands_res = supabase.table("job_applications").select("id", count="exact").eq("organization_id", str(org_id)).execute()
        total_candidates = cands_res.count
        
        # Active Jobs (status = 'Published') - Assuming 'Published' is the active status
        active_jobs_res = supabase.table("jobs").select("id", count="exact").eq("organization_id", str(org_id)).eq("status", "Published").execute()
        active_jobs = active_jobs_res.count

        # Avg Time to Hire Calculation
        hired_res = supabase.table("job_applications").select("created_at, hired_at").eq("organization_id", str(org_id)).eq("status", "Hired").execute()
        
        avg_time_to_hire = "N/A"
        if hired_res.data:
            from datetime import datetime
            total_days = 0
            count = 0
            for c in hired_res.data:
                c_created = c.get("created_at")
                c_hired = c.get("hired_at")
                if c_created and c_hired:
                    try:
                        # Handle potential 'Z' suffix for UTC
                        created = datetime.fromisoformat(c_created.replace('Z', '+00:00'))
                        hired = datetime.fromisoformat(c_hired.replace('Z', '+00:00'))
                        diff_days = (hired - created).days
                        # Ensure days is not negative due to weird data
                        total_days += max(0, diff_days)
                        count += 1
                    except Exception:
                        pass
            
            if count > 0:
                avg_time_to_hire = f"{max(1, total_days // count)} days"

        return {
            "total_jobs": total_jobs,
            "total_candidates": total_candidates,
            "active_jobs": active_jobs,
            "avg_time_to_hire": avg_time_to_hire 
        }
    except Exception as e:
        print(f"Error fetching metrics: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/pipeline/{org_id}")
async def get_pipeline_data(org_id: UUID):
    """Get candidate counts by status for the funnel"""
    supabase = get_supabase()
    
    try:
        # Fetch all candidates status for the org
        # In a real app with huge data, use RPC or aggregated query. 
        # For MVP, fetching 'status' column is fine.
        res = supabase.table("job_applications").select("status").eq("organization_id", str(org_id)).execute()
        
        # Aggregate
        counts = {}
        for item in res.data:
            status = item.get("status", "Unknown") or "Unknown"
            
            # Use raw string as they match CandidateStatusEnum which are capitalised
            counts[status] = counts.get(status, 0) + 1
            
        # Define standard funnel order based on enums + Hired
        funnel_order = ["Sourced", "Applied", "Assessment Pending", "Assessment Completed", "Invited", "Interview Scheduled", "Interview Completed", "Offer Extended", "Offer Accepted", "Hired", "Rejected"]
        
        pipeline_data = []
        for stage in funnel_order:
            pipeline_data.append({
                "name": stage,
                "value": counts.get(stage, 0)
            })
            
        return pipeline_data
    except Exception as e:
        print(f"Error fetching pipeline: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/distribution/{org_id}")
async def get_distribution_data(org_id: UUID):
    """Get candidate distribution by status (for pie chart)"""
    return await get_pipeline_data(org_id)

@router.get("/suggestions/{org_id}")
async def get_analytics_suggestions(org_id: UUID):
    """Generate business insights based on current metrics and pipeline data using Groq/Gemini."""
    # First, gather data
    metrics = await get_key_metrics(org_id)
    pipeline = await get_pipeline_data(org_id)
    
    import os
    import requests
    from langchain_groq import ChatGroq
    from langchain_google_genai import ChatGoogleGenerativeAI
    from langchain_core.messages import SystemMessage, HumanMessage

    groq_models = ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "mixtral-8x7b-32768", "gemma2-9b-it"]
    groq_api_key = os.getenv("GROQ_API_KEY")
    try:
        if groq_api_key:
            headers = {"Authorization": f"Bearer {groq_api_key}", "Content-Type": "application/json"}
            resp = requests.get("https://api.groq.com/openai/v1/models", headers=headers, timeout=5)
            if resp.status_code == 200:
                all_models = [m['id'] for m in resp.json().get('data', [])]
                groq_models = [m for m in all_models if "whisper" not in m and "vision" not in m and "guard" not in m]
    except Exception as e:
        print(f"Could not fetch dynamic Groq models: {e}. Using defaults.")

    gemini_models = ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash", "gemini-2.0-flash-exp", "gemini-2.0-flash-lite"]
    
    llms = []
    
    if groq_api_key:
        for m in groq_models:
            llms.append(ChatGroq(model_name=m, temperature=0.7, max_retries=0, groq_api_key=groq_api_key))
            
    gemini_key = os.getenv("GEMINI_API_KEY")
    if gemini_key:
        for m in gemini_models:
            llms.append(ChatGoogleGenerativeAI(model=m, temperature=0.7, max_retries=0, google_api_key=gemini_key))
            
    if not llms:
        raise HTTPException(status_code=500, detail="No AI Models configured (Missing GROQ/GEMINI API Keys)")
        
    fallback_llm = llms[0].with_fallbacks(llms[1:])
    
    prompt = f"""
    You are an expert Talent Acquisition Consultant. Review the following recruitment analytics for our organization and provide 3-5 high-impact, actionable insights or recommendations to improve our hiring pipeline.

    Metrics:
    - Total Jobs: {metrics.get('total_jobs')}
    - Active Jobs: {metrics.get('active_jobs')}
    - Total Candidates: {metrics.get('total_candidates')}
    - Average Time to Hire: {metrics.get('avg_time_to_hire')}

    Pipeline Funnel Counts:
    """
    for stage in pipeline:
        prompt += f"- {stage['name']}: {stage['value']}\n"
        
    prompt += "\nFormat your response in beautiful markdown with brief headings and bullet points. Keep it concise, engaging, and highly specific to the data provided."

    messages = [
        SystemMessage(content="You are a data-driven recruitment advisor."),
        HumanMessage(content=prompt)
    ]
    
    try:
        response = await fallback_llm.ainvoke(messages)
        return {"suggestion": response.content}
    except Exception as e:
        print(f"Error generating AI suggestions: {e}")
        raise HTTPException(status_code=500, detail="Failed to generate AI suggestions from language models.")


@router.get("/success-metrics/{org_id}")
async def get_success_metrics(org_id: UUID, current_user: User = Depends(get_current_user)):
    user_role = str(current_user.role.value if hasattr(current_user.role, "value") else current_user.role)
    if user_role not in ALLOWED_SUCCESS_METRICS_ROLES:
        raise HTTPException(status_code=403, detail="Only Super Admin and HR Head can access Success Metrics")

    user_org_ids = [str(org) for org in (current_user.organization_id or [])]
    if user_role != "Super Admin" and str(org_id) not in user_org_ids:
        raise HTTPException(status_code=403, detail="You do not have access to this organization")

    supabase = get_supabase()

    try:
        jobs_res = supabase.table("jobs").select(
            "id, organization_id, created_at, status, seniority_level, created_by"
        ).eq("organization_id", str(org_id)).execute()
        jobs = jobs_res.data or []
        job_ids = [str(job.get("id")) for job in jobs if job.get("id")]

        apps_res = supabase.table("job_applications").select(
            "id, candidate_id, job_id, organization_id, status, source, ai_score, created_at, updated_at, hired_at"
        ).eq("organization_id", str(org_id)).execute()
        applications = apps_res.data or []

        feedbacks = []
        interviews = []
        if job_ids:
            feedbacks_res = supabase.table("feedbacks").select(
                "id, candidate_id, interviewer_id, job_id, rating, decision, created_at"
            ).in_("job_id", job_ids).execute()
            feedbacks = feedbacks_res.data or []

            interviews_res = supabase.table("interviews").select(
                "id, candidate_id, interviewer_id, job_id, status, created_at"
            ).in_("job_id", job_ids).execute()
            interviews = interviews_res.data or []

        org_res = supabase.table("organizations").select("id, created_at").eq("id", str(org_id)).execute()
        org = (org_res.data or [{}])[0]

        org_users_res = supabase.table("users").select("id, role, created_at").contains("organization_id", [str(org_id)]).execute()
        org_users = org_users_res.data or []

        now = datetime.now(timezone.utc)
        since_7 = now - timedelta(days=7)
        since_30 = now - timedelta(days=30)
        since_90 = now - timedelta(days=90)

        jobs_by_id = {str(job.get("id")): job for job in jobs}

        hired_like = [a for a in applications if a.get("status") in {"Offer Accepted", "Hired"}]
        hired_only = [a for a in applications if a.get("status") == "Hired"]
        sourced_apps = [a for a in applications if a.get("status") == "Sourced"]
        applied_apps = [a for a in applications if a.get("status") == "Applied"]
        assessment_completed = [a for a in applications if a.get("status") == "Assessment Completed"]
        assessment_pending = [a for a in applications if a.get("status") == "Assessment Pending"]
        offer_extended = [a for a in applications if a.get("status") == "Offer Extended"]
        offer_accepted = [a for a in applications if a.get("status") in {"Offer Accepted", "Hired"}]

        tqh_days = []
        time_to_fill_days = []
        monthly_hires_map: Dict[str, int] = {}
        for app in hired_like:
            job = jobs_by_id.get(str(app.get("job_id")))
            job_created = _parse_dt((job or {}).get("created_at"))
            acceptance_time = _parse_dt(app.get("hired_at")) or _parse_dt(app.get("updated_at"))
            days = _days_between(job_created, acceptance_time)
            if days is not None:
                tqh_days.append(days)
                time_to_fill_days.append(days)
            if acceptance_time:
                key = _month_key(acceptance_time)
                monthly_hires_map[key] = monthly_hires_map.get(key, 0) + 1

        activity_user_ids = set()
        for job in jobs:
            created = _parse_dt(job.get("created_at"))
            if created and created >= since_7 and job.get("created_by"):
                activity_user_ids.add(str(job.get("created_by")))

        for interview in interviews:
            created = _parse_dt(interview.get("created_at"))
            if created and created >= since_7 and interview.get("interviewer_id"):
                activity_user_ids.add(str(interview.get("interviewer_id")))

        for feedback in feedbacks:
            created = _parse_dt(feedback.get("created_at"))
            if created and created >= since_7 and feedback.get("interviewer_id"):
                activity_user_ids.add(str(feedback.get("interviewer_id")))

        org_created_at = _parse_dt(org.get("created_at"))
        first_hire_ts = None
        for app in hired_only:
            hire_ts = _parse_dt(app.get("hired_at")) or _parse_dt(app.get("updated_at"))
            if not hire_ts:
                continue
            if first_hire_ts is None or hire_ts < first_hire_ts:
                first_hire_ts = hire_ts

        org_activation_within_60 = 0
        if org_created_at and first_hire_ts:
            diff = _days_between(org_created_at, first_hire_ts)
            if diff is not None and diff <= 60:
                org_activation_within_60 = 1

        active_30_users = set()
        active_90_users = set()
        historical_users = set()
        for user in org_users:
            created = _parse_dt(user.get("created_at"))
            user_id = str(user.get("id")) if user.get("id") else None
            if not user_id:
                continue
            if created and created < since_30:
                historical_users.add(user_id)
            if created and created >= since_30:
                active_30_users.add(user_id)
            if created and created >= since_90:
                active_90_users.add(user_id)

        retention_30 = _safe_pct(len(active_30_users.intersection(historical_users)), len(historical_users)) if historical_users else 0.0
        retention_90 = _safe_pct(len(active_90_users.intersection(historical_users)), len(historical_users)) if historical_users else 0.0

        jobs_created_last_30 = 0
        for job in jobs:
            created = _parse_dt(job.get("created_at"))
            if created and created >= since_30:
                jobs_created_last_30 += 1

        candidates_per_job = (len(sourced_apps) / len(jobs)) if jobs else 0.0
        assessments_total = len(assessment_completed) + len(assessment_pending)
        assessment_completion_rate = _safe_pct(len(assessment_completed), assessments_total)

        interview_scheduled_count = len([a for a in applications if a.get("status") == "Interview Scheduled"])
        interview_completed_count = len([a for a in applications if a.get("status") == "Interview Completed"])

        feedback_ratings = [float(f.get("rating")) for f in feedbacks if f.get("rating") is not None]

        interview_to_decision = []
        for app in applications:
            if app.get("status") not in {"Offer Extended", "Offer Accepted", "Hired", "Rejected"}:
                continue
            related_interviews = [i for i in interviews if str(i.get("candidate_id")) == str(app.get("candidate_id")) and str(i.get("job_id")) == str(app.get("job_id"))]
            if not related_interviews:
                continue
            latest_interview = max((_parse_dt(i.get("created_at")) for i in related_interviews), default=None)
            decision_time = _parse_dt(app.get("updated_at"))
            days = _days_between(latest_interview, decision_time)
            if days is not None:
                interview_to_decision.append(days)

        feedback_submission_rate = _safe_pct(len(feedbacks), len(interviews)) if interviews else 0.0

        ai_scores = []
        for app in applications:
            try:
                ai_scores.append(float(app.get("ai_score")))
            except Exception:
                continue

        hired_scores = []
        rejected_scores = []
        for app in applications:
            score = None
            try:
                score = float(app.get("ai_score"))
            except Exception:
                pass
            if score is None:
                continue
            if app.get("status") in {"Offer Accepted", "Hired"}:
                hired_scores.append(score)
            if app.get("status") == "Rejected":
                rejected_scores.append(score)

        high_threshold = 70
        low_threshold = 40
        false_positive = len([a for a in applications if a.get("status") == "Rejected" and (float(a.get("ai_score")) if str(a.get("ai_score") or "").replace('.', '', 1).isdigit() else -1) >= high_threshold])
        false_negative = len([a for a in applications if a.get("status") in {"Offer Accepted", "Hired"} and (float(a.get("ai_score")) if str(a.get("ai_score") or "").replace('.', '', 1).isdigit() else 101) <= low_threshold])

        source_counts: Dict[str, int] = {}
        for app in applications:
            source = app.get("source") or "Unknown"
            source_counts[source] = source_counts.get(source, 0) + 1

        status_counts: Dict[str, int] = {}
        for app in applications:
            status = app.get("status") or "Unknown"
            status_counts[status] = status_counts.get(status, 0) + 1

        monthly_hires = [{"month": k, "count": v} for k, v in sorted(monthly_hires_map.items())]
        source_breakdown = [{"name": key, "value": value} for key, value in source_counts.items()]
        pipeline_distribution = [{"name": key, "value": value} for key, value in status_counts.items()]

        response_payload = {
            "north_star": {
                "time_to_quality_hire_days": _safe_avg(tqh_days),
                "label": "Average days from job posting to accepted offer",
            },
            "platform_level": {
                "growth": {
                    "monthly_active_organizations": 1 if (jobs_created_last_30 > 0 or len(applications) > 0) else 0,
                    "weekly_active_users": len(activity_user_ids),
                    "organization_activation_rate_60d": _safe_pct(org_activation_within_60, 1),
                    "user_retention_30_day": retention_30,
                    "user_retention_90_day": retention_90,
                    "net_revenue_retention": None,
                },
                "engagement": {
                    "jobs_created_per_org_per_month": round(jobs_created_last_30 / 1, 2),
                    "candidates_sourced_per_job": round(candidates_per_job, 2),
                    "assessment_completion_rate": assessment_completion_rate,
                    "average_session_duration_minutes": None,
                    "feature_adoption_rates": {
                        "sourcing_engine": _safe_pct(len(sourced_apps), len(applications) or 1),
                        "assessment_module": _safe_pct(assessments_total, len(applications) or 1),
                        "interview_module": _safe_pct(len(interviews), len(applications) or 1),
                    },
                },
            },
            "user_level": {
                "hr_manager": {
                    "time_to_fill_by_role_type_days": _safe_avg(time_to_fill_days),
                    "sourcing_efficiency": _safe_pct(len(applied_apps), len(sourced_apps) or 1),
                    "pipeline_velocity_days": _safe_avg(interview_to_decision),
                    "quality_of_hire_score": _safe_avg(feedback_ratings),
                },
                "hiring_manager": {
                    "time_spent_per_candidate_review_minutes": None,
                    "interview_to_decision_time_days": _safe_avg(interview_to_decision),
                    "feedback_submission_rate": feedback_submission_rate,
                    "satisfaction_score": _safe_avg(feedback_ratings),
                },
                "candidate": {
                    "application_completion_rate": _safe_pct(len(applied_apps), len(sourced_apps) or 1),
                    "assessment_completion_rate": assessment_completion_rate,
                    "interview_show_rate": _safe_pct(interview_completed_count, interview_scheduled_count or 1),
                    "candidate_nps": None,
                    "offer_acceptance_rate": _safe_pct(len(offer_accepted), len(offer_extended) or 1),
                },
            },
            "feature_level": {
                "ai_jd_generator": {
                    "usage_rate": _safe_pct(len(jobs), len(jobs) or 1),
                    "edit_rate": None,
                    "time_saved_vs_manual_minutes": None,
                },
                "ai_scoring": {
                    "score_accuracy_proxy": round(_safe_avg(hired_scores) - _safe_avg(rejected_scores), 2),
                    "false_positive_rate": _safe_pct(false_positive, len(applications) or 1),
                    "false_negative_rate": _safe_pct(false_negative, len(applications) or 1),
                    "hiring_manager_override_rate": None,
                },
                "sourcing_engine": {
                    "profiles_sourced_per_search": round(len(sourced_apps) / max(1, len(jobs)), 2),
                    "outreach_response_rate": _safe_pct(len(applied_apps), len(sourced_apps) or 1),
                    "source_to_hire_conversion": _safe_pct(len(hired_only), len(sourced_apps) or 1),
                },
            },
            "charts": {
                "monthly_hires": monthly_hires,
                "source_breakdown": source_breakdown,
                "pipeline_distribution": pipeline_distribution,
                "funnel": [
                    {"name": "Sourced", "value": len(sourced_apps)},
                    {"name": "Applied", "value": len(applied_apps)},
                    {"name": "Assessment Completed", "value": len(assessment_completed)},
                    {"name": "Interview Completed", "value": interview_completed_count},
                    {"name": "Offer Extended", "value": len(offer_extended)},
                    {"name": "Offer Accepted", "value": len(offer_accepted)},
                ],
            },
        }

        return response_payload
    except Exception as e:
        print(f"Error building success metrics: {e}")
        raise HTTPException(status_code=500, detail="Failed to compute success metrics")
