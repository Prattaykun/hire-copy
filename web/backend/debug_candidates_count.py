import asyncio
import os
from database import get_supabase

async def debug():
    supabase = get_supabase()
    try:
        # Check total candidates count
        res = supabase.table("candidates").select("*", count="exact").execute()
        print(f"Total candidates in DB: {len(res.data)}")
        
        # Check if RLS is the issue by trying to insert a dummy candidate
        # This will fail if RLS blocks insert for anon
        # But we won't do insert to avoid polluting DB.
        
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    asyncio.run(debug())
