from fastapi import APIRouter, HTTPException, Body
from pydantic import BaseModel
from typing import Optional
from datetime import datetime, timezone
from uuid import uuid4
from models import UserCreate, UserLogin
from services.auth import auth_service
from database import get_service_client

service_client = get_service_client()

router = APIRouter(
    prefix="/api/auth",
    tags=["auth"],
    responses={404: {"description": "Not found"}},
)

ROLE_PRIORITY = {
    "Candidate": 1,
    "Interviewer": 2,
    "Hiring Manager": 3,
    "HR Manager": 4,
    "HR Head": 5,
    "Super Admin": 6,
}


def _safe_model_dump(value):
    try:
        return value.model_dump()
    except AttributeError:
        try:
            return value.dict()
        except AttributeError:
            return value.__dict__ if hasattr(value, '__dict__') else {}


def _get_best_role(*roles: Optional[str]) -> str:
    best_role = "Candidate"
    best_priority = ROLE_PRIORITY[best_role]

    for role in roles:
        if not role:
            continue
        priority = ROLE_PRIORITY.get(role, 0)
        if priority > best_priority:
            best_role = role
            best_priority = priority

    return best_role


def _normalize_org_ids(org_ids) -> list[str]:
    if not org_ids:
        return []
    if isinstance(org_ids, list):
        return [str(org_id) for org_id in org_ids if org_id]
    return [str(org_ids)]


def _load_pending_invitation_data(email: str) -> tuple[list[str], Optional[str]]:
    normalized_email = email.strip().lower()
    current_time = datetime.now(timezone.utc).isoformat()
    invite_res = service_client.table("team_invitations") \
        .select("organization_id, role") \
        .ilike("email", normalized_email) \
        .eq("status", "pending") \
        .gt("expires_at", current_time) \
        .execute()

    invited_org_ids: list[str] = []
    invited_role: Optional[str] = None

    for invite in invite_res.data or []:
        organization_id = str(invite.get("organization_id"))
        if organization_id and organization_id not in invited_org_ids:
            invited_org_ids.append(organization_id)
        invited_role = _get_best_role(invited_role, invite.get("role"))

    return invited_org_ids, invited_role


def ensure_user_profile_from_invitation(
    user_id: str,
    email: str,
    *,
    fallback_name: Optional[str] = None,
    fallback_role: str = "Candidate",
    fallback_avatar_url: Optional[str] = None,
):
    existing_profile_res = service_client.table("users").select("*").eq("id", user_id).execute()
    existing_profile = existing_profile_res.data[0] if existing_profile_res.data else {}

    invited_org_ids, invited_role = _load_pending_invitation_data(email)
    existing_org_ids = _normalize_org_ids(existing_profile.get("organization_id"))

    merged_org_ids = existing_org_ids[:]
    for org_id in invited_org_ids:
        if org_id not in merged_org_ids:
            merged_org_ids.append(org_id)

    resolved_role = _get_best_role(
        existing_profile.get("role"),
        invited_role,
        fallback_role,
    )

    update_data = {
        "id": user_id,
        "email": email,
        "name": existing_profile.get("name") or fallback_name or email,
        "role": resolved_role,
        "organization_id": merged_org_ids or existing_profile.get("organization_id") or [],
        "avatar_url": existing_profile.get("avatar_url") or fallback_avatar_url,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }

    if existing_profile.get("created_at"):
        update_data["created_at"] = existing_profile.get("created_at")

    profile_res = service_client.table("users").upsert(update_data).execute()
    if not profile_res.data:
        raise HTTPException(status_code=500, detail="Failed to synchronize user profile")

    return profile_res.data[0]

