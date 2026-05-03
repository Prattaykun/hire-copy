from fastapi import APIRouter, HTTPException, Depends, UploadFile, File, Query, BackgroundTasks
from typing import List, Optional
from pydantic import BaseModel, EmailStr
from uuid import UUID, uuid4
from datetime import datetime, timedelta
import os
from urllib.parse import quote, urlparse
from urllib.request import urlopen
from models import Organization, Department, User, UserResponse, RoleEnum, OrganizationCreate
from database import get_supabase, get_service_client
from routers.auth import get_current_user
from dependencies.email import EmailSender

router = APIRouter(
    prefix="/api/organizations",
    tags=["organizations"],
)

# Invitation Schemas
class InviteCreate(BaseModel):
    email: EmailStr
    role: RoleEnum

class InviteValidateResponse(BaseModel):
    organization_name: str
    organization_id: UUID
    email: str
    role: str
    status: str

class InviteAcceptRequest(BaseModel):
    token: str


class FaviconLogoRequest(BaseModel):
    domain: str
    size: int = 128

# Organization Endpoints

@router.get("/search", response_model=List[Organization])
def search_organizations(q: str = Query(..., min_length=2)):
    supabase = get_supabase()
    # use ilike for case-insensitive search
    res = supabase.table("organizations").select("*").ilike("name", f"%{q}%").limit(10).execute()
    return res.data

@router.post("", response_model=Organization)
def create_organization(org_in: OrganizationCreate, current_user: User = Depends(get_current_user)):
    service_client = get_service_client()
    
    new_org = Organization(
        name=org_in.name,
        domain=org_in.domain,
        linkedin_url=org_in.linkedin_url,
        industry=org_in.industry,
        logo=org_in.logo,
        employees=org_in.employees,
        settings={}
    )
    
    # Insert into organizations
    org_data = new_org.model_dump(mode='json')
    res = service_client.table("organizations").insert(org_data).execute()
    
    if not res.data:
        raise HTTPException(status_code=400, detail="Failed to create organization")
        
    created_org = res.data[0]
    
    # Update current user's organization_id array
    org_ids = [str(uid) for uid in (current_user.organization_id or [])]
    org_ids.append(str(created_org["id"]))
    service_client.table("users").update({"organization_id": org_ids}).eq("id", str(current_user.id)).execute()
    
    return created_org

@router.post("/{org_id}/join")
def join_organization(org_id: UUID, current_user: User = Depends(get_current_user)):
    service_client = get_service_client()
    
    # Verify org exists
    org_res = service_client.table("organizations").select("id").eq("id", str(org_id)).execute()
    if not org_res.data:
        raise HTTPException(status_code=404, detail="Organization not found")
        
    # Update user's organization_id array
    org_ids = [str(uid) for uid in (current_user.organization_id or [])]
    if str(org_id) not in org_ids:
        org_ids.append(str(org_id))
    res = service_client.table("users").update({"organization_id": org_ids}).eq("id", str(current_user.id)).execute()
    
    if not res.data:
        raise HTTPException(status_code=400, detail="Failed to join organization")
        
    return {"message": "Successfully joined organization", "organization_id": str(org_id)}

@router.get("/my-orgs", response_model=List[Organization])
def get_my_organizations(current_user: User = Depends(get_current_user)):
    service_client = get_service_client()
    if not current_user.organization_id:
        return []
        
    org_ids = [str(uid) for uid in current_user.organization_id]
    if not org_ids:
        return []

    res = service_client.table("organizations").select("*").in_("id", org_ids).execute()
    return res.data

@router.get("/{org_id}", response_model=Organization)
def get_organization(org_id: UUID):
    service_client = get_service_client()
    res = service_client.table("organizations").select("*").eq("id", str(org_id)).execute()
    
    if not res.data:
        raise HTTPException(status_code=404, detail="Organization not found")
        
    return res.data[0]

@router.put("/{org_id}", response_model=Organization)
def update_organization(org_id: UUID, org_update: Organization):
    service_client = get_service_client()
    
    # Pydantic model dump, exclude unset and cast types to JSON primitives
    update_data = org_update.model_dump(exclude_unset=True, mode='json')
    update_data['updated_at'] = datetime.now().isoformat()
    
    res = service_client.table("organizations").update(update_data).eq("id", str(org_id)).execute()
    
    if not res.data:
        raise HTTPException(status_code=404, detail="Organization not found")
        
    return res.data[0]

