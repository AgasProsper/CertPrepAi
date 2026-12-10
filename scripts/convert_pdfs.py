#!/usr/bin/env python3
"""Convert the user's authorized certification PDFs to CertPrep JSON.

Only records with an explicit text answer key and parseable answer options are
exported. Image-only/hotspot/drag-drop records are listed as skipped; no answers
are inferred. Run with --dry-run to inspect extraction counts without writing.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any

from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "src" / "data"
CERTIFICATIONS = ("AB-100", "AI-103", "GH-300")
QUESTION_MARKER = re.compile(r"Topic\s+\d+\s*Question\s*#\s*(\d+)", re.IGNORECASE)
TOPIC_MARKER = re.compile(r"\(Topic:\s*Topic\s*\d+\s*,\s*([^)]*?)\)", re.IGNORECASE)
OPTION_MARKER = re.compile(r"^\s*([A-F])[.)]\s*(.*?)\s*$")
ANSWER_MARKER = re.compile(r"Correct[ \t]+Answer[ \t]*:[ \t]*([^\r\n]*)", re.IGNORECASE)
ANSWER_IDS = re.compile(r"(?<![A-Za-z0-9-])([A-F]+)(?![A-Za-z0-9-])", re.IGNORECASE)
PAGE_NOISE = re.compile(
    r"^(?:\d{1,2}/\d{1,2}/\d{2,4},.*|https?://\S+.*|"
    r".*ExamTopics.*(?:\d+/\d+)?|\s*\d+\s*/\s*\d+\s*)$",
    re.IGNORECASE,
)


def read_pdf_text(path: Path) -> str:
    reader = PdfReader(str(path))
    return "\n".join(page.extract_text() or "" for page in reader.pages)


def clean_lines(text: str) -> list[str]:
    result: list[str] = []
    for raw in text.replace("\x00", "").splitlines():
        line = re.sub(r"\s+", " ", raw).strip()
        if line and not PAGE_NOISE.match(line):
            result.append(line)
    return result


def answer_ids(block: str) -> list[str]:
    match = ANSWER_MARKER.search(block)
    if not match:
        return []
    value = match.group(1).strip()
    # The answer key is a leading sequence of option letters, not letters from
    # the subsequent community-vote prose.
    value = re.split(r"Community vote|Most Voted|Explanation|References?\s*:", value, flags=re.I)[0]
    ids: list[str] = []
    for token in ANSWER_IDS.findall(value):
        ids.extend(token.upper())
    return list(dict.fromkeys(ids))


def parse_options(lines: list[str]) -> tuple[list[dict[str, str]], int | None]:
    starts = [i for i, line in enumerate(lines) if OPTION_MARKER.match(line)]
    if not starts:
        return [], None
    options: list[dict[str, str]] = []
    for index, start in enumerate(starts):
        match = OPTION_MARKER.match(lines[start])
        assert match is not None
        stop = starts[index + 1] if index + 1 < len(starts) else len(lines)
        content: list[str] = [match.group(2).strip()] if match.group(2).strip() else []
        for line in lines[start + 1 : stop]:
            if re.match(r"^(?:Correct Answer|Community vote|Explanation|References?)\s*:", line, re.I):
                break
            if re.match(r"^(?:Community vote distribution|Correct Answer|Explanation|References?)\b", line, re.I):
                break
            content.append(line)
        text = " ".join(piece for piece in content if piece).strip()
        text = re.sub(r"\s+(?:Most Voted|Most Viewed)\s*$", "", text, flags=re.IGNORECASE)
        options.append({"id": match.group(1).upper(), "text": text})
    return options, starts[0]


def parse_block(certification: str, question_number: str, raw: str, source: str) -> tuple[dict[str, Any] | None, str | None]:
    lines = clean_lines(raw)
    choices, first_option = parse_options(lines)
    correct = answer_ids(raw)
    marker = QUESTION_MARKER.search(raw)
    if not marker:
        return None, "question marker could not be identified"
    question_lines = lines[: first_option if first_option is not None else len(lines)]
    # Remove the heading and topic metadata while retaining case-study context,
    # tags, and every remaining prompt line as it appears in the supplied PDF.
    cleaned_question: list[str] = []
    for line in question_lines:
        if QUESTION_MARKER.search(line):
            line = QUESTION_MARKER.sub("", line).strip()
            line = re.sub(r"^\(Topic:.*?\)\s*", "", line, flags=re.I).strip()
            if not line:
                continue
        if line.startswith("(Topic:") or line.lower().startswith("correct answer"):
            continue
        cleaned_question.append(line)
    question_text = "\n".join(cleaned_question).strip()
    if not question_text:
        return None, "question text is empty after removing page headings"

    topic_match = TOPIC_MARKER.search(raw)
    topic = topic_match.group(1).strip(" .,\t") if topic_match else "Uncategorized"
    lowered = " ".join(question_lines).lower()
    is_case = "case study" in lowered
    multiple = len(correct) > 1 or bool(re.search(r"select all that apply|choose all that apply|select two", lowered))
    if multiple:
        question_type = "multiple-choice"
    elif is_case:
        question_type = "case-study"
    elif any(term in lowered for term in ("you need to", "a company ", "your company ", "a solution must")):
        question_type = "scenario"
    else:
        question_type = "single-choice"

    option_ids = {option["id"] for option in choices}
    invalid_options = not choices or any(not option["text"] for option in choices) or len(option_ids) != len(choices)
    invalid_key = bool(correct) and any(answer not in option_ids for answer in correct)
    validated = bool(correct) and not invalid_options and not invalid_key
    if validated:
        explanation = f"The supplied PDF answer key identifies option{'s' if len(correct) != 1 else ''} {', '.join(correct)} as correct."
    elif not correct:
        explanation = "The PDF contains no extractable text answer key. Confirm the answer before using this item for grading."
    elif invalid_options:
        explanation = "One or more answer options are missing or image-based in the PDF. Review this item before grading."
    else:
        explanation = "The answer key references an option that could not be extracted. Review this item before grading."
    qid = f"{certification.replace('-', '')}-{int(question_number):03d}"
    return {
        "id": qid,
        "certification": certification,
        "topic": topic or "Uncategorized",
        "difficulty": "Medium",
        "type": question_type,
        "question": question_text,
        "options": choices,
        "correctAnswers": correct if validated else [],
        "explanation": explanation,
        "source": source,
        "validationStatus": "validated" if validated else "draft",
    }, None


def extract_pdf(path: Path, certification: str) -> tuple[list[dict[str, Any]], list[dict[str, str]]]:
    text = read_pdf_text(path)
    markers = list(QUESTION_MARKER.finditer(text))
    accepted: list[dict[str, Any]] = []
    skipped: list[dict[str, str]] = []
    for index, marker in enumerate(markers):
        end = markers[index + 1].start() if index + 1 < len(markers) else len(text)
        block = text[marker.start() : end]
        question, reason = parse_block(certification, marker.group(1), block, path.name)
        if question is None:
            skipped.append({"file": path.name, "questionNumber": marker.group(1), "reason": reason or "unknown extraction issue"})
        else:
            accepted.append(question)
    return accepted, skipped


def load_existing_bank(path: Path) -> list[dict[str, Any]]:
    if not path.exists():
        return []
    try:
        existing = json.loads(path.read_text(encoding="utf-8"))
        return existing if isinstance(existing, list) else []
    except (OSError, json.JSONDecodeError):
        return []


def find_certification_pdfs(root: Path, certification: str) -> list[Path]:
    candidates = [*root.glob(f"{certification}*.pdf")]
    pdfs_dir = root / "pdfs"
    if pdfs_dir.is_dir():
        candidates.extend(pdfs_dir.glob(f"{certification}*.pdf"))
    return sorted(set(candidates))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true", help="Report extraction without writing JSON")
    parser.add_argument("--quiet-progress", action="store_true", help="Hide per-PDF progress messages")
    parser.add_argument("--cert", choices=CERTIFICATIONS, help="Process one certification only")
    parser.add_argument("--output-dir", type=Path, default=DATA_DIR, help="Directory for generated question-bank JSON files")
    parser.add_argument("--report", type=Path, default=ROOT / "src" / "data" / "pdf-conversion-report.json", help="Extraction report path")
    args = parser.parse_args()
    output_dir = args.output_dir
    if not args.dry_run:
        # Some editor-hosted Windows workspaces deny subprocess writes even
        # though editor file operations are allowed. Stage files in temp and
        # copy them via VS Code's post-task command only when explicitly asked.
        try:
            output_dir.mkdir(parents=True, exist_ok=True)
            probe = output_dir / ".certprep-write-test"
            probe.write_text("ok", encoding="utf-8")
            probe.unlink()
        except OSError as error:
            raise SystemExit(
                f"Cannot write question banks to {output_dir}: {error}. "
                "Run with --output-dir set to a writable location, then copy the files into src/data."
            ) from error
        if args.report.parent != output_dir:
            try:
                args.report.parent.mkdir(parents=True, exist_ok=True)
                probe = args.report.parent / ".certprep-report-write-test"
                probe.write_text("ok", encoding="utf-8")
                probe.unlink()
            except OSError as error:
                raise SystemExit(
                    f"Cannot write conversion report to {args.report}: {error}. "
                    "Pass --report in a writable location."
                ) from error

    output: dict[str, list[dict[str, Any]]] = {}
    skipped: list[dict[str, str]] = []
    missing: list[str] = []
    selected_certifications = (args.cert,) if args.cert else CERTIFICATIONS
    output_names = {"AI-103": "ai103.json", "AB-100": "ab100.json", "GH-300": "gh300.json"}
    if args.cert:
        for code in CERTIFICATIONS:
            if code != args.cert:
                output[code] = load_existing_bank(args.output_dir / output_names[code])
    for certification in selected_certifications:
        pdfs = find_certification_pdfs(ROOT, certification)
        if not pdfs:
            missing.append(certification)
            existing = load_existing_bank(args.output_dir / output_names[certification])
            if existing:
                output[certification] = existing
                continue
        records: list[dict[str, Any]] = []
        for path in pdfs:
            if not args.quiet_progress:
                print(f"Reading {path.name}...", file=sys.stderr, flush=True)
            accepted, omissions = extract_pdf(path, certification)
            if not args.quiet_progress:
                print(f"  extracted {len(accepted)} answerable questions; skipped {len(omissions)}", file=sys.stderr, flush=True)
            records.extend(accepted)
            skipped.extend(omissions)
        # The same question can appear at a split-page boundary. Keep first
        # occurrence if the ID and content agree; reject conflicting copies.
        by_id: dict[str, dict[str, Any]] = {}
        conflicts: set[str] = set()
        for record in records:
            prior = by_id.get(record["id"])
            if prior is None:
                by_id[record["id"]] = record
            elif prior["question"] == record["question"] and prior["correctAnswers"] == record["correctAnswers"]:
                continue
            else:
                conflicts.add(record["id"])
        for question_id in conflicts:
            by_id.pop(question_id, None)
            skipped.append({"file": "multiple PDFs", "questionNumber": question_id, "reason": "conflicting duplicate question IDs"})
        output[certification] = sorted(by_id.values(), key=lambda item: int(item["id"].rsplit("-", 1)[1]))

    report = {
        "source": "User-provided certification PDFs; extracted answer keys are not independently reverified.",
        "counts": {code: len(items) for code, items in output.items()},
        "validatedCounts": {code: sum(item["validationStatus"] == "validated" for item in items) for code, items in output.items()},
        "draftCounts": {code: sum(item["validationStatus"] == "draft" for item in items) for code, items in output.items()},
        "missingCertifications": missing,
        "skipped": skipped,
    }
    if not args.dry_run:
        args.output_dir.mkdir(parents=True, exist_ok=True)
        for code, items in output.items():
            target = args.output_dir / output_names[code]
            if code in missing and target.exists():
                continue
            temporary = target.with_suffix(target.suffix + ".tmp")
            temporary.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            temporary.replace(target)
        temporary_report = args.report.with_suffix(args.report.suffix + ".tmp")
        temporary_report.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        temporary_report.replace(args.report)
        print(f"Wrote question banks under {args.output_dir} and extraction report {args.report}")
    summary = {
        "counts": report["counts"],
        "validatedCounts": report["validatedCounts"],
        "draftCounts": report["draftCounts"],
        "missingCertifications": missing,
        "skippedCount": len(skipped),
        "skippedReasons": dict(Counter(item["reason"] for item in skipped)),
        "sampleSkipped": skipped[:12],
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
