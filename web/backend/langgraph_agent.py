import os
import asyncio
from typing import TypedDict, List, Dict, Any
from langchain_core.messages import HumanMessage, SystemMessage
from langchain_groq import ChatGroq
from langchain_community.tools import DuckDuckGoSearchRun
from langgraph.graph import StateGraph, END

# --- State ---
class AgentState(TypedDict):
    job_id: str
    job_title: str
    job_description: str
    location: str # Added location
    skills: List[str]
    candidates: List[Dict[str, Any]] # List of sourced candidates
    fetched_profiles: Dict[str, str] # URL -> Full Text Profile
    screened_candidates: List[Dict[str, Any]] # List of scored candidates
    exclude_urls: List[str] # Profile URLs that should be skipped in this run
    search_round: int # Iteration index for sourcing retries
    target_accepted_candidates: int # Desired accepted candidates for this invocation
    max_results_per_query: int # Per-query DDG search limit

# --- Tools ---
from langchain_community.utilities import DuckDuckGoSearchAPIWrapper

# --- Tools ---
# Use Wrapper directly to get list of dicts {snippet, title, link}
search = DuckDuckGoSearchAPIWrapper()

# Validated LangGraph syntax
from langgraph.graph import StateGraph, END

# Define Nodes
async def source_node(state: AgentState):
    """Sourcing Logic"""
    print(f"\n[AGENTS] --- Node: Sourcing ---", flush=True)
    location = state.get("location", "")
    search_round = int(state.get("search_round", 1) or 1)
    max_results_per_query = int(state.get("max_results_per_query", 20) or 20)
    exclude_urls = set(state.get("exclude_urls", []) or [])
    print(f"[AGENTS] Sourcing for Job: {state['job_title']} in {location} (round {search_round})", flush=True)
    linkedin_queries = [
        f'site:linkedin.com/in/ "{state["job_title"]}"',
        f'site:linkedin.com/in/ "{state["job_title"]}" "Open to work"',
    ]
    github_queries = [
        f'site:github.com "{state["job_title"]}"',
        f'site:github.com "{state["job_title"]}" "devops"',
        f'site:github.com "{state["job_title"]}" "platform"',
    ]

    skills = state.get("skills", [])
    if skills:
        skill_str = " ".join([f'"{s}"' for s in skills[:3]])
        github_queries.append(f'site:github.com {skill_str} "developer"')

    round_modifiers = [
        "",
        '"engineer" OR "developer"',
        '"portfolio" OR "projects"',
        '"open source" OR "contributor"',
        '"software" "skills"',
    ]
    round_suffix = round_modifiers[min(search_round - 1, len(round_modifiers) - 1)]
    if round_suffix:
        linkedin_queries = [f"{q} {round_suffix}" for q in linkedin_queries]
        github_queries = [f"{q} {round_suffix}" for q in github_queries]

    if location and location.lower() != "remote":
        linkedin_queries.append(f'site:linkedin.com/in/ "{state["job_title"]}" "{location}"')

    for skill in skills[:3]:
        linkedin_queries.append(f'site:linkedin.com/in/ "{state["job_title"]}" "{skill}"')
        github_queries.append(f'site:github.com "{skill}" "{state["job_title"]}"')
        github_queries.append(f'site:github.com "{skill}" "terraform" OR "kubernetes" OR "aws"')
        if location and location.lower() != "remote":
            linkedin_queries.append(f'site:linkedin.com/in/ "{state["job_title"]}" "{skill}" "{location}"')

    queries = linkedin_queries + github_queries

    found_candidates = []
    seen_urls = set()
    
    print(f"[AGENTS] Running {len(queries)} search queries (max {max_results_per_query} each)...", flush=True)
    
    for q in queries:
        try:
            results = search.results(q, max_results=max_results_per_query)
            
            for r in results:
                link = r.get("link", "")
                # STRICT FILTERING: Only accept valid profile URLs
                import re
                
                if "linkedin.com/in/" not in link and "github.com/" not in link:
                    continue
                    
                # GitHub filter: block issues, pulls, blob, orgs, and deep paths
                if "github.com/" in link:
                    # Match only https://github.com/username (allowing optional trailing slash)
                    # Exclude reserved paths or deep links
                    if not re.match(r"^https?://(?:www\.)?github\.com/[^/]+/?$", link) or "/issues" in link or "/pull" in link or "/blob" in link:
                        continue
                        
                if link in seen_urls:
                    continue

                if link in exclude_urls:
                    continue
                
                seen_urls.add(link)
                found_candidates.append(r)
                
        except Exception as e:
            print(f"Search failed for query '{q}': {e}")
            
    print(f"[AGENTS] Sourced {len(found_candidates)} new valid profile links from web.", flush=True)
    return {"candidates": found_candidates}

