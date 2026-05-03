import google.generativeai as genai
import os
from dotenv import load_dotenv

load_dotenv('web/backend/.env')

api_key = os.getenv("GEMINI_API_KEY")
if not api_key:
    # Try reading directly if .env loading differs
    with open('web/backend/.env') as f:
        for line in f:
            if line.startswith('GEMINI_API_KEY='):
                api_key = line.strip().split('=')[1]
                break

if not api_key:
    print("No API Key found")
    exit(1)

genai.configure(api_key=api_key)

print("Available Embedding Models:")
try:
    for m in genai.list_models():
        if 'embedContent' in m.supported_generation_methods:
            print(m.name)
except Exception as e:
    print(f"Error listing models: {e}")
