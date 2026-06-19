# 🤖 PR Review Bot

AI-powered pull request code reviewer using **LangGraph** + **3 specialist agents** + **human-in-the-loop** approval, running on Windows.

---

## Architecture

```
GitHub PR Opened / Updated
         │
         ▼
POST /webhook/pr  (FastAPI — validates GitHub secret)
         │
         ▼
fetch_pr_data node  ──► GitHub API: get changed files + diffs + full content
         │
         ▼  (parallel fan-out)
┌────────┬─────────┬──────────────┐
│  Bug   │Security │Test Coverage │  ◄── 3 LangGraph nodes run in parallel
│ Agent  │  Agent  │    Agent     │       each analyses every changed file
└────────┴─────────┴──────────────┘
         │
         ▼
  aggregate node  ──► deduplicate + sort + build HIGH/MEDIUM/LOW markdown report
         │
         ▼
  human_review node  ──► ⏸  INTERRUPT — graph pauses here
         │                   LangGraph saves state to SQLite
         │
         │  Human visits http://localhost:8000/review/{thread_id}
         │  Reviews findings, suppresses false positives, adds notes
         │  Clicks Approve or Reject
         │
         ▼
  (if approved)
  post_github node  ──► GitHub API: inline comments + PR review summary
```

---

## Folder Structure

```
pr_review_bot/
├── main.py                        # FastAPI app: webhook + review UI + submit
├── graph/
│   ├── state.py                   # PRReviewState + CodeFinding typed schemas
│   ├── llm_factory.py             # Returns OpenAI or Anthropic LLM
│   ├── orchestrator.py            # LangGraph graph definition + wiring
│   ├── agents/
│   │   ├── bug_agent.py           # Detects logic errors, null derefs, leaks
│   │   ├── security_agent.py      # Detects injections, hardcoded secrets, etc.
│   │   └── test_coverage_agent.py # Detects missing tests and weak assertions
│   └── nodes/
│       ├── aggregate.py           # Merges + deduplicates + builds report
│       ├── human_review.py        # LangGraph interrupt() node
│       └── post_github.py         # Posts inline comments + review to GitHub
├── services/
│   └── github_service.py          # All GitHub REST API calls
├── templates/
│   └── review.html                # Human-in-the-loop approval web UI
├── .env                           # Configuration (copy this, fill in values)
├── requirements.txt
└── start.bat                      # Windows one-click startup
```

---

## Setup (Windows)

### 1. Prerequisites

- Python 3.11 or newer — https://python.org/downloads
- Git for Windows — https://git-scm.com
- ngrok (for local dev) — https://ngrok.com/download  *(extract ngrok.exe anywhere)*

### 2. Clone / copy the project

```cmd
cd C:\Projects
git clone <your-repo> pr_review_bot
cd pr_review_bot
```

### 3. Configure .env

Open `.env` and fill in:

| Variable | Where to get it |
|---|---|
| `GITHUB_TOKEN` | GitHub → Settings → Developer settings → Personal access tokens → Fine-grained token (needs: Pull requests: Read & Write, Contents: Read) |
| `GITHUB_WEBHOOK_SECRET` | Any random string you choose — must match what you enter in GitHub webhook settings |
| `OPENAI_API_KEY` | https://platform.openai.com/api-keys |
| `ANTHROPIC_API_KEY` | https://console.anthropic.com — only needed if `LLM_PROVIDER=anthropic` |
| `LLM_PROVIDER` | `openai` or `anthropic` |
| `LLM_MODEL` | `gpt-4o` (OpenAI) or `claude-sonnet-4-6` (Anthropic) |

### 4. Start the bot

```cmd
start.bat
```

Or manually:

```cmd
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python main.py
```

Server starts at: `http://localhost:8000`

### 5. Expose locally with ngrok

Open a **second** terminal:

```cmd
ngrok http 8000
```

Copy the `https://xxxx.ngrok-free.app` URL — you need it for the webhook.

### 6. Configure GitHub Webhook

In your GitHub repository:

1. Go to **Settings → Webhooks → Add webhook**
2. **Payload URL:** `https://xxxx.ngrok-free.app/webhook/pr`
3. **Content type:** `application/json`
4. **Secret:** same value as `GITHUB_WEBHOOK_SECRET` in your `.env`
5. **Events:** select **Pull requests** only
6. Click **Add webhook**

---

## Flow Walkthrough

### Step 1 — PR is opened

Developer opens a PR → GitHub sends POST to `/webhook/pr` → FastAPI validates signature → starts background pipeline.

### Step 2 — Graph runs

LangGraph `fetch_pr_data` node calls GitHub API to get:
- All changed files (filename, status: added/modified/removed)
- Raw diff patch (the `+/-` lines)
- Full file content for deep context

### Step 3 — 3 agents analyse in parallel

Each agent receives every changed file and its diff. Each calls the LLM with a specialist system prompt and returns structured JSON findings with file, line number, severity, and suggestion.

### Step 4 — Aggregate + report

The aggregate node deduplicates findings, sorts by severity (HIGH → MEDIUM → LOW), and builds a markdown report.

### Step 5 — Human pauses the graph ⏸

The graph pauses at `human_review` and saves its entire state to `pr_review_state.db` (SQLite). Even if the server restarts, the review is still there.

The reviewer visits:
```
http://localhost:8000/review/{thread_id}
```

*(The thread_id is printed in the server logs and returned in the webhook response)*

### Step 6 — Human approves or rejects

- The reviewer sees all findings grouped by HIGH / MEDIUM / LOW
- They can **uncheck** individual findings to suppress false positives
- They can add optional notes
- They click **Approve** or **Reject**

### Step 7 — Post to GitHub (if approved)

The `post_github` node calls:
```
POST /repos/{owner}/{repo}/pulls/{pr_number}/reviews
```
With:
- Inline comments on each approved finding's exact line
- The full HIGH/MEDIUM/LOW report as the review body

---

## Switching LLM Provider

In `.env`:

```env
# Use OpenAI GPT-4o
LLM_PROVIDER=openai
LLM_MODEL=gpt-4o

# Or use Anthropic Claude
LLM_PROVIDER=anthropic
LLM_MODEL=claude-sonnet-4-6
```

---

## Production Deployment (Windows → Azure)

For production, deploy to **Azure App Service** (Python 3.11 stack):

1. `az webapp up --name pr-review-bot --runtime PYTHON:3.11`
2. Set all `.env` variables as **Application Settings** in Azure Portal
3. Update your GitHub webhook URL to `https://pr-review-bot.azurewebsites.net/webhook/pr`
4. No ngrok needed — Azure handles HTTPS automatically

The SQLite file (`pr_review_state.db`) should be stored on Azure Files or replaced with the LangGraph Postgres checkpointer for multi-instance deployments.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Webhook returns 401 | `GITHUB_WEBHOOK_SECRET` mismatch between `.env` and GitHub webhook settings |
| Review page returns 202 | Graph still running — wait 30-60 seconds for LLM calls to complete, then refresh |
| `ModuleNotFoundError` | Activate venv: `.venv\Scripts\activate` then `pip install -r requirements.txt` |
| Inline comments fail | GitHub token needs **Pull requests: Read & Write** permission |
| ngrok URL expired | Free ngrok URLs change on restart — update GitHub webhook URL each time |
