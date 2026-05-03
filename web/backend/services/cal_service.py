import os
import requests
from typing import List, Dict, Any

CAL_API_URL = "https://api.cal.com/v1"

class CalService:
    def __init__(self):
        # We can keep a fallback but prefer per-user keys
        pass

    def get_event_types(self, api_key: str = None, username: str = None) -> Dict[str, Any]:
        """
        Fetches event types for the user associated with the provided api_key or fallback.
        RETURNS: { "username": str, "event_types": List[Dict] }
        """
        key_to_use = api_key or os.environ.get("CAL_KEY")
        if not key_to_use:
            print("CalService: No CAL_KEY provided or in env")
            # Return empty structure
            return {"username": None, "event_types": []}

        # Read username from params or fallback env, filter out "undefined" or empty strings
        user_to_use = None
        if username and username != "undefined" and username.strip():
            user_to_use = username.strip()
        else:
            env_username = os.environ.get("CAL_USERNAME")
            if env_username and env_username != "undefined" and env_username.strip():
                user_to_use = env_username.strip()

        try:
            params = {"apiKey": key_to_use}
            response = requests.get(f"{CAL_API_URL}/event-types", params=params)
            
            if response.status_code != 200:
                print(f"CalService Error: {response.status_code} - {response.text}")
                return {"username": user_to_use, "event_types": []}
            
            data = response.json()
            # Cal.com API v1 returns { "event_types": [...] } or sometimes just list check docs
            # Looking at standard docs: GET /v1/event-types -> { "event_types": [...] }
            
            event_types = data.get("event_types", [])
            
            # Format simply for frontend
            results = []
            for et in event_types:
                results.append({
                    "id": et.get("id"),
                    "title": et.get("title"),
                    "length": et.get("length"),
                    "slug": et.get("slug"),
                    "description": et.get("description")
                })
            
            return {"username": user_to_use, "event_types": results}

        except Exception as e:
            print(f"CalService Exception: {e}")
            return {"username": user_to_use, "event_types": []}

cal_service = CalService()
