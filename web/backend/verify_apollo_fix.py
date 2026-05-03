import os
from dotenv import load_dotenv
from services.apollo_service import ApolloService

load_dotenv()

def verify():
    print("--- Verifying Apollo Service Fix ---")
    service = ApolloService()
    
    # Use a dummy but structurally valid LinkedIn URL or a real one if available
    # Apollo might return 422 if it can't find a match or if URL is invalid, 
    # but 200 if request is formed correctly (even if no match found, usually returns null match)
    # Actually, people/match returns 200 with "person": null if no match.
    # 422 is for validation errors.
    
    url = "https://www.linkedin.com/in/williamhgates"
    
    print(f"Enriching: {url}")
    try:
        data = service.enrich_person(url)
        print(f"Result: {data}")
    except Exception as e:
        print(f"Service Call Failed: {e}")

if __name__ == "__main__":
    verify()
