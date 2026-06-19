"""
services/github_service.py
--------------------------
All GitHub API interactions live here.
"""

import os
import time
import httpx
from github import Github, GithubException


_EXT_MAP = {
    ".py": "python", ".js": "javascript", ".ts": "typescript",
    ".java": "java", ".go": "go", ".rb": "ruby", ".cs": "csharp",
    ".cpp": "cpp", ".c": "c", ".php": "php", ".rs": "rust",
    ".kt": "kotlin", ".swift": "swift", ".sh": "bash",
}


def _infer_language(filename: str) -> str:
    ext = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    return _EXT_MAP.get(ext, "unknown")


class PRFile:
    def __init__(self, filename, status, patch="", full_content="", language=""):
        self.filename = filename
        self.status = status
        self.patch = patch
        self.full_content = full_content
        self.language = language


def fetch_pr_files(repo_full_name: str, pr_number: int) -> list:
    token = os.getenv("GITHUB_TOKEN")
    g = Github(token)
    try:
        repo = g.get_repo(repo_full_name)
        pull = repo.get_pull(pr_number)
        files = pull.get_files()
    except GithubException as exc:
        raise RuntimeError(
            f"GitHub API error fetching PR files: {exc}") from exc

    pr_files = []
    for f in files:
        full_content = ""
        if f.status != "removed":
            try:
                content_obj = repo.get_contents(f.filename, ref=pull.head.sha)
                full_content = content_obj.decoded_content.decode(
                    "utf-8", errors="replace")
            except GithubException:
                full_content = ""

        pr_files.append(PRFile(
            filename=f.filename,
            status=f.status,
            patch=f.patch or "",
            full_content=full_content,
            language=_infer_language(f.filename),
        ))

    return pr_files


def fetch_pr_metadata(repo_full_name: str, pr_number: int) -> dict:
    token = os.getenv("GITHUB_TOKEN")
    g = Github(token)
    repo = g.get_repo(repo_full_name)
    pull = repo.get_pull(pr_number)
    return {
        "pr_title":   pull.title,
        "pr_author":  pull.user.login,
        "pr_url":     pull.html_url,
        "commit_sha": pull.head.sha,
    }


def _get_valid_diff_lines(repo_full_name: str, pr_number: int, commit_sha: str) -> set:
    """
    Returns a set of (filename, line_number) tuples that are actually
    present in the PR diff and can receive inline comments.
    GitHub only allows comments on lines that appear in the diff.
    """
    token = os.getenv("GITHUB_TOKEN")
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    owner, repo = repo_full_name.split("/", 1)
    url = f"https://api.github.com/repos/{owner}/{repo}/pulls/{pr_number}/files"

    valid = set()
    with httpx.Client(timeout=30) as client:
        response = client.get(url, headers=headers)
        if response.status_code != 200:
            return valid

        for f in response.json():
            filename = f.get("filename", "")
            patch = f.get("patch", "") or ""
            # Parse the patch to find which line numbers are in the diff
            current_line = 0
            for line in patch.split("\n"):
                if line.startswith("@@"):
                    # Parse @@ -old,count +new,start @@ format
                    try:
                        new_part = line.split("+")[1].split("@@")[0].strip()
                        current_line = int(new_part.split(",")[0])
                    except (IndexError, ValueError):
                        current_line = 0
                elif line.startswith("-"):
                    pass  # deleted line, no new line number
                elif line.startswith("+") or line.startswith(" "):
                    valid.add((filename, current_line))
                    current_line += 1

    return valid


def post_review_to_github(
    repo_full_name: str,
    pr_number: int,
    commit_sha: str,
    findings: list,
    report_markdown: str,
    human_notes: str = "",
) -> None:
    token = os.getenv("GITHUB_TOKEN")
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    owner, repo = repo_full_name.split("/", 1)

    # Get valid diff lines to filter out invalid line numbers
    print("[PostGitHub] Fetching valid diff lines...")
    valid_lines = _get_valid_diff_lines(repo_full_name, pr_number, commit_sha)
    print(f"[PostGitHub] Found {len(valid_lines)} valid diff lines")

    # Build inline comments — only for lines that exist in the diff
    # Limit to 30 comments max to avoid GitHub rate limits
    inline_comments = []
    skipped = 0
    for finding in findings:
        if not finding.get("approved", True):
            continue

        filename = finding.get("file", "")
        line = finding.get("line", 1)
        sev = finding.get("severity", "")
        cat = finding.get("category", "")
        msg = finding.get("message", "")
        sug = finding.get("suggestion", "")

        # Skip if this line is not in the actual diff
        if (filename, line) not in valid_lines:
            # Try nearby lines (+/- 3)
            found_nearby = False
            for offset in range(1, 4):
                if (filename, line + offset) in valid_lines:
                    line = line + offset
                    found_nearby = True
                    break
                if (filename, line - offset) in valid_lines:
                    line = line - offset
                    found_nearby = True
                    break
            if not found_nearby:
                skipped += 1
                continue

        emoji = {"HIGH": "🔴", "MEDIUM": "🟡", "LOW": "🟢"}.get(sev, "⚪")
        body = f"{emoji} **[{sev}] {cat.upper()}**\n\n{msg}\n\n"
        if sug:
            body += f"💡 **Suggestion:** {sug}\n"

        inline_comments.append({
            "path": filename,
            "line": line,
            "side": "RIGHT",
            "body": body,
        })

        # Cap at 30 inline comments to avoid GitHub limits
        if len(inline_comments) >= 30:
            break

    print(
        f"[PostGitHub] {len(inline_comments)} valid inline comments, {skipped} skipped (line not in diff)")

    # Build review body with full report
    notes_section = f"\n\n---\n**Reviewer Notes:** {human_notes}" if human_notes else ""
    review_body = report_markdown + notes_section

    payload = {
        "commit_id": commit_sha,
        "body":      review_body,
        "event":     "COMMENT",
        "comments":  inline_comments,
    }

    url = f"https://api.github.com/repos/{owner}/{repo}/pulls/{pr_number}/reviews"

    with httpx.Client(timeout=60) as client:
        response = client.post(url, headers=headers, json=payload)
        if response.status_code not in (200, 201):
            raise RuntimeError(
                f"GitHub review post failed [{response.status_code}]: {response.text}"
            )

    print(
        f"[PostGitHub] Successfully posted review with {len(inline_comments)} inline comments")
