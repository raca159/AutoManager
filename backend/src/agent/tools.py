from langchain_community.tools.tavily_search import TavilySearchResults
from langchain_core.tools import tool

from src.config import settings


@tool
def web_search(query: str) -> str:
    """Search the web for technical specifications, engineering standards,
    equipment specs, or any domain knowledge needed to understand a scope document."""
    tavily = TavilySearchResults(tavily_api_key=settings.tavily_api_key or "tvly-dummy", max_results=3)
    results = tavily.invoke(query)
    formatted = []
    for r in results:
        formatted.append(f"Source: {r.get('url', 'N/A')}\n{r.get('content', '')}")
    return "\n\n---\n\n".join(formatted)


AGENT_TOOLS = [web_search]
