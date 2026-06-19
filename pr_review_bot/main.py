"""
main.py
-------
FastAPI application — the single entry point for the PR Review Bot.

Endpoints:
  POST /webhook/pr        — receives GitHub PR webhook events
  GET  /review/{run_id}  — human-in-the-loop review UI
  POST /review/submit    — human submits approve / reject decision
  GET  /review/done      — confirmation page after submission
  GET  /health           — health check
"""

from graph.state import PRReviewState
from graph.orchestrator import graph
import hashlib
import hmac
import json
import os
import uuid
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import BackgroundTasks, FastAPI, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel

load_dotenv()


# ---------------------------------------------------------------------------
# App setup
# ---------------------------------------------------------------------------

templates = Jinja2Templates(directory="templates")


@asynccontextmanager
async def lifespan(app: FastAPI):
    print("🤖 PR Review Bot starting up...")
    yield
    print("🤖 PR Review Bot shutting down...")

app = FastAPI(
    title="PR Review Bot",
    description="AI-powered code review with human-in-the-loop approval",
    version="1.0.0",
    lifespan=lifespan,
)


# ---------------------------------------------------------------------------
# Webhook signature verification
# ---------------------------------------------------------------------------

def _verify_github_signature(payload_bytes: bytes, signature_header: str | None) -> bool:
    """
    Validates the X-Hub-Signature-256 header sent by GitHub.
    Returns True if valid, False otherwise.
    """
    secret = os.getenv("GITHUB_WEBHOOK_SECRET", "")
    if not secret:
        return True  # Skip validation if no secret configured (dev mode)

    if not signature_header or not signature_header.startswith("sha256="):
        return False

    expected = hmac.new(
        secret.encode("utf-8"),
        payload_bytes,
        hashlib.sha256,
    ).hexdigest()

    received = signature_header.removeprefix("sha256=")
    return hmac.compare_digest(expected, received)


# ---------------------------------------------------------------------------
# Background task: run the LangGraph pipeline
# ---------------------------------------------------------------------------

def _run_review_pipeline(
    repo_full_name: str,
    pr_number: int,
    thread_id: str,
) -> None:
    """
    Runs in a FastAPI BackgroundTask (separate thread on Windows).
    Initialises the LangGraph run with the PR identifiers and invokes
    the graph. The graph will pause at the human_review node.
    """
    initial_state = {
        "repo_full_name": repo_full_name,
        "pr_number":      pr_number,
        "bug_findings":          [],
        "security_findings":     [],
        "test_coverage_findings": [],
        "all_findings":          [],
        "human_approved":        None,
        "human_notes":           "",
        "posted_to_github":      False,
        "error":                 "",
    }

    config = {"configurable": {"thread_id": thread_id}}

    try:
        print(
            f"[Pipeline] Starting review for PR #{pr_number} in {repo_full_name}")
        print(f"[Pipeline] Graph id: {id(graph)}")
        graph.invoke(initial_state, config=config)
        # After invoke check what is in state
        snap = graph.get_state(config)
        print(f"[Pipeline] Post-invoke snapshot: {snap.values}")
        print(
            f"[Pipeline] Graph paused at human_review — thread_id={thread_id}")
    except Exception as exc:
        import traceback
        print(f"[Pipeline] ERROR for thread {thread_id}: {exc}")
        traceback.print_exc()


# ---------------------------------------------------------------------------
# POST /webhook/pr — GitHub sends PR events here
# ---------------------------------------------------------------------------