import requests

async def fetch_profile_data(url: str) -> str:
    """Helper to fetch real profile data from GitHub or LinkedIn"""
    try:
        # GitHub Logic
        if "github.com/" in url:
            # Extract username from URL (e.g. github.com/username)
            parts = url.strip("/").split("/")
            username = parts[-1] 
            
            headers = {"Accept": "application/vnd.github.v3+json"}
            if os.getenv("GITHUB_TOKEN"):
                headers["Authorization"] = f"token {os.getenv('GITHUB_TOKEN')}"
                
            # Fetch User Bio
            user_resp = requests.get(f"https://api.github.com/users/{username}", headers=headers, timeout=5)
            # Fetch Repos (Top 5)
            repos_resp = requests.get(f"https://api.github.com/users/{username}/repos?sort=updated&per_page=5", headers=headers, timeout=5)
            
            profile_text = f"Platform: GitHub\nUsername: {username}\n"
            if user_resp.status_code == 200:
                u_data = user_resp.json()
                
                # If they have no name and no bio, they are likely an empty/invalid profile or org
                name = u_data.get('name') or u_data.get('login', username)
                profile_text += f"Name: {name}\nBio: {u_data.get('bio', 'N/A')}\nCompany: {u_data.get('company', 'N/A')}\n"
            else:
                return "Not Available\n(Invalid GitHub Profile or Organization Account)"
            
            if repos_resp.status_code == 200:
                profile_text += "Recent Repositories:\n"
                for r in repos_resp.json():
                    profile_text += f"- {r.get('name')}: {r.get('description', '')} (Language: {r.get('language')})\n"
                    
            return profile_text

        # LinkedIn Logic (Proxycurl)
        elif "linkedin.com/in/" in url:
            proxycurl_key = os.getenv("PROXYCURL_API_KEY")
            if not proxycurl_key:
                return "API_KEY_MISSING" # Signal to LLM to use snippet fallback
                
            api_endpoint = 'https://nubela.co/proxycurl/api/v2/linkedin'
            headers = {'Authorization': 'Bearer ' + proxycurl_key}
            resp = requests.get(api_endpoint, params={'url': url}, headers=headers, timeout=10)
            
            if resp.status_code == 200:
                data = resp.json()
                profile_text = f"Platform: LinkedIn\nName: {data.get('full_name')}\nHeadline: {data.get('headline')}\nSummary: {data.get('summary')}\n"
                
                profile_text += "Experiences:\n"
                for exp in data.get('experiences', [])[:3]:
                    profile_text += f"- {exp.get('title')} at {exp.get('company')} ({exp.get('starts_at')} to {exp.get('ends_at')})\n"
                
                profile_text += f"Skills: {', '.join(data.get('skills', []))}\n"
                return profile_text
            else:
                return f"Fetch Failed: HTTP {resp.status_code}"
                
        return "Unknown URL Pattern"
    except Exception as e:
        return f"Fetch Error: {str(e)}"

async def fetch_node(state: AgentState):
    """Data Fetching Logic using GitHub and Proxycurl"""
    print(f"\n[AGENTS] --- Node: Fetching Real Profiles ---", flush=True)
    candidates = state.get("candidates", [])
    fetched = {}
    
    # We will gather concurrently for speed
    async def fetch_and_map(url, snippet):
        profile_data = await fetch_profile_data(url)
        # If Proxycurl is missing, silently fall back to snippet
        if profile_data == "API_KEY_MISSING":
            profile_data = f"Fallback Snippet: {snippet}"
        return url, profile_data
        
    tasks = [fetch_and_map(c.get("link", ""), c.get("snippet", "")) for c in candidates]
    results = await asyncio.gather(*tasks)
    
    for url, data in results:
        fetched[url] = data
        
    print(f"[AGENTS] Fetched data for {len(fetched)} profiles.", flush=True)
    return {"fetched_profiles": fetched}


