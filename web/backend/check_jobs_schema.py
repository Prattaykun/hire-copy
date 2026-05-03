from database import get_supabase

def check_schema():
    supabase = get_supabase()
    print("Checking if 'skills' column exists in 'jobs' table...")
    try:
        # Try to select the specific new column
        res = supabase.table("jobs").select("skills").limit(1).execute()
        print("Success! 'skills' column exists.")
    except Exception as e:
        print(f"Error checking schema: {e}")
        print("Most likely cause: The SQL migration to add columns was NOT run.")

if __name__ == "__main__":
    check_schema()