@router.post("/signup")
async def signup(user: UserCreate):
    # Backward-compatible default: public signup creates candidate accounts.
    try:
        res = auth_service.sign_up(user.email, user.password, user.name, "Candidate")
        if hasattr(res, 'user') and res.user:
             response_data = _safe_model_dump(res)
             profile = ensure_user_profile_from_invitation(
                 str(res.user.id),
                 res.user.email,
                 fallback_name=user.name,
                 fallback_role="Candidate",
                 fallback_avatar_url=res.user.user_metadata.get('avatar_url') if getattr(res.user, 'user_metadata', None) else None,
             )
             response_data["profile"] = profile
             response_data.setdefault("message", "User created successfully")
             return response_data
        # Supabase might return different structure on error or success
        return res
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/signup/candidate")
async def signup_candidate(user: UserCreate):
    try:
        res = auth_service.sign_up(user.email, user.password, user.name, "Candidate")
        if hasattr(res, 'user') and res.user:
             response_data = _safe_model_dump(res)
             profile = ensure_user_profile_from_invitation(
                 str(res.user.id),
                 res.user.email,
                 fallback_name=user.name,
                 fallback_role="Candidate",
                 fallback_avatar_url=res.user.user_metadata.get('avatar_url') if getattr(res.user, 'user_metadata', None) else None,
             )
             response_data["profile"] = profile
             response_data.setdefault("message", "Candidate user created successfully")
             return response_data
        return res
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/signup/organization")
async def signup_organization(user: UserCreate):
    try:
        res = auth_service.sign_up(user.email, user.password, user.name, "Super Admin")
        if hasattr(res, 'user') and res.user:
             response_data = _safe_model_dump(res)
             profile = ensure_user_profile_from_invitation(
                 str(res.user.id),
                 res.user.email,
                 fallback_name=user.name,
                 fallback_role="Super Admin",
                 fallback_avatar_url=res.user.user_metadata.get('avatar_url') if getattr(res.user, 'user_metadata', None) else None,
             )
             response_data["profile"] = profile
             response_data.setdefault("message", "Organization user created successfully")
             return response_data
        return res
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/login")
async def login(user: UserLogin):
    try:
        # 1. Login with Supabase
        res = auth_service.login(user.email, user.password)
        
        # 2. Fetch User Profile from public.users
        # res.user is the Supabase User object
        if hasattr(res, 'user') and res.user:
            user_id = res.user.id
            profile = ensure_user_profile_from_invitation(
                str(user_id),
                res.user.email,
                fallback_name=res.user.user_metadata.get('name') if getattr(res.user, 'user_metadata', None) else None,
                fallback_role=res.user.user_metadata.get('role', 'Candidate') if getattr(res.user, 'user_metadata', None) else 'Candidate',
                fallback_avatar_url=res.user.user_metadata.get('avatar_url') if getattr(res.user, 'user_metadata', None) else None,
            )
            
            # 3. Construct response that includes profile info
            # We can't easily modify res (it's a Pydantic model or object from supabase-py)
            # So we'll return a dict merging them
            
            response_data = _safe_model_dump(res)

            # Ensure 'user' is in response_data if not already (Supabase response usually has it)
            if 'user' not in response_data:
                 print("WARNING: 'user' key missing in response_data dump")

            print(f"DEBUG: Synchronized profile for {user.email}: {profile}")
            response_data['profile'] = profile
                
            return response_data
            
        return res
    except Exception as e:
        print(f"Login error TRACE: {e}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/oauth-url")
async def oauth_url(provider: str, redirect_url: str, role: Optional[str] = None):
    try:
        url = auth_service.get_oauth_url(provider, redirect_url, role)
        return {"url": url}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/oauth-url/signup/candidate")
async def oauth_signup_candidate_url(provider: str, redirect_url: str):
    try:
        url = auth_service.get_oauth_url(provider, redirect_url, "Candidate")
        return {"url": url}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/oauth-url/signup/organization")
async def oauth_signup_organization_url(provider: str, redirect_url: str):
    try:
        url = auth_service.get_oauth_url(provider, redirect_url, "Super Admin")
        return {"url": url}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

class TokenSchema(BaseModel):
    access_token: str