from pydantic import BaseModel, Field

class CandidateDecision(BaseModel):
    is_match: bool = Field(description="True ONLY if the candidate is a strong fit for the job according to the provided requirements")
    score: int = Field(description="Fit score from 0 to 100")
    rationale: str = Field(description="Detailed explanation of the decision based on the specific work history and skills provided")
    name: str = Field(description="The extracted actual name of the candidate")

async def screen_node(state: AgentState):
    """Screening Logic"""
    print(f"\n[AGENTS] --- Node: Screening ---", flush=True)
    
    from langchain_google_genai import ChatGoogleGenerativeAI
    import requests
    
    # 1. Fetch Groq Models Dynamically
    groq_models = ["llama-3.3-70b-versatile", "llama-3.1-8b-instant", "mixtral-8x7b-32768", "gemma2-9b-it"] # Fallback if API fails
    groq_api_key = os.getenv("GROQ_API_KEY")
    try:
        if groq_api_key:
            headers = {"Authorization": f"Bearer {groq_api_key}", "Content-Type": "application/json"}
            resp = requests.get("https://api.groq.com/openai/v1/models", headers=headers, timeout=5)
            if resp.status_code == 200:
                # Filter out whisper, vision, and tool-incapable models
                all_models = [m['id'] for m in resp.json().get('data', [])]
                groq_models = [m for m in all_models if "whisper" not in m and "vision" not in m and "guard" not in m]
    except Exception as e:
        print(f"[AGENTS] Could not fetch dynamic Groq models: {e}. Using defaults.")

    # 2. Add requested Gemini Models
    gemini_models = [
        "gemini-2.5-flash",
        "gemini-2.5-pro",
        "gemini-2.0-flash",
        "gemini-2.0-flash-exp",
        "gemini-2.0-flash-lite"
    ]
    
    llms = []
    
    # Add Groq Models First
    for m in groq_models:
        llms.append(
            ChatGroq(
                model_name=m,
                temperature=0,
                max_retries=0, 
                groq_api_key=groq_api_key
            ).with_structured_output(CandidateDecision)
        )
        
    # Add Gemini Models as Secondary Fallbacks
    for m in gemini_models:
        llms.append(
            ChatGoogleGenerativeAI(
                model=m,
                temperature=0,
                max_retries=0, 
                google_api_key=os.getenv("GEMINI_API_KEY")
            ).with_structured_output(CandidateDecision)
        )
        
    structured_llm = llms[0].with_fallbacks(llms[1:])
    
    screened = []
    candidates = state.get("candidates", [])
    fetched_profiles = state.get("fetched_profiles", {})
    
    import asyncio
    
    semaphore = asyncio.Semaphore(5) # Throttle concurrency to prevent instant RPM limits
    
    async def process_candidate(i, c):
        snippet = c.get("snippet", "")
        title = c.get("title", "")
        link = c.get("link", "")
        
        # Use full fetched profile if available, else fallback
        profile_data = fetched_profiles.get(link, f"Title: {title}\nSnippet: {snippet}")
        
        prompt = f"""
        You are an expert technical recruiter analyzing a candidate's profile against a Job Description.
        
        Job Title: {state['job_title']}
        Required Skills: {state.get('skills')}
        Job Description: {state['job_description']}
        
        Candidate Real Profile Data:
        {profile_data}
        
        Rules for extraction:
        - If the candidate's name is not in the snippet, carefully extract their real name from the 'Title' field (e.g. "John Doe - Software Engineer - LinkedIn" -> "John Doe").
        - If the profile data indicates a login page, "See more", "Not Available", "Top Profiles", "LinkedIn Member", "Profile", or any directory listing, set 'is_match' to False and 'name' to "Unknown".
        - If absolutely no clear person name can be found even in the Title, set 'name' to "Unknown" and 'is_match' to False.
        - For GitHub profiles (Platform: GitHub), evaluate their fit strictly based on their 'Recent Repositories', 'Bio', and 'Language'. Do NOT reject them for missing traditional "work experience". If their repo languages and descriptions align with the required skills, set 'is_match' to True.
        - Set 'is_match' to True ONLY if their experience strongly aligns with the job requirements. Note: If you only have a Fallback Snippet, be more lenient and accept them if the snippet mentions the required skills!
        """
        
        async with semaphore:
            print(f"[AGENTS] Processing candidate {i+1}/{len(candidates)}: {link}", flush=True)
            try:
                decision = await structured_llm.ainvoke([
                    SystemMessage(content="Analyze the profile strictly against the job description."),
                    HumanMessage(content=prompt)
                ])

                is_github_profile = "github.com/" in link
                bad_names = ["Unknown", "Not Available", "See more", "null"]

                name = decision.name

                if is_github_profile and (not name or name in bad_names):
                    parts = link.rstrip("/").split("/")
                    if len(parts) >= 1:
                        github_username = parts[-1].strip()
                        if github_username:
                            name = github_username

                if not decision.is_match or not name or name in bad_names:
                    print(f"[AGENTS] Screened out candidate {name} for {link}", flush=True)
                    return None
    
                return {
                    "name": name,
                    "ai_score": decision.score,
                    "ai_rationale": decision.rationale,
                    "linkedin_url": link, # Use the ACTUAL link from search, not LLM guess
                    "source": "LinkedIn" if "linkedin" in link else "GitHub",
                    "status": "Sourced"
                }
            except Exception as e:
                print(f"[AGENTS] Screening error for {link}: {str(e)}", flush=True)
                return None

    tasks = [process_candidate(i, c) for i, c in enumerate(candidates)]
    results = await asyncio.gather(*tasks)
    
    for r in results:
        if r is not None:
            screened.append(r)

    def _score_value(candidate: Dict[str, Any]) -> int:
        try:
            return int(candidate.get("ai_score", 0) or 0)
        except Exception:
            return 0

    screened.sort(key=_score_value, reverse=True)
    target_accepted = int(state.get("target_accepted_candidates", 0) or 0)
    if target_accepted > 0:
        screened = screened[:target_accepted]
            
    print(f"[AGENTS] Screened {len(screened)} valid candidates.", flush=True)
    return {"screened_candidates": screened}