@router.post("/{org_id}/logo")
async def upload_logo(org_id: UUID, file: UploadFile = File(...)):
    service_client = get_service_client()
    
    # Define local path (relative to web/backend)
    # Target: web/frontend/public/uploads/{org_id}/
    frontend_public_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "frontend", "public")
    upload_dir = os.path.join(frontend_public_dir, "uploads", str(org_id))
    
    os.makedirs(upload_dir, exist_ok=True)
    
    file_path = os.path.join(upload_dir, file.filename)
    
    # Save file locally
    with open(file_path, "wb") as buffer:
        content = await file.read()
        buffer.write(content)
    
    # URL is relative to frontend public folder
    public_url = f"/uploads/{org_id}/{file.filename}"

    # Update org
    update_res = service_client.table("organizations").update({"logo": public_url}).eq("id", str(org_id)).execute()
    if not update_res.data:
        raise HTTPException(status_code=400, detail="Failed to persist uploaded logo")
    
    return {"url": public_url}


@router.post("/{org_id}/logo/from-domain")
def upload_logo_from_domain(org_id: UUID, body: FaviconLogoRequest):
    service_client = get_service_client()

    raw_domain = (body.domain or "").strip()
    if not raw_domain:
        raise HTTPException(status_code=400, detail="Domain is required")

    parsed = urlparse(raw_domain if raw_domain.startswith(("http://", "https://")) else f"https://{raw_domain}")
    normalized_domain = (parsed.netloc or parsed.path or "").split('/')[0].strip()
    if not normalized_domain:
        raise HTTPException(status_code=400, detail="Invalid domain")

    size = max(16, min(int(body.size or 128), 256))
    favicon_url = f"https://www.google.com/s2/favicons?domain={quote(normalized_domain)}&sz={size}"

    try:
        with urlopen(favicon_url, timeout=10) as response:
            content = response.read()
    except Exception:
        raise HTTPException(status_code=400, detail="Failed to fetch favicon from domain")

    if not content:
        raise HTTPException(status_code=400, detail="No favicon data returned")

    frontend_public_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "frontend", "public")
    upload_dir = os.path.join(frontend_public_dir, "uploads", str(org_id))
    os.makedirs(upload_dir, exist_ok=True)

    file_name = f"favicon-{size}.png"
    file_path = os.path.join(upload_dir, file_name)
    with open(file_path, "wb") as buffer:
        buffer.write(content)

    public_url = f"/uploads/{org_id}/{file_name}"
    update_res = service_client.table("organizations").update({"logo": public_url}).eq("id", str(org_id)).execute()
    if not update_res.data:
        raise HTTPException(status_code=400, detail="Failed to persist domain favicon logo")

    return {"url": public_url}

# Department Endpoints

@router.get("/{org_id}/departments", response_model=List[Department])
def get_departments(org_id: UUID):
    supabase = get_supabase()
    res = supabase.table("departments").select("*").eq("organization_id", str(org_id)).execute()
    return res.data

@router.post("/{org_id}/departments", response_model=Department)
def create_department(org_id: UUID, department: Department):
    supabase = get_supabase()
    department.organization_id = org_id
    
    dept_data = department.model_dump(mode='json')
    res = supabase.table("departments").insert(dept_data).execute()
    if not res.data:
         raise HTTPException(status_code=400, detail="Failed to create department")
    return res.data[0]

@router.put("/{org_id}/departments/{dept_id}", response_model=Department)
def update_department(org_id: UUID, dept_id: str, dept_update: Department):
    supabase = get_supabase()
    update_data = dept_update.model_dump(exclude_unset=True, mode='json')
    
    res = supabase.table("departments").update(update_data).eq("id", dept_id).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Department not found")
    return res.data[0]

@router.delete("/{org_id}/departments/{dept_id}")
def delete_department(org_id: UUID, dept_id: str):
    supabase = get_supabase()
    res = supabase.table("departments").delete().eq("id", dept_id).execute()
    if not res.data:
         raise HTTPException(status_code=404, detail="Department not found")
    return {"message": "Department deleted"}

# Team Endpoints

@router.get("/{org_id}/team", response_model=List[UserResponse])
def get_team(org_id: UUID):
    supabase = get_supabase()
    
    res = supabase.table("users").select("*").contains("organization_id", [str(org_id)]).execute()
    
    team_members = []
    for user_data in res.data:
        team_members.append(UserResponse(
            id=user_data.get('id'),
            email=user_data.get('email'),
            name=user_data.get('name') or "Unknown",
            role=user_data.get('role', 'Candidate'),
            avatar_url=user_data.get('avatar_url')
        ))
        
    return team_members


