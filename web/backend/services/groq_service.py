import os
import httpx
from typing import List
from langchain_openai import OpenAIEmbeddings

class GroqService:
    def __init__(self):
        self.api_key = os.getenv("GROQ_API_KEY")
        if not self.api_key:
            print("Warning: GROQ_API_KEY is not set.")
        self.base_url = "https://api.groq.com/openai/v1"
        self.openai_key = os.getenv("OPENAI_KEY")
        if not self.openai_key:
            print("Warning: OPENAI_KEY is not set. Embedding generation may fail.")

    async def get_embedding(self, text: str) -> List[float]:
        """
        Generate embedding for the given text using OpenAI embeddings.
        """
        if not self.openai_key:
            print("OPENAI_KEY not configured. Returning empty embedding.")
            return []
            
        try:
            import asyncio
            embeddings = OpenAIEmbeddings(openai_api_key=self.openai_key)
            loop = asyncio.get_running_loop()
            embedding = await loop.run_in_executor(None, embeddings.embed_query, text)
            return embedding
        except Exception as e:
            print(f"Error generating embedding: {e}")
            return []

    async def generate_job_description(self, title: str, seniority: str, skills: List[str]) -> str:
        """
        Generate a comprehensive job description using Groq LLM.
        """
        url = f"{self.base_url}/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json"
        }
        
        prompt = f"""
        Generate a professional and comprehensive Job Description for a {seniority} {title}.
        
        Required Skills: {', '.join(skills)}
        
        The JD should include:
        1. Job Summary
        2. Key Responsibilities
        3. Requirements (Include mandatory skills and qualifications)
        4. Preferred Qualifications
        5. Why Join Us (Generic placeholder)
        
        Format the output in beautiful, structured Markdown. Use headers, bullet points, and bold text for emphasis.
        Make it visually appealing. Do not include any preamble or postscript, just the JD content.
        """
        
        payload = {
            "model": "llama-3.3-70b-versatile",
            "messages": [
                {"role": "system", "content": "You are an expert HR Assistant specialized in writing high-quality job descriptions."},
                {"role": "user", "content": prompt}
            ],
            "temperature": 0.7
        }
        
        async with httpx.AsyncClient() as client:
            try:
                response = await client.post(url, json=payload, headers=headers, timeout=30.0)
                response.raise_for_status()
                data = response.json()
                return data["choices"][0]["message"]["content"]
            except Exception as e:
                print(f"Error generating JD: {e}")
                return "Failed to generate job description. Please try again or write manually."

    async def generate_screening_questions(self, job_title: str, job_description: str, count: int = 7) -> list:
        """
        Generate screening questions for a job based on the JD.
        Returns a list of question dicts: {id, question, type, required}
        """
        url = f"{self.base_url}/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json"
        }

        prompt = f"""Generate {count} screening questions for a "{job_title}" role based on this job description:

{job_description[:2000]}

Return a JSON array of objects. Each object must have:
- "id": a short unique slug (e.g. "q1", "q2")
- "question": the question text
- "type": one of "text", "multiple_choice", "scale", "yes_no"
- "required": true or false
- "options": ONLY include this field when type is "multiple_choice". It must be an array of 3-4 short answer choice strings. Do NOT include "options" for any other type.

Example for a multiple_choice question:
{{"id": "q2", "question": "How many years of experience do you have with Python?", "type": "multiple_choice", "required": true, "options": ["Less than 1 year", "1–3 years", "3–5 years", "More than 5 years"]}}

Mix technical, behavioral, and culture-fit questions. Return ONLY valid JSON array, no explanation or markdown."""

        payload = {
            "model": "llama-3.3-70b-versatile",
            "messages": [
                {"role": "system", "content": "You are an expert HR assistant. Return only valid JSON arrays."},
                {"role": "user", "content": prompt}
            ],
            "temperature": 0.5
        }

        async with httpx.AsyncClient() as client:
            try:
                response = await client.post(url, json=payload, headers=headers, timeout=30.0)
                response.raise_for_status()
                data = response.json()
                content = data["choices"][0]["message"]["content"].strip()
                # Strip markdown code fences if present
                if content.startswith("```"):
                    content = content.split("```")[1]
                    if content.startswith("json"):
                        content = content[4:]
                import json
                questions = json.loads(content)
                return questions if isinstance(questions, list) else []
            except Exception as e:
                print(f"Error generating screening questions: {e}")
                return []

    async def score_assessment_responses(
        self,
        job_title: str,
        job_description: str,
        questions_and_answers: list,
    ) -> dict:
        """
        Evaluate candidate assessment responses and return a score (0-100) plus rationale.
        questions_and_answers: [{question, type, answer}, ...]
        """
        url = f"{self.base_url}/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json"
        }

        qa_text = ""
        for i, qa in enumerate(questions_and_answers, 1):
            qa_text += (
                f"Q{i}: {qa.get('question', '')}\n"
                f"Type: {qa.get('type', 'text')}\n"
                f"Answer: {qa.get('answer', '(no answer provided)')}\n\n"
            )

        prompt = f"""You are an expert talent assessor. Evaluate the following candidate's assessment responses for the role of {job_title}.

Job Description (excerpt):
{job_description[:1200]}

Candidate Assessment Responses:
{qa_text}
Evaluate each response for relevance, quality, clarity of communication, and fit for the {job_title} role.

Respond ONLY with a valid JSON object in this exact format:
{{
  "score": <integer from 0 to 100>,
  "rationale": "<2-3 sentence explanation covering key strengths and weaknesses>"
}}

Scoring guide: 0-40 = Poor fit, 41-60 = Average, 61-80 = Good fit, 81-100 = Excellent fit."""

        payload = {
            "model": "llama-3.3-70b-versatile",
            "messages": [
                {"role": "system", "content": "You are an expert HR talent assessor. Respond only with valid JSON."},
                {"role": "user", "content": prompt}
            ],
            "temperature": 0.3,
            "response_format": {"type": "json_object"}
        }

        async with httpx.AsyncClient() as client:
            try:
                response = await client.post(url, json=payload, headers=headers, timeout=30.0)
                response.raise_for_status()
                content = response.json()["choices"][0]["message"]["content"].strip()
                import json
                result = json.loads(content)
                score = max(0, min(100, int(result.get("score", 0))))
                return {"score": score, "rationale": result.get("rationale", "")}
            except Exception as e:
                print(f"Error scoring assessment: {e}")
                return {"score": 0, "rationale": "Automated scoring encountered an error."}

    async def generate_offer_letter_markdown(
        self,
        candidate_name: str,
        job_title: str,
        organization_name: str,
        job_description: str,
        organization_logo: str | None = None,
        organization_industry: str | None = None,
        salary_min: int | None = None,
        salary_max: int | None = None,
        salary_currency: str | None = "USD",
        pay_period: str | None = "Annual",
        location: str | None = None,
        work_arrangement: str | None = None,
    ) -> str:
        """Generate a markdown offer letter draft."""
        org_industry_text = organization_industry or "Industry"
        if not self.api_key:
            return (
                f"## Offer Letter\n\n"
                f"Dear {candidate_name},\n\n"
                f"We are pleased to extend an offer for the role of **{job_title}** at **{organization_name}**.\n\n"
                f"## Compensation\n"
                f"- Salary: {salary_min or 'TBD'}{' - ' + str(salary_max) if salary_max else ''} {salary_currency or 'USD'} ({pay_period or 'Annual'})\n\n"
                f"## Role Summary\n{job_description[:1200]}\n\n"
                f"## Work Details\n"
                f"- Location: {location or 'TBD'}\n"
                f"- Work Arrangement: {work_arrangement or 'TBD'}\n\n"
                f"Please review this offer and let us know if you have any questions.\n"
            )

        url = f"{self.base_url}/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json"
        }

        prompt = f"""Create a professional offer letter in markdown format only.

Candidate Name: {candidate_name}
Role: {job_title}
Company: {organization_name}
Company Industry: {org_industry_text}
Company Logo URL: {organization_logo or 'N/A'}
Salary Min: {salary_min}
Salary Max: {salary_max}
Currency: {salary_currency}
Pay Period: {pay_period}
Location: {location}
Work Arrangement: {work_arrangement}

Role Description:
{job_description[:2500]}

Requirements:
- The document must be polished and ready to send as a professional offer letter.
- Use formal business tone and complete clauses.
- Include sections: Date, Subject, Greeting, Role Summary, Compensation & Benefits, Work Arrangement, Terms & Conditions, Acceptance, Signature Block.
- Use markdown headings, bullet points, and clear spacing.
- Avoid placeholders unless absolutely required.
- Return markdown only, no explanations.
"""

        payload = {
            "model": "llama-3.3-70b-versatile",
            "messages": [
                {"role": "system", "content": "You write high-quality HR documents in markdown."},
                {"role": "user", "content": prompt}
            ],
            "temperature": 0.4
        }

        async with httpx.AsyncClient() as client:
            try:
                response = await client.post(url, json=payload, headers=headers, timeout=30.0)
                response.raise_for_status()
                return response.json()["choices"][0]["message"]["content"].strip()
            except Exception as e:
                print(f"Error generating offer letter markdown: {e}")
                return (
                    f"## Offer Letter\n\n"
                    f"Dear {candidate_name},\n\n"
                    f"We are pleased to extend an offer for the role of **{job_title}** at **{organization_name}**.\n\n"
                    f"## Compensation\n"
                    f"- Salary: {salary_min or 'TBD'}{' - ' + str(salary_max) if salary_max else ''} {salary_currency or 'USD'} ({pay_period or 'Annual'})\n\n"
                    f"## Role Summary\n{job_description[:1200]}\n"
                )

groq_service = GroqService()
