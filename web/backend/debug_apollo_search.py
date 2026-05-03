import os
import requests
import json
from dotenv import load_dotenv

load_dotenv()

def test_apollo_search():
    api_key = os.getenv("APOLLO_API_KEY")
    url = "https://api.apollo.io/v1/people/search"
    headers = {
        "Content-Type": "application/json",
        "Cache-Control": "no-cache",
        "X-Api-Key": api_key
    }
    
    data = {
        "q_organization_domains": "google.com",
        "page": 1,
        "per_page": 1
    }
    
    print(f"\n📡 Testing /people/search endpoint...")
    try:
        response = requests.post(url, headers=headers, json=data)
        print(f"Status Code: {response.status_code}")
        if response.status_code == 200:
             print("✅ Success! Search endpoint works.")
        else:
             print(f"❌ Failed: {response.text}")
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    test_apollo_search()
