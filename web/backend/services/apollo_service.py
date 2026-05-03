import os
import requests
from typing import Optional, Dict, Any

class ApolloService:
    def __init__(self):
        self.api_key = os.getenv("APOLLO_API_KEY")
        self.base_url = "https://api.apollo.io/v1"

    def enrich_person(self, linkedin_url: str) -> Dict[str, Any]:
        """
        Enrich a person profile using their LinkedIn URL.
        Returns a dict with email, organization, etc. if found.
        """
        if not self.api_key:
            print("Warning: APOLLO_API_KEY is not set.")
            return {}

        if not linkedin_url:
            return {}

        url = f"{self.base_url}/people/match"
        headers = {
            "Content-Type": "application/json",
            "Cache-Control": "no-cache",
            "X-Api-Key": self.api_key
        }
        data = {
            "linkedin_url": linkedin_url
        }

        try:
            response = requests.post(url, headers=headers, json=data)
            response.raise_for_status()
            res_data = response.json()
            
            person = res_data.get("person") or {}
            
            return {
                "email": person.get("email"),
                "organization_name": person.get("organization", {}).get("name"),
                "headline": person.get("headline"),
                "city": person.get("city"),
                "country": person.get("country"),
            }

        except Exception as e:
            print(f"Apollo Enrichment Error: {e}")
            return {}