@router.post("/{org_id}/invite")
async def send_team_invite(
    org_id: UUID, 
    invite_in: InviteCreate,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user)
):
    service_client = get_service_client()

    if current_user.role != RoleEnum.super_admin:
        raise HTTPException(status_code=403, detail="Only Super Admin can send team invitations")

    current_org_ids = [str(uid) for uid in (current_user.organization_id or [])]
    if str(org_id) not in current_org_ids:
        raise HTTPException(status_code=403, detail="You can only invite members to organizations you belong to")
    
    # 1. Verify org exists and get name
    org_res = service_client.table("organizations").select("name").eq("id", str(org_id)).execute()
    if not org_res.data:
        raise HTTPException(status_code=404, detail="Organization not found")
    org_name = org_res.data[0]["name"]
    
    # 2. Check if the user is already mapped to the organization
    existing_user_res = service_client.table("users").select("id, role, organization_id").eq("email", invite_in.email).execute()
    
    if existing_user_res.data:
        existing_user = existing_user_res.data[0]
        if existing_user.get("organization_id") and str(org_id) in existing_user["organization_id"]:
            raise HTTPException(status_code=400, detail="User is already a member of this organization")
    
    # 3. Create the invitation record
    token = str(uuid4())
    expires_at = (datetime.now() + timedelta(days=7)).isoformat()
    
    invite_data = {
        "organization_id": str(org_id),
        "email": invite_in.email,
        "role": invite_in.role.value,
        "token": token,
        "status": "pending",
        "expires_at": expires_at
    }
    
    res = service_client.table("team_invitations").insert(invite_data).execute()
    if not res.data:
        raise HTTPException(status_code=500, detail="Failed to persist invitation")
        
    # 4. Dispatch the email async
    email_sender = EmailSender()
    background_tasks.add_task(
        email_sender.send_team_invitation, 
        to_email=invite_in.email, 
        org_name=org_name, 
        role=invite_in.role.value, 
        token=token
    )
    
    return {"message": "Invitation sent successfully!"}


@router.get("/invite/validate", response_model=InviteValidateResponse)
def validate_invitation(token: str):
    service_client = get_service_client()
    
    res = service_client.table("team_invitations").select("*, organizations(name)").eq("token", token).execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Invalid invitation token")
        
    invite = res.data[0]
    
    if invite['status'] != 'pending':
        raise HTTPException(status_code=400, detail=f"Invitation has already been {invite['status']}")
        
    # Check expiration
    expires_at = datetime.fromisoformat(invite['expires_at'].replace('Z', '+00:00'))
    if datetime.now(expires_at.tzinfo) > expires_at:
        service_client.table("team_invitations").update({"status": "expired"}).eq("id", invite["id"]).execute()
        raise HTTPException(status_code=400, detail="Invitation has expired")
        
    org_name = invite.get('organizations', {}).get('name', 'Unknown Organization')
        
    return InviteValidateResponse(
        organization_name=org_name,
        organization_id=invite['organization_id'],
        email=invite['email'],
        role=invite['role'],
        status=invite['status']
    )


@router.post("/invite/accept")
def accept_invitation(req: InviteAcceptRequest, current_user: User = Depends(get_current_user)):
    service_client = get_service_client()
    
    # 1. Fetch valid token
    res = service_client.table("team_invitations").select("*").eq("token", req.token).eq("status", "pending").execute()
    if not res.data:
        raise HTTPException(status_code=404, detail="Invalid or already consumed invitation token")
        
    invite = res.data[0]
    
    # Security: Ensure current logged in user matches the invite email
    if current_user.email != invite['email']:
        raise HTTPException(status_code=403, detail="This invitation email does not match your active logged in account.")
        
    # 2. Add Organization ID to User Profile
    org_id = invite["organization_id"]
    org_ids = [str(uid) for uid in (current_user.organization_id or [])]
    
    if org_id not in org_ids:
        org_ids.append(org_id)
        
    # Role resolution hierarchy
    role_priority = {
        "Candidate": 1,
        "Interviewer": 2,
        "Hiring Manager": 3,
        "HR Manager": 4,
        "HR Head": 5,
        "Super Admin": 6
    }
    
    new_role = invite['role']
    current_role = current_user.role or "Candidate"
    
    # Only upgrade role if the invited role is higher than their current global role,
    # OR if we need to resolve multiple pending invites for the exact same org and pick the best one.
    
    # Let's see if there are other pending invites for this org just in case to apply the highest
    other_invites = service_client.table("team_invitations").select("role").eq("organization_id", org_id).eq("email", current_user.email).eq("status", "pending").execute()
    
    best_role_value = role_priority.get(current_role, 0)
    best_role_str = current_role
    
    for pending_inv in other_invites.data:
        inv_r = pending_inv["role"]
        if role_priority.get(inv_r, 0) > best_role_value:
            best_role_value = role_priority.get(inv_r, 0)
            best_role_str = inv_r

    # Update user row
    update_data = {
        "organization_id": org_ids,
        "role": best_role_str
    }
    
    service_client.table("users").update(update_data).eq("id", str(current_user.id)).execute()
    
    # 3. Mark all pending invites for this specific org + email combo as accepted
    service_client.table("team_invitations").update({"status": "accepted"}).eq("organization_id", org_id).eq("email", current_user.email).eq("status", "pending").execute()

    return {"message": "Invitation successfully accepted", "new_role": best_role_str, "organization_id": org_id}
