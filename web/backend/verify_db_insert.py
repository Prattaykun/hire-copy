import os
from dotenv import load_dotenv
from supabase import create_client
import uuid

load_dotenv()

def verify_insert():
    print("--- Verifying DB Insert (Sync) ---")
    url = os.environ.get("SUPABASE_URL")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    
    if not key:
        print("No SERVICE_ROLE_KEY")
        return

    supabase = create_client(url, key)
    
    candidate_data = {
        "id": str(uuid.uuid4()),
        "job_id": "a7a895b6-4a71-4cc0-9ab9-24a2d438c4ac", # Existing job ID from prev logs
        "first_name": "Test",
        "last_name": "Candidate",
        "email": f"test_{uuid.uuid4()}@example.com",
        "source": "Manual Test",
        "status": "Sourced",
        "ai_score": 50.0,
        "ai_rationale": "Test insert",
        "resume_url": "" # Try avoiding NULL
        # "embedding": None # Let DB handle null or default
    }
    
    print(f"Inserting: {candidate_data['first_name']}...")
    try:
        res = supabase.table("candidates").insert(candidate_data).execute()
        print(f"Insert Success: {res.data}")
    except Exception as e:
        print(f"Insert Failed: {e}")

if __name__ == "__main__":
    verify_insert()
