"""
graph/nodes/post_github.py — Post to GitHub Node
"""

from services.github_service import post_review_to_github


def post_github_node(state: dict) -> dict:
    try:
        print(
            f"[PostGitHub] repo={state.get('repo_full_name')} pr={state.get('pr_number')} sha={state.get('commit_sha', '')[:8]}")
        approved_findings = [f for f in state.get(
            "all_findings", []) if f.get("approved", True)]
        print(
            f"[PostGitHub] Posting {len(approved_findings)} approved findings")

        post_review_to_github(
            repo_full_name=state.get("repo_full_name", ""),
            pr_number=state.get("pr_number", 0),
            commit_sha=state.get("commit_sha", ""),
            findings=approved_findings,
            report_markdown=state.get("report_markdown", ""),
            human_notes=state.get("human_notes", ""),
        )

        print(f"[PostGitHub] Posted {len(approved_findings)} findings")
        return {"posted_to_github": True}

    except Exception as exc:
        print(f"[PostGitHub] ERROR: {exc}")
        return {"posted_to_github": False, "error": str(exc)}
