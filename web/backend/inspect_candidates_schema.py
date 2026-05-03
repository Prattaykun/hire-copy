import asyncio
from database import get_supabase

async def inspect():
    supabase = get_supabase()
    try:
        # Get one candidate to see fields, or infer from error
        # Since table is likely empty or we can't select missing columns easily via client without them existing
        # we can try to assume it matches `models.py` or just check what fails.
        # But `inspect_db.py` from file list earlier might be useful.
        # Let's write a script to just print the error when selecting *
        
        print("Attempting to select * from candidates...")
        res = supabase.table("candidates").select("*").limit(1).execute()
        print(f"Columns found: {res.data[0].keys() if res.data else 'Table empty or no access'}")
        
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    asyncio.run(inspect())
