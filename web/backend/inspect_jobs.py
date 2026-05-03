from database import get_supabase
import sys

def inspect_jobs():
    supabase = get_supabase()
    
    # Try to insert a dummy job without embedding to see the error
    # or just list one if exists
    print("--- Listing Jobs ---")
    try:
        jobs = supabase.table("jobs").select("*").limit(1).execute()
        if jobs.data:
            print("Job found:", jobs.data[0].keys())
            # Check if embedding is present
            print("Embedding present:", 'embedding' in jobs.data[0])
        else:
            print("No jobs found.")
    except Exception as e:
        print(f"Error listing jobs: {e}")

if __name__ == "__main__":
    inspect_jobs()
