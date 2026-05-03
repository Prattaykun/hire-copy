import os
import json
from typing import List
from google import genai
from dotenv import load_dotenv

load_dotenv()

class GeminiService:
    def __init__(self):
        self.api_key = os.getenv("GEMINI_API_KEY")
        if not self.api_key:
            print("Warning: GEMINI_API_KEY not found in environment variables.")
            self.client = None
        else:
            self.client = genai.Client(api_key=self.api_key)

    async def get_embedding(self, text: str) -> List[float]:
        if not self.client:
            print("Error: Gemini client not initialized.")
            return []

        try:
            # The client methods are synchronous in this SDK version as per snippet?
            # Or usually they are standard. Let's try as per snippet.
            # "result = client.models.embed_content(...)"
            
            result = self.client.models.embed_content(
                model="gemini-embedding-001",
                contents=text
            )
            
            # The result structure might be different based on the snippet: "print(result.embeddings)"
            # It seems result.embeddings is a list of embeddings if multiple inputs, or maybe just one.
            # If we send a single string, we likely get a single embedding object/list?
            # Let's inspect/log it.
            
            if hasattr(result, 'embeddings'):
                # Assuming it returns a list of Embedding objects or lists
                # If we sent one content, we want the first embedding.
                # Let's try to get the first one.
                embedding = result.embeddings[0].values
                pass
            
            # Based on docs for google-genai, result.embeddings is a list of Embedding objects.
            # Each embedding object has 'values'.
            
            embedding_values = result.embeddings[0].values

            with open("gemini_debug.log", "a") as f:
                f.write(f"Generated embedding for: {text[:50]}...\n")
            return embedding_values

        except Exception as e:
            with open("gemini_debug.log", "a") as f:
                f.write(f"Error generating embedding with Gemini (new client): {e}\n")
            print(f"Error generating embedding with Gemini: {e}")
            return []

gemini_service = GeminiService()