@router.post("/sync")
async def sync_user(token: TokenSchema):
    try:
        t_len = len(token.access_token)
        t_dots = token.access_token.count('.')
        print(f"DEBUG: sync_user token len={t_len}, dots={t_dots}")
        print(f"DEBUG: token start={token.access_token[:10]}... end=...{token.access_token[-10:]}")
        
        # get_user_session returns a Supabase User object
        user = auth_service.get_user_session(token.access_token)
        print(f"DEBUG: get_user_session success: {user}")
        
        # Construct response
        response_data = {"user": user.user}
        
        # Fetch Profile
        if user.user:
            try:
                profile = ensure_user_profile_from_invitation(
                    str(user.user.id),
                    user.user.email,
                    fallback_name=user.user.user_metadata.get('name') or user.user.user_metadata.get('full_name') if getattr(user.user, 'user_metadata', None) else None,
                    fallback_role=user.user.user_metadata.get('role', 'Candidate') if getattr(user.user, 'user_metadata', None) else 'Candidate',
                    fallback_avatar_url=user.user.user_metadata.get('avatar_url') or user.user.user_metadata.get('picture') if getattr(user.user, 'user_metadata', None) else None,
                )
                print(f"DEBUG: Found profile for sync: {profile}")
                response_data['profile'] = profile
            except Exception as e:
                print(f"DEBUG: Failed to fetch profile in sync: {e}")

        return response_data
    except Exception as e:
        print(f"DEBUG: sync_user failed: {str(e)}")
        raise HTTPException(status_code=401, detail=f"Invalid token: {str(e)}")
class CodeSchema(BaseModel):
    code: str

class RefreshSchema(BaseModel):
    refresh_token: str

@router.post("/refresh")
async def refresh_session(data: RefreshSchema):
    try:
        res = auth_service.refresh_session(data.refresh_token)
        try:
            response_data = res.model_dump()
        except AttributeError:
            try:
                response_data = res.dict()
            except AttributeError:
                response_data = res.__dict__ if hasattr(res, '__dict__') else {}
        return response_data
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Failed to refresh session: {str(e)}")

@router.post("/exchange")
async def exchange_code(code_data: CodeSchema):
    try:
        res = auth_service.exchange_code_for_session(code_data.code)
        
        # Determine if res is object or model and get dict
        response_data = _safe_model_dump(res)

        # Fetch Profile if user exists
        # In exchange response, user might be in 'user' key
        user_obj = None
        if hasattr(res, 'user') and res.user:
            user_obj = res.user
        elif 'user' in response_data:
             # If it's a dict
             user_obj = response_data['user']
             
        if user_obj:
            # If user_obj is a dict, get id; if object, get .id
            uid = user_obj.get('id') if isinstance(user_obj, dict) else getattr(user_obj, 'id', None)
            email = user_obj.get('email') if isinstance(user_obj, dict) else getattr(user_obj, 'email', None)
            user_metadata = user_obj.get('user_metadata', {}) if isinstance(user_obj, dict) else getattr(user_obj, 'user_metadata', {})
            
            if uid and email:
                try:
                    profile = ensure_user_profile_from_invitation(
                        str(uid),
                        email,
                        fallback_name=user_metadata.get('name') or user_metadata.get('full_name'),
                        fallback_role=user_metadata.get('role', 'Candidate'),
                        fallback_avatar_url=user_metadata.get('avatar_url') or user_metadata.get('picture'),
                    )
                    print(f"DEBUG: Found profile for exchange: {profile}")
                    response_data['profile'] = profile
                except Exception as e:
                     print(f"DEBUG: Failed to fetch profile in exchange: {e}")
        
        return response_data
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.get("/profile")
async def get_profile(token: str):
    """
    Fetch the public user profile (including organization_id)
    """
    try:
        # 1. Verify token / get user ID
        user_session = auth_service.get_user_session(token)
        if not user_session or not user_session.user:
            raise HTTPException(status_code=401, detail="Invalid token")
            
        user_id = user_session.user.id
        profile = ensure_user_profile_from_invitation(
            str(user_id),
            user_session.user.email,
            fallback_name=user_session.user.user_metadata.get('name') or user_session.user.user_metadata.get('full_name') if getattr(user_session.user, 'user_metadata', None) else None,
            fallback_role=user_session.user.user_metadata.get('role', 'Candidate') if getattr(user_session.user, 'user_metadata', None) else 'Candidate',
            fallback_avatar_url=user_session.user.user_metadata.get('avatar_url') or user_session.user.user_metadata.get('picture') if getattr(user_session.user, 'user_metadata', None) else None,
        )
        
        # 2. Fetch from public.users using Supabase client
        # We need a service method or direct DB call. 
        # For simplicity, using auth_service.supabase here, essentially acting as service layer
        res = service_client.table("users").select("*").eq("id", user_id).single().execute()
        
        if not res.data:
            # Fallback if public user doesn't exist yet (sync issue?)
            return profile
            
        return res.data
        
    except Exception as e:
        print(f"Profile fetch error: {e}")
        raise HTTPException(status_code=400, detail=str(e))

