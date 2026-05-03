import asyncio
import os
from langchain_community.tools import DuckDuckGoSearchRun
from langchain_groq import ChatGroq
from langchain_core.messages import HumanMessage, SystemMessage
from dotenv import load_dotenv

load_dotenv()

async def debug_sourcing():
    print("--- Debugging Sourcing ---")
    
    # 1. Test Search
    search = DuckDuckGoSearchRun()
    query = 'site:linkedin.com/in/ "Software Engineer" React'
    print(f"Searching: {query}")
    try:
        res = search.invoke(query)
        print(f"Search Result Length: {len(res)}")
        print(f"Search Result Preview: {res[:200]}...")
    except Exception as e:
        print(f"Search Failed: {e}")
        return

    # 2. Test Extraction (if search worked)
    if res:
        print("\n--- Debugging Extraction ---")
        key = os.getenv("GROQ_API_KEY")
        if not key:
            print("GROQ_API_KEY missing!")
            return
            
        llm = ChatGroq(temperature=0, model_name="llama-3.3-70b-versatile", groq_api_key=key)
        prompt = f"""
        Extract candidate info from search snippet:
        {res}
        
        Job: Software Engineer
        
        Return JSON with: name, score (0-100), rationale, url.
        """
        try:
            msg = await llm.ainvoke([HumanMessage(content=prompt)])
            print(f"LLM Response: {msg.content}")
        except Exception as e:
            print(f"LLM Failed: {e}")

if __name__ == "__main__":
    asyncio.run(debug_sourcing())
