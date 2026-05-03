from database import get_supabase

def check_policies():
    supabase = get_supabase()
    print("Checking RLS policies on 'jobs' table...")
    try:
        # Query pg_policies system table
        # We can't query system tables via supabase-py client usually (RLS blocks/not exposed)
        # But we can try rpc if available.
        # Alternatively, we can try to insert a dummy job and catch the specific error.
        # Check if we can select from 'jobs'
        res = supabase.table("jobs").select("id").limit(1).execute()
        print("Select worked (Read access enabled).")
        
    except Exception as e:
        print(f"Select Failed: {e}")

    # To really check policies, we need to try an insert.
    # We already know insert fails.
    # I want to dump the current policies if possible.
    # Without SQL access, I can't see the policies directly.
    # But I can ask the user to run a query to show them.
    
if __name__ == "__main__":
    check_policies()
