import asyncio
import os
from langgraph_agent import app as graph_app
from dotenv import load_dotenv

load_dotenv()

async def debug_integration():
    print("--- Debugging Sourcing Integration ---")
    url = os.environ.get("SUPABASE_URL")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not key:
        print("CRITICAL: SUPABASE_SERVICE_ROLE_KEY not found!")
    else:
        print("Service Role Key found.")

    # Mock Initial State
    initial_state = {
        "job_id": "a7a895b6-4a71-4cc0-9ab9-24a2d438c4ac",
        "job_title": "Software Engineer",
        "job_description": "We are looking for a React developer...",
        "skills": ["React", "TypeScript"],
        "candidates": [],
        "screened_candidates": []
    }
    
    print(f"Invoking Graph with state: {initial_state.keys()}")
    
    try:
        result = await graph_app.ainvoke(initial_state)
        print("Graph invocation complete.", flush=True)
        candidates = result.get("screened_candidates", [])
        print(f"Graph returned {len(candidates)} candidates.", flush=True)
        
        from supabase import create_client
        url = os.environ.get("SUPABASE_URL")
        key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
        supabase = create_client(url, key)
        
        for c in candidates:
             candidate_data = {
                "job_id": initial_state["job_id"],
                "first_name": c.get("name", "Unknown").split(' ')[0],
                "last_name": ' '.join(c.get("name", "Unknown").split(' ')[1:]) or "Candidate",
                "email": c.get("email"),
                "linkedin_url": c.get("linkedin_url"),
                "source": "LinkedIn (Sourced)",
                "status": "Sourced",
                "ai_score": c.get("ai_score"),
                "ai_rationale": c.get("ai_rationale"),
             }
             print(f"Inserting: {candidate_data}", flush=True)
             try:
                res = supabase.table("candidates").insert(candidate_data).execute()
                print(f"Insert Success: {res.data}", flush=True)
             except BaseException as db_err:
                 print(f"Insert Failed: {type(db_err)} {db_err}", flush=True)
                 import traceback
                 traceback.print_exc()

    except Exception as e:
        print(f"Graph Invocation Error: {e}")

if __name__ == "__main__":
    asyncio.run(debug_integration())
