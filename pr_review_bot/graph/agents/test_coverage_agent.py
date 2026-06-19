"""
graph/agents/test_coverage_agent.py — Test Coverage Agent
"""

import json
import re
import time
from langchain_core.messages import HumanMessage, SystemMessage
from graph.llm_factory import get_llm

SKIP_EXTENSIONS = {
    ".json", ".txt", ".xml", ".md", ".yaml", ".yml",
    ".lock", ".toml", ".cfg", ".ini", ".env", ".csv",
    ".png", ".jpg", ".jpeg", ".gif", ".svg", ".ico",
    ".pdf", ".zip", ".tar", ".gz",
}

TEST_SYSTEM_PROMPT = """
You are a senior software engineer specialising in TEST COVERAGE.
Identify: new functions/classes with no tests, missing edge cases,
missing error path tests, weak assertions, over-mocking, flaky patterns.

Respond ONLY with a valid JSON array. Each element:
{
  "line": <integer>,
  "severity": <"HIGH" | "MEDIUM" | "LOW">,
  "message": <one sentence description>,
  "suggestion": <concrete test recommendation>
}
If coverage looks adequate return []. No text outside the JSON array.
""".strip()


def _should_skip(filename: str) -> bool:
    ext = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    return ext in SKIP_EXTENSIONS


def _build_prompt(pr_file: dict) -> str:
    return (
        f"File: {pr_file['filename']}\n"
        f"Language: {pr_file['language']}\n\n"
        f"=== DIFF ===\n{pr_file['patch'] or '(none)'}\n\n"
        f"=== FULL CONTENT ===\n{pr_file['full_content'] or '(none)'}\n"
    )


def _parse(raw: str, filename: str) -> list:
    raw = re.sub(r"```(?:json)?", "", raw).strip().rstrip("`").strip()
    try:
        items = json.loads(raw)
    except json.JSONDecodeError:
        return []
    findings = []
    for item in items:
        try:
            findings.append({
                "file":       filename,
                "line":       int(item.get("line", 1)),
                "severity":   item.get("severity", "LOW").upper(),
                "category":   "test_coverage",
                "message":    item.get("message", ""),
                "suggestion": item.get("suggestion", ""),
                "approved":   True,
            })
        except Exception:
            continue
    return findings


def test_coverage_node(state: dict) -> dict:
    llm = get_llm()
    all_findings = []

    for pr_file in state.get("pr_files", []):
        if pr_file.get("status") == "removed":
            continue
        if _should_skip(pr_file.get("filename", "")):
            print(f"[TestCoverageAgent] Skipping: {pr_file['filename']}")
            continue

        print(f"[TestCoverageAgent] Analysing: {pr_file['filename']}")
        try:
            response = llm.invoke([
                SystemMessage(content=TEST_SYSTEM_PROMPT),
                HumanMessage(content=_build_prompt(pr_file)),
            ])
            raw = response.content if hasattr(
                response, "content") else str(response)
            all_findings.extend(_parse(raw, pr_file["filename"]))
            time.sleep(5)
        except Exception as exc:
            print(f"[TestCoverageAgent] Error on {pr_file['filename']}: {exc}")
            time.sleep(10)

    print(f"[TestCoverageAgent] Done — {len(all_findings)} findings")
    return {"test_coverage_findings": all_findings}
