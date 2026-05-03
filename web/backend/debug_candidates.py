import asyncio
import os
from database import get_supabase
from uuid import UUID

async def debug():
    supabase = get_supabase()
    job_id = "a7a895b6-4a71-4cc0-9ab9-24a2d438c4ac"
    
    print(f"Querying candidates for job_id: {job_id}")
    
    try:
        # Check if job exists first
        job_res = supabase.table("jobs").select("*").eq("id", job_id).execute()
        print(f"Job found: {len(job_res.data) > 0}")
        if job_res.data:
            print(f"Job details: {job_res.data[0].get('title')}")
        else:
            print("Job NOT found. Verify job_id.")

        # Check candidates
        res = supabase.table("candidates").select("*").eq("job_id", job_id).execute()
        print(f"Candidates found: {len(res.data)}")
        print(f"Data: {res.data}")
        
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    asyncio.run(debug())