@app.post("/webhook/pr")
async def github_webhook(request: Request, background_tasks: BackgroundTasks):
    """
    GitHub webhook receiver.

    GitHub sends a POST request here whenever a PR is opened, reopened,
    or synchronised (new commits pushed). We validate the signature,
    extract PR identifiers, and kick off the review pipeline in the background.
    """
    payload_bytes = await request.body()

    # 1. Verify signature
    sig = request.headers.get("X-Hub-Signature-256")
    if not _verify_github_signature(payload_bytes, sig):
        raise HTTPException(
            status_code=401, detail="Invalid webhook signature")

    # 2. Parse payload
    try:
        payload = json.loads(payload_bytes)
    except json.JSONDecodeError:
        raise HTTPException(status_code=400, detail="Invalid JSON payload")

    # 3. Handle GitHub ping event (sent when webhook is first created)
    event_type = request.headers.get("X-Github-Event", "")
    if event_type == "ping":
        return JSONResponse({"status": "pong", "message": "Webhook connected successfully"})

    # 4. Only process PR-opened / PR-synchronize events
    action = payload.get("action", "")
    if action not in ("opened", "reopened", "synchronize"):
        return JSONResponse({"status": "ignored", "action": action})

    pull_request = payload.get("pull_request", {})
    repo = payload.get("repository", {})

    pr_number = pull_request.get("number")
    repo_full_name = repo.get("full_name")

    if not pr_number or not repo_full_name:
        raise HTTPException(
            status_code=400, detail="Missing PR number or repo name")

    # 4. Generate a unique thread_id for this run (used as LangGraph checkpoint key)
    thread_id = f"{repo_full_name.replace('/', '-')}-pr{pr_number}-{uuid.uuid4().hex[:8]}"

    print(
        f"[Webhook] PR #{pr_number} in {repo_full_name} — thread_id={thread_id}")

    # 5. Start pipeline in background (non-blocking)
    background_tasks.add_task(
        _run_review_pipeline,
        repo_full_name=repo_full_name,
        pr_number=pr_number,
        thread_id=thread_id,
    )

    return JSONResponse({
        "status": "accepted",
        "thread_id": thread_id,
        "review_url": f"/review/{thread_id}",
    })


# ---------------------------------------------------------------------------
# GET /review/done — Post-submission confirmation page
# ---------------------------------------------------------------------------

@app.get("/review/done", response_class=HTMLResponse)
async def review_done(approved: bool = True):
    emoji = "✅" if approved else "❌"
    message = "Findings posted to GitHub PR." if approved else "Review rejected. No comments posted."
    color = "#238636" if approved else "#b62324"
    return HTMLResponse(f"""
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8"/>
      <title>Review Complete</title>
      <style>
        body {{ background:#0d1117; color:#e6edf3; font-family:system-ui;
                display:flex; align-items:center; justify-content:center;
                min-height:100vh; margin:0; }}
        .card {{ background:#161b22; border:1px solid #30363d; border-radius:12px;
                 padding:48px 64px; text-align:center; max-width:480px; }}
        .icon {{ font-size:56px; margin-bottom:16px; }}
        h1 {{ font-size:22px; margin-bottom:12px; color:{color}; }}
        p  {{ color:#8b949e; }}
      </style>
    </head>
    <body>
      <div class="card">
        <div class="icon">{emoji}</div>
        <h1>Review Complete</h1>
        <p>{message}</p>
      </div>
    </body>
    </html>
    """)


# ---------------------------------------------------------------------------
# GET /review/{thread_id} — Human review UI
# ---------------------------------------------------------------------------

