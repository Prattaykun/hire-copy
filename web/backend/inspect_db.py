from database import get_supabase
import sys

def inspect():
    supabase = get_supabase()
    
    print("--- Inspecting Public Users ---")
    users = supabase.table("users").select("*").execute()
    
    if not users.data:
        print("No users found in public.users table.")
    else:
        for u in users.data:
            print(f"User: {u.get('email')}")
            print(f"  ID: {u.get('id')}")
            print(f"  Org ID: {u.get('organization_id')}")
            print(f"  Role: {u.get('role')}")
            print("-" * 20)

if __name__ == "__main__":
    inspect()