# --- Graph Definition ---
from services.apollo_service import ApolloService

async def enrich_node(state: AgentState):
    """Enrichment Logic (Apollo)"""
    print(f"\n[AGENTS] --- Node: Enrichment ---", flush=True)
    
    apollo = ApolloService()
    screened_candidates = state.get("screened_candidates", [])
    enriched_candidates = []
    
    
    # Safely handle enrichment
    try:
        if not os.getenv("APOLLO_API_KEY"):
            print("[AGENTS] No Apollo API Key found. Skipping enrichment.", flush=True)
            return {"screened_candidates": screened_candidates}

        for candidate in screened_candidates:
            enriched_data = {}
            if candidate.get("linkedin_url"):
                try:
                    print(f"[AGENTS] Enriching {candidate['name']} via Apollo...", flush=True)
                    enriched_data = apollo.enrich_person(candidate["linkedin_url"])
                    if enriched_data.get("email"):
                         print(f"[AGENTS] Found email: {enriched_data['email']}", flush=True)
                except Exception as e:
                    print(f"[AGENTS] Enrichment failed for {candidate['name']}: {e}", flush=True)
            
            candidate.update({
                "email": enriched_data.get("email") or candidate.get("email"),
                "organization_name": enriched_data.get("organization_name") or candidate.get("organization_name"),
            })
            enriched_candidates.append(candidate)
            
        print(f"[AGENTS] Enrichment complete. Returned {len(enriched_candidates)} candidates.", flush=True)
        return {"screened_candidates": enriched_candidates}
    except Exception as e:
        print(f"[AGENTS] Enrichment Node Critical Error: {e}. proceed with original data.", flush=True)
        return {"screened_candidates": screened_candidates}

# Graph
workflow = StateGraph(AgentState)
workflow.add_node("source", source_node)
workflow.add_node("fetch", fetch_node)
workflow.add_node("screen", screen_node)
workflow.add_node("enrich", enrich_node)

workflow.set_entry_point("source")
workflow.add_edge("source", "fetch")
workflow.add_edge("fetch", "screen")
workflow.add_edge("screen", "enrich")
workflow.add_edge("enrich", END)

app = workflow.compile()
