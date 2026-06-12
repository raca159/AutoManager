import pytest
from unittest.mock import patch, MagicMock
from src.agent.graph import build_graph, _break_down_node
from src.agent.state import AgentState


def test_web_search_returns_formatted_results():
    from src.agent.tools import web_search
    mock_tavily = MagicMock()
    mock_tavily.invoke.return_value = [{"url": "https://example.com", "content": "Example content about motors."}]
    with patch("src.agent.tools.TavilySearchResults", return_value=mock_tavily):
        result = web_search.invoke({"query": "motor specs"})
        assert "Example content about motors" in result
        assert "https://example.com" in result


def test_graph_can_build_without_checkpointer():
    graph = build_graph()
    assert graph is not None


def test_break_down_node_parses_json():
    state: AgentState = {
        "session_id": 1,
        "thread_id": "test-thread",
        "input_document": "Replace motor X on fan Y for dusting system Z.",
        "web_search_results": [],
        "knowledge_context": "",
        "generated_tasks": [],
        "selected_task_id": None,
        "sme_feedback": None,
        "final_decision": None,
        "chat_history": [],
    }
    mock_response = MagicMock()
    mock_response.content = """
    {
      "tasks": [
        {"subject": "Shut down system Z", "description": "Safety first", "estimated_days": 1, "dependencies": []},
        {"subject": "Remove old motor X", "description": "Disconnect and extract", "estimated_days": 2, "dependencies": [0]},
        {"subject": "Install new motor", "description": "Mount and wire", "estimated_days": 2, "dependencies": [1]}
      ]
    }
    """
    with patch("src.agent.graph.get_llm") as mock_get_llm:
        mock_llm = MagicMock()
        mock_get_llm.return_value = mock_llm
        mock_llm.invoke.return_value = mock_response
        result = _break_down_node(state)
        assert len(result["generated_tasks"]) == 3
        assert result["generated_tasks"][0]["subject"] == "Shut down system Z"
        assert result["generated_tasks"][2]["estimated_days"] == 2
