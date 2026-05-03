import os
import requests
import json
from dotenv import load_dotenv

load_dotenv()

def test_apollo():
    api_key = os.getenv("APOLLO_API_KEY")
    if not api_key:
        print("❌ No APOLLO_API_KEY found in environment variables.")
        return

    print(f"🔑 Testing Apollo API Key: {api_key[:5]}...{api_key[-4:] if len(api_key)>8 else ''}")
    
    # Test 1: Check Health / Auth (using a simple search which is usually open)
    # or just try the exact endpoint we use: people/match
    
    url = "https://api.apollo.io/v1/people/match"
    headers = {
        "Content-Type": "application/json",
        "Cache-Control": "no-cache",
        "X-Api-Key": api_key
    }
    
    # Try to find a known public figure or just a dummy valid query
    # Satya Nadella at Microsoft is a common test case
    data = {
        "first_name": "Satya",
        "last_name": "Nadella",
        "organization_name": "Microsoft"
    }
    
    print(f"\n📡 Sending request to {url}...")
    print(f"Payload: {json.dumps(data, indent=2)}")
    
    try:
        response = requests.post(url, headers=headers, json=data)
        
        print(f"\nPossible Status Code: {response.status_code}")
        
        if response.status_code == 200:
            res_json = response.json()
            email = res_json.get('person', {}).get('email')
            print("✅ Success! API Key is valid.")
            print(f"Found Person: {res_json.get('person', {}).get('name')}")
            print(f"Email: {email}")
            print(f"Full Response keys: {res_json.keys()}")
        elif response.status_code == 403:
            print("❌ 403 Forbidden. This usually means:")
            print("   1. The API Key is invalid.")
            print("   2. The API Key does not have access to 'people/match'.")
            print("   3. You are on a Free tier that doesn't allow API access (Apollo changed this recently).")
        elif response.status_code == 422:
            print(f"❌ 422 Unprocessable Entity. Payload might be wrong. Response: {response.text}")
        else:
            print(f"❌ Error {response.status_code}: {response.text}")
            
    except Exception as e:
        print(f"❌ Exception during request: {e}")

if __name__ == "__main__":
    test_apollo()
