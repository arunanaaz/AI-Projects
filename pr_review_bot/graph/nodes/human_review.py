"""
graph/nodes/human_review.py — Human Review Node
Graph pauses BEFORE this node via interrupt_before=["human_review"].
This node runs only after human submits approve/reject via the web UI.
"""


def human_review_node(state: dict) -> dict:
    return {}


def should_post_to_github(state: dict) -> str:
    if state.get("human_approved") is True:
        return "post_github"
    return "__end__"