@app.get("/review/{thread_id}", response_class=HTMLResponse)
async def review_page(request: Request, thread_id: str):
    """
    Renders the human-in-the-loop approval page.
    Loads the current graph state from the SQLite checkpointer and
    displays all findings grouped by severity.
    """
    config = {"configurable": {"thread_id": thread_id}}

    try:
        print(f"[ReviewPage] Graph id: {id(graph)}")
        print(f"[ReviewPage] thread_id: {thread_id}")
        state_snapshot = graph.get_state(config)
        print(f"[ReviewPage] snapshot type: {type(state_snapshot)}")
        print(
            f"[ReviewPage] snapshot values: {state_snapshot.values if state_snapshot else None}")
        print(
            f"[ReviewPage] snapshot next: {state_snapshot.next if state_snapshot else None}")
    except Exception as e:
        print(f"[ReviewPage] Exception getting state: {e}")
        raise HTTPException(status_code=404, detail=f"Review not found: {e}")

    if not state_snapshot:
        raise HTTPException(status_code=404, detail="Review not found.")

    # state_snapshot.values can be a dict or a Pydantic model
    raw = state_snapshot.values
    if not raw:
        raise HTTPException(
            status_code=202,
            detail="Review is still being processed. Please refresh in a moment.",
        )

    # Handle both dict and Pydantic model
    if hasattr(raw, "model_dump"):
        state_data = raw.model_dump()
    elif isinstance(raw, dict):
        state_data = raw
    else:
        state_data = dict(raw)

    print(f"[ReviewPage] state_data keys: {list(state_data.keys())}")

    # Reconstruct findings as dicts for the template
    raw_findings = state_data.get("all_findings", [])
    all_findings = []
    for f in raw_findings:
        if hasattr(f, "model_dump"):
            all_findings.append(f.model_dump())
        elif isinstance(f, dict):
            all_findings.append(f)
        else:
            all_findings.append(dict(f))

    high_count = sum(1 for f in all_findings if f.get("severity") == "HIGH")
    medium_count = sum(
        1 for f in all_findings if f.get("severity") == "MEDIUM")
    low_count = sum(1 for f in all_findings if f.get("severity") == "LOW")

    return templates.TemplateResponse(
        "review.html",
        {
            "request":      request,
            "run_id":       thread_id,
            "thread_id":    thread_id,
            "pr_title":     state_data.get("pr_title", "Unknown PR"),
            "pr_author":    state_data.get("pr_author", "Unknown"),
            "pr_url":       state_data.get("pr_url", "#"),
            "findings":     all_findings,
            "high_count":   high_count,
            "medium_count": medium_count,
            "low_count":    low_count,
        },
    )


# ---------------------------------------------------------------------------
# POST /review/submit — Human submits their decision
# ---------------------------------------------------------------------------

class ReviewSubmission(BaseModel):
    run_id:      str
    thread_id:   str
    approved:    bool
    human_notes: str = ""
    findings:    list[dict] = []


@app.post("/review/submit")
async def review_submit(submission: ReviewSubmission, background_tasks: BackgroundTasks):
    """
    Receives the human's approve/reject decision.

    1. Reconstructs the (possibly edited) findings list
    2. Writes the human decision back into the LangGraph checkpoint via update_state()
    3. Resumes the graph in the background (which will post to GitHub if approved)
    """
    config = {"configurable": {"thread_id": submission.thread_id}}

    # Rebuild findings as plain dicts
    updated_findings = []
    for f in submission.findings:
        updated_findings.append({
            "file":       f.get("file", ""),
            "line":       int(f.get("line", 1)),
            "severity":   f.get("severity", "LOW"),
            "category":   f.get("category", ""),
            "message":    f.get("message", ""),
            "suggestion": f.get("suggestion", ""),
            "approved":   f.get("approved", True),
        })

    # Read current state first so we preserve all existing fields
    current_snapshot = graph.get_state(config)
    current = current_snapshot.values if current_snapshot else {}

    # Write human decision back — merge with existing state so nothing is lost
    try:
        graph.update_state(
            config,
            {
                # Preserve all existing state fields
                **current,
                # Override with human decision
                "human_approved": submission.approved,
                "human_notes":    submission.human_notes,
                "all_findings":   updated_findings,
            },
            as_node="human_review",
        )
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail=f"Failed to update graph state: {exc}")

    # Resume the graph in background (will proceed to post_github or end)
    def _resume():
        try:
            graph.invoke(None, config=config)
            print(
                f"[Resume] Graph completed for thread {submission.thread_id}")
        except Exception as exc:
            print(f"[Resume] ERROR: {exc}")

    background_tasks.add_task(_resume)

    action = "approved — posting to GitHub" if submission.approved else "rejected"
    return JSONResponse({"status": "ok", "action": action})


# ---------------------------------------------------------------------------
# GET /health
# ---------------------------------------------------------------------------

@app.get("/health")
async def health():
    return {"status": "ok", "service": "pr-review-bot"}


# ---------------------------------------------------------------------------
# Run directly with: python main.py
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host=os.getenv("APP_HOST", "0.0.0.0"),
        port=int(os.getenv("APP_PORT", 8000)),
        reload=False,    # set to True for local dev hot-reload
    )
