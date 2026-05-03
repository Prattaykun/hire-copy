from supabase import Client
from database import get_supabase
import os

class AuthService:
    def __init__(self):
        self.supabase: Client = get_supabase()

    def sign_up(self, email: str, password: str, name: str, role: str = None):
        # The trigger on auth.users will handle the public.users creation
        # We pass role in metadata so the DB trigger can extract it
        user_role = role if role else "candidate"
        res = self.supabase.auth.sign_up({
            "email": email,
            "password": password,
            "options": {
                "data": {
                    "name": name,
                    "role": user_role
                },
                "email_redirect_to": f"{os.getenv('FRONTEND_URL', 'http://localhost:3000').strip()}/auth/callback" 
            }
        })
        return res

    def login(self, email: str, password: str):
        res = self.supabase.auth.sign_in_with_password({
            "email": email,
            "password": password,
        })
        return res
    
    def get_oauth_url(self, provider: str, redirect_url: str, role: str = None):
        # Manually construct the URL to avoid issue with backend generating PKCE verifier 
        # that the frontend client doesn't have access to. 
        # We use explicit flow initiation (or implicit via params) but purely via URL construction.
        
        # Get the supabase project URL from the client (or env)
        supabase_url = self.supabase.auth._url if hasattr(self.supabase.auth, '_url') else None
        if not supabase_url:
             supabase_url = os.environ.get("SUPABASE_URL", "")
             if supabase_url and not supabase_url.endswith("/auth/v1"):
                 supabase_url = f"{supabase_url}/auth/v1"
        
        import urllib.parse
        import secrets
        
        # We encode the intended role in the redirect_url so the frontend callback
        # gets it back reliably, regardless of local storage.
        if role:
            separator = "&" if "?" in redirect_url else "?"
            redirect_url = f"{redirect_url}{separator}intended_role={urllib.parse.quote(role)}"
            
        params = {
            "provider": provider,
            "redirect_to": redirect_url,
            "response_type": "code", 
        }
        
        query_string = urllib.parse.urlencode(params)
        auth_url = f"{supabase_url}/authorize?{query_string}"
        
        return auth_url

    def get_user_session(self, access_token: str):
         # Verify the session/token if needed, or simply return user details
         # For simplicity, we trust the client passes a valid token after login
         # In a real app, you'd verify JWT here using Supabase secrets
         user = self.supabase.auth.get_user(access_token)
         return user

    def exchange_code_for_session(self, code: str):
        res = self.supabase.auth.exchange_code_for_session({"auth_code": code})
        return res

    def refresh_session(self, refresh_token: str):
        res = self.supabase.auth.refresh_session(refresh_token)
        return res

auth_service = AuthService()
# Force reload 10
