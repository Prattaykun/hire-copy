import os
from supabase import create_client, Client
from dotenv import load_dotenv

load_dotenv()

url: str = os.environ.get("SUPABASE_URL")
key: str = os.environ.get("SUPABASE_KEY")

if not url or not key:
    raise ValueError("SUPABASE_URL and SUPABASE_KEY must be set in .env")

supabase: Client = create_client(url, key)

def get_supabase() -> Client:
    return supabase

def get_service_client() -> Client:
    service_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not service_key:
        print("Warning: SUPABASE_SERVICE_ROLE_KEY not set. Falling back to anon key.")
        return supabase
    return create_client(url, service_key)
