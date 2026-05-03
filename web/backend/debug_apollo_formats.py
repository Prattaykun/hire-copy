import os
import requests
from dotenv import load_dotenv

load_dotenv()

def debug_apollo_formats():
    api_key = os.getenv("APOLLO_API_KEY")
    url = "https://api.apollo.io/v1/people/match"
    linkedin_url = "https://www.linkedin.com/in/williamhgates" # Known public figure
    
    headers = {"Content-Type": "application/json", "Cache-Control": "no-cache"}
    params = {"api_key": api_key}
    
    # 1. Standard (what we have now, but without reveal_emails)
    print("\n--- Test 1: Standard --")
    payload1 = {
        "linkedin_url": linkedin_url
    }
    try:
        r1 = requests.post(url, headers=headers, params=params, json=payload1)
        print(f"Status: {r1.status_code}")
        print(f"Response: {r1.text[:200]}")
    except Exception as e: print(e)

    # 2. With reveal_personal_emails=True (current fail?)
    print("\n--- Test 2: Standard + Reveal Emails --")
    payload2 = {
        "linkedin_url": linkedin_url,
        "reveal_personal_emails": True
    }
    try:
        r2 = requests.post(url, headers=headers, params=params, json=payload2)
        print(f"Status: {r2.status_code}")
        print(f"Response: {r2.text[:200]}")
    except Exception as e: print(e)

if __name__ == "__main__":
    debug_apollo_formats()
