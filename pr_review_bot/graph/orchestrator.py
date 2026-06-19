"""
graph/orchestrator.py
----------------------
LangGraph graph definition.
Uses MemorySaver instead of SqliteSaver to avoid threading issues.
State is kept in memory — survives for the lifetime of the server process.
"""

import os
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import MemorySaver

from graph.state import PRReviewState
from graph.agents.bug_agent import bug_analysis_node
from graph.agents.security_agent import security_analysis_node
from graph.agents.test_coverage_agent import test_coverage_node
from graph.nodes.aggregate import aggregate_node
from graph.nodes.human_review import human_review_node, should_post_to_github
from graph.nodes.post_github import post_github_node
from services.github_service import fetch_pr_files, fetch_pr_metadata


# ---------------------------------------------------------------------------
# Fetch node
# ---------------------------------------------------------------------------

def fetch_pr_data_node(state: PRReviewState) -> dict:
    try:
        metadata = fetch_pr_metadata(
            state["repo_full_name"], state["pr_number"])
        pr_files = fetch_pr_files(state["repo_full_name"], state["pr_number"])
        return {
            "pr_title":   metadata["pr_title"],
            "pr_author":  metadata["pr_author"],
            "pr_url":     metadata["pr_url"],
            "commit_sha": metadata["commit_sha"],
            "pr_files":   [
                {
                    "filename":     f.filename,
                    "status":       f.status,
                    "patch":        f.patch,
                    "full_content": f.full_content,
                    "language":     f.language,
                }
                for f in pr_files
            ],
        }
    except Exception as exc:
        print(f"[FetchNode] ERROR: {exc}")
        return {"error": str(exc)}


def has_error(state: PRReviewState) -> str:
    return "__end__" if state.get("error") else "bug_agent"


# ---------------------------------------------------------------------------
# Build graph — using MemorySaver (no SQLite threading issues)
# ---------------------------------------------------------------------------

def _build_graph():
    # MemorySaver keeps state in memory — works perfectly across threads
    # State persists as long as the server is running
    checkpointer = MemorySaver()

    builder = StateGraph(PRReviewState)

    # Nodes
    builder.add_node("fetch_pr_data",       fetch_pr_data_node)
    builder.add_node("bug_agent",           bug_analysis_node)
    builder.add_node("security_agent",      security_analysis_node)
    builder.add_node("test_coverage_agent", test_coverage_node)
    builder.add_node("aggregate",           aggregate_node)
    builder.add_node("human_review",        human_review_node)
    builder.add_node("post_github",         post_github_node)

    # Edges — sequential to avoid rate limits
    builder.add_edge(START, "fetch_pr_data")

    builder.add_conditional_edges(
        "fetch_pr_data",
        has_error,
        {"__end__": END, "bug_agent": "bug_agent"},
    )

    builder.add_edge("bug_agent",           "security_agent")
    builder.add_edge("security_agent",      "test_coverage_agent")
    builder.add_edge("test_coverage_agent", "aggregate")
    builder.add_edge("aggregate",           "human_review")

    builder.add_conditional_edges(
        "human_review",
        should_post_to_github,
        {"post_github": "post_github", "__end__": END},
    )

    builder.add_edge("post_github", END)

    return builder.compile(
        checkpointer=checkpointer,
        interrupt_before=["human_review"],
    )


graph = _build_graph()