# --- Dependencies ---
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi import Depends
from models import User, RoleEnum

security = HTTPBearer()

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> User:
    """
    Validates the Bearer token and returns the current user.
    """
    token = credentials.credentials
    try:
        # 1. Verify token with Supabase Auth
        user_session = auth_service.get_user_session(token)
        if not user_session or not user_session.user:
            raise HTTPException(status_code=401, detail="Invalid token or expired session")
            
        auth_user_id = user_session.user.id
        email = user_session.user.email

        # 2. Fetch User Profile from public.users to get role and organization_id
        # We need this to return a full User model
        profile_res = service_client.table("users").select("*").eq("id", auth_user_id).execute()
        
        if not profile_res.data:
            # Fallback if profile doesn't exist (e.g. just signed up and trigger failed?)
            profile = ensure_user_profile_from_invitation(
                str(auth_user_id),
                email,
                fallback_name=user_session.user.user_metadata.get('name') or user_session.user.user_metadata.get('full_name') if getattr(user_session.user, 'user_metadata', None) else 'Unknown',
                fallback_role=user_session.user.user_metadata.get('role', 'Candidate') if getattr(user_session.user, 'user_metadata', None) else 'Candidate',
                fallback_avatar_url=user_session.user.user_metadata.get('avatar_url') or user_session.user.user_metadata.get('picture') if getattr(user_session.user, 'user_metadata', None) else None,
            )
            return User(
                id=profile['id'],
                email=profile['email'],
                role=profile.get('role', RoleEnum.candidate),
                name=profile.get('name', 'Unknown'),
                organization_id=profile.get('organization_id'),
                avatar_url=profile.get('avatar_url'),
                cal_key=profile.get('cal_key'),
                cal_username=profile.get('cal_username'),
            )
            
        profile = profile_res.data[0]
        
        role_value = profile.get('role', RoleEnum.candidate)
        # Normalize role strings case-insensitively against all RoleEnum members
        if isinstance(role_value, str):
            role_lower = role_value.lower()
            _role_map = {r.value.lower(): r for r in RoleEnum}
            _role_map.update({r.name.lower(): r for r in RoleEnum})
            role_value = _role_map.get(role_lower, role_value)
        
        return User(
            id=profile['id'],
            email=profile['email'],
            name=profile.get('name'),
            role=role_value,
            organization_id=profile.get('organization_id'),
            avatar_url=profile.get('avatar_url'),
            cal_key=profile.get('cal_key'),
            cal_username=profile.get('cal_username'),
            # is_active=True # Default
        )

    except Exception as e:
        print(f"Auth Dependency Error: {e}")
        raise HTTPException(status_code=401, detail="Could not validate credentials")

class UserUpdate(BaseModel):
    name: Optional[str] = None
    avatar_url: Optional[str] = None
    cal_key: Optional[str] = None
    cal_username: Optional[str] = None
    role: Optional[str] = None

@router.put("/profile")
async def update_profile(
    update_data: UserUpdate,
    current_user: User = Depends(get_current_user)
):
    try:
        update_dict = {k: v for k, v in update_data.model_dump().items() if v is not None}
        if not update_dict:
            return current_user
            
        # Ensure 'id' and 'email' are present for upsert if the row might be missing
        update_dict['id'] = str(current_user.id)
        if 'email' not in update_dict:
            update_dict['email'] = current_user.email
            
        res = service_client.table("users").upsert(update_dict).execute()
        if not res.data:
            raise HTTPException(status_code=400, detail="Failed to update profile")
            
        return res.data[0]
    except Exception as e:
        print(f"Update profile error: {e}")
        raise HTTPException(status_code=400, detail=str(e))
