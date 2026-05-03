from database import get_supabase
import sys

def fix_users():
    supabase = get_supabase()
    
    # 1. Get default org
    print("Fetching default organization...")
    orgs = supabase.table("organizations").select("id").limit(1).execute()
    if not orgs.data:
        print("Error: No organizations found!")
        return
    
    org_id = orgs.data[0]['id']
    print(f"Default Org ID: {org_id}")
    
    # 2. Find users without org
    print("Finding users with missing organization_id...")
    users = supabase.table("users").select("id, email").is_("organization_id", "null").execute()
    
    if not users.data:
        print("No users found with missing organization_id.")
        return
        
    print(f"Found {len(users.data)} users to fix.")
    
    # 3. Update them
    count = 0
    for u in users.data:
        print(f"Fixing user: {u['email']} ({u['id']})")
        try:
            res = supabase.table("users").update({"organization_id": org_id}).eq("id", u['id']).execute()
            if res.data:
                print(" - Success")
                count += 1
            else:
                print(" - Failed (No data returned)")
        except Exception as e:
            print(f" - Error: {e}")
            
    print(f"Fixed {count} users.")

if __name__ == "__main__":
    fix_users()
