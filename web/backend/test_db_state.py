import requests
import json
import os
from database import get_supabase

# Setup
API_URL = "http://localhost:8000"
# We need a valid token to test /profile, but we can verify DB state directly first.

def test_db_state():
    print("--- Checking Database State ---")
    supabase = get_supabase()
    
    # 1. Check Organizations
    orgs = supabase.table("organizations").select("*").execute()
    print(f"Organizations found: {len(orgs.data)}")
    if orgs.data:
        print(f"Sample Org: {orgs.data[0]['id']} - {orgs.data[0]['name']}")
        org_id = orgs.data[0]['id']
        
        # 2. Check Departments
        depts = supabase.table("departments").select("*").eq("organization_id", org_id).execute()
        print(f"Departments for Org {org_id}: {len(depts.data)}")
        for d in depts.data:
            print(f" - {d['name']} (ID: {d['id']})")
            
        # 3. Check public.users
        users = supabase.table("users").select("*").execute()
        print(f"Public Users found: {len(users.data)}")
        for u in users.data:
            print(f" - User: {u['email']}, Org ID: {u.get('organization_id')}")
            
    else:
        print("CRITICAL: No organizations found!")

if __name__ == "__main__":
    try:
        test_db_state()
    except Exception as e:
        print(f"Test failed: {e}")
