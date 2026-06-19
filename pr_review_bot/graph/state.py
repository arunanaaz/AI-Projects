"""
graph/state.py
--------------
State schema using TypedDict which is required for LangGraph 0.2.28.
Pydantic models are not supported as the top-level state in this version.
"""

from typing import Any, Optional
from typing_extensions import TypedDict


class PRReviewState(TypedDict, total=False):
    # GitHub identifiers
    repo_full_name: str
    pr_number: int
    commit_sha: str
    pr_title: str
    pr_author: str
    pr_url: str

    # Raw PR data fetched from GitHub API
    pr_files: list

    # Agent outputs
    bug_findings: list
    security_findings: list
    test_coverage_findings: list

    # Aggregated report
    all_findings: list
    report_markdown: str

    # Human-in-the-loop control
    human_approved: Optional[bool]
    human_notes: str

    # Final status
    posted_to_github: bool
    error: str


class CodeFinding:
    """Simple data class for a single code finding."""

    def __init__(
        self,
        file: str,
        line: int,
        severity: str,
        category: str,
        message: str,
        suggestion: str = "",
        approved: bool = True,
    ):
        self.file = file
        self.line = line
        self.severity = severity
        self.category = category
        self.message = message
        self.suggestion = suggestion
        self.approved = approved

    def to_dict(self) -> dict:
        return {
            "file": self.file,
            "line": self.line,
            "severity": self.severity,
            "category": self.category,
            "message": self.message,
            "suggestion": self.suggestion,
            "approved": self.approved,
        }

    @classmethod
    def from_dict(cls, d: dict) -> "CodeFinding":
        return cls(
            file=d.get("file", ""),
            line=int(d.get("line", 1)),
            severity=d.get("severity", "LOW"),
            category=d.get("category", ""),
            message=d.get("message", ""),
            suggestion=d.get("suggestion", ""),
            approved=d.get("approved", True),
        )

    def model_dump(self) -> dict:
        return self.to_dict()


class PRFile:
    """Simple data class for a PR file."""

    def __init__(
        self,
        filename: str,
        status: str,
        patch: str = "",
        full_content: str = "",
        language: str = "",
    ):
        self.filename = filename
        self.status = status
        self.patch = patch
        self.full_content = full_content
        self.language = language
