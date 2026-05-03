import os
import requests
from dotenv import load_dotenv

load_dotenv()

def debug_apollo():
    api_key = os.getenv("APOLLO_API_KEY")
    if not api_key:
        print("APOLLO_API_KEY missing")
        return

    url = "https://api.apollo.io/v1/people/match"
    
    # Test with a known valid-ish LinkedIn URL format
    # Using a dummy one or a real one if possible, but let's try a generic structure
    linkedin_url = "https://www.linkedin.com/in/williamhgates" 
    
    headers = {
        "Content-Type": "application/json",
        "Cache-Control": "no-cache"
    }
    
    payload = {
        "api_key": api_key,
        "linkedin_url": linkedin_url,
        "reveal_personal_emails": True
    }
    
    print(f"Sending request to {url}")
    print(f"Payload (masked key): {{... 'linkedin_url': '{linkedin_url}' ...}}")
    
    try:
        response = requests.post(url, headers=headers, json=payload)
        print(f"Status Code: {response.status_code}")
        print(f"Response: {response.text}")
        response.raise_for_status()
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    debug_apollo()
