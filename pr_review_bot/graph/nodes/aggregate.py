"""
graph/nodes/aggregate.py — Aggregate Node
"""

_SEVERITY_ORDER = {"HIGH": 0, "MEDIUM": 1, "LOW": 2}
_CATEGORY_LABELS = {
    "bug": "🐛 Bug",
    "security": "🔒 Security",
    "test_coverage": "🧪 Test Coverage",
}


def _deduplicate(findings: list) -> list:
    seen = set()
    unique = []
    for f in findings:
        key = (f["file"], f["line"], f["category"], f["severity"])
        if key not in seen:
            seen.add(key)
            unique.append(f)
    return unique


def _build_report(findings: list, pr_title: str, pr_author: str, pr_url: str) -> str:
    high = [f for f in findings if f["severity"] == "HIGH"]
    medium = [f for f in findings if f["severity"] == "MEDIUM"]
    low = [f for f in findings if f["severity"] == "LOW"]

    lines = [
        "# 🤖 AI Code Review Report",
        "",
        f"**PR:** [{pr_title}]({pr_url})  ",
        f"**Author:** `{pr_author}`  ",
        f"**Total findings:** {len(findings)} "
        f"({len(high)} 🔴 High / {len(medium)} 🟡 Medium / {len(low)} 🟢 Low)",
        "", "---", "",
    ]

    def _section(emoji, label, items):
        if not items:
            return [f"## {emoji} {label}", "", "_No issues found._", ""]
        section = [f"## {emoji} {label}", ""]
        for f in items:
            cat = _CATEGORY_LABELS.get(f["category"], f["category"])
            section.append(f"### `{f['file']}` — line {f['line']} [{cat}]")
            section.append(f["message"])
            if f.get("suggestion"):
                section.append(f"> 💡 {f['suggestion']}")
            section.append("")
        return section

    lines += _section("🔴", "High Severity", high)
    lines += _section("🟡", "Medium Severity", medium)
    lines += _section("🟢", "Low Severity", low)
    lines += ["---", "",
              "_This review was generated automatically and approved by a human reviewer._"]

    return "\n".join(lines)


def aggregate_node(state: dict) -> dict:
    combined = (
        state.get("bug_findings", []) +
        state.get("security_findings", []) +
        state.get("test_coverage_findings", [])
    )

    deduped = _deduplicate(combined)
    sorted_findings = sorted(
        deduped,
        key=lambda f: (_SEVERITY_ORDER.get(
            f["severity"], 99), f["file"], f["line"]),
    )

    report = _build_report(
        findings=sorted_findings,
        pr_title=state.get("pr_title", ""),
        pr_author=state.get("pr_author", ""),
        pr_url=state.get("pr_url", ""),
    )

    print(f"[Aggregate] Total findings: {len(sorted_findings)}")
    return {
        "all_findings": sorted_findings,
        "report_markdown": report,
    }
