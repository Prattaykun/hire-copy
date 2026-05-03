import sys
import os
from supabase import create_client, Client

sys.path.append(os.path.join(os.getcwd(), 'web', 'backend'))

url = os.environ.get("SUPABASE_URL", "https://xyz.supabase.co")
key = os.environ.get("SUPABASE_KEY", "some-key")

try:
    supabase: Client = create_client(url, key)
    res = supabase.auth.sign_in_with_oauth({
        "provider": "google",
        "options": {
            "redirect_to": "http://localhost:3000/auth/callback",
            "flow_type": "implicit" 
        }
    })
    print("Result (Implicit?):", res)
    if hasattr(res, 'url'):
        print("URL:", res.url)

    res2 = supabase.auth.sign_in_with_oauth({
        "provider": "google",
        "options": {
             "redirect_to": "http://localhost:3000/auth/callback",
             "query_params": {
                 "response_type": "token"
             }
        }
    })
    print("Result (QueryParam?):", res2)
    if hasattr(res2, 'url'):
        print("URL2:", res2.url)
except Exception as e:
    print("Error:", e)
