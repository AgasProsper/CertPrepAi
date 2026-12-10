import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import convert_pdfs
from convert_pdfs import answer_ids, find_certification_pdfs, parse_block


class QuestionPdfConversionTests(unittest.TestCase):
    def test_extracts_valid_single_choice_record(self):
        block = """Topic 1Question #8 (Topic: Topic 1, AI governance)
A company needs an approach.
A. Option one
B. Option two
Correct Answer: B Community vote currently supports Answer B
"""
        question, error = parse_block("AI-103", "8", block, "source.pdf")
        self.assertIsNone(error)
        self.assertIsNotNone(question)
        self.assertEqual(question["id"], "AI103-008")
        self.assertEqual(question["topic"], "AI governance")
        self.assertEqual(question["correctAnswers"], ["B"])
        self.assertEqual(question["options"][1]["text"], "Option two")
        self.assertEqual(question["type"], "scenario")

    def test_extracts_multiple_answer_key_without_vote_letters(self):
        block = """Topic 2Question #14 (Topic: Topic 2, Copilot)
Select all that apply.
A. First
B. Second
C. Third
Correct Answer: A, C Community vote distribution
B 10%
"""
        question, error = parse_block("GH-300", "14", block, "source.pdf")
        self.assertIsNone(error)
        self.assertEqual(question["correctAnswers"], ["A", "C"])
        self.assertEqual(question["type"], "multiple-choice")

    def test_skips_image_only_or_missing_answer_key(self):
        block = """Topic 1Question #1 (Topic: Topic 1, AI governance)
HOTSPOT
Which option is correct?
Correct Answer:
"""
        question, error = parse_block("AB-100", "1", block, "source.pdf")
        self.assertIsNone(error)
        self.assertIsNotNone(question)
        self.assertEqual(question["validationStatus"], "draft")
        self.assertEqual(question["correctAnswers"], [])
        self.assertIn("no extractable text answer key", question["explanation"])

    def test_retains_question_with_options_but_no_answer_key_as_draft(self):
        block = """Topic 1Question #9 (Topic: Topic 1, AI governance)
What should the team do?
A. First option
B. Second option
"""
        question, error = parse_block("AB-100", "9", block, "source.pdf")
        self.assertIsNone(error)
        self.assertEqual(question["validationStatus"], "draft")
        self.assertEqual(len(question["options"]), 2)
        self.assertEqual(question["correctAnswers"], [])

    def test_answer_key_parser_stops_before_vote_text(self):
        self.assertEqual(answer_ids("Correct Answer: C Community vote currently supports Answer A"), ["C"])

    def test_answer_key_parser_handles_concatenated_letters_and_blank_newline(self):
        self.assertEqual(answer_ids("Correct Answer: AB Community vote currently supports Answer AB"), ["A", "B"])
        self.assertEqual(answer_ids("Correct Answer: AEF"), ["A", "E", "F"])
        self.assertEqual(answer_ids("Correct Answer:\n12/4/26, 5:43 AM AB-100"), [])

    def test_find_certification_pdfs_checks_root_and_pdfs_dir(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "AI-103 root.pdf").write_bytes(b"")
            (root / "pdfs").mkdir()
            (root / "pdfs" / "AI-103 part1.pdf").write_bytes(b"")
            found = find_certification_pdfs(root, "AI-103")
            self.assertEqual(sorted(p.name for p in found), ["AI-103 part1.pdf", "AI-103 root.pdf"])

    def test_main_preserves_existing_banks_when_pdfs_are_absent(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            data_dir = root / "src" / "data"
            data_dir.mkdir(parents=True)
            existing = [{"id": "AI103-001", "validationStatus": "validated"}]
            (data_dir / "ai103.json").write_text(json.dumps(existing), encoding="utf-8")
            report_path = data_dir / "pdf-conversion-report.json"
            with mock.patch.object(convert_pdfs, "ROOT", root), \
                 mock.patch.object(sys, "argv", ["convert_pdfs.py", "--output-dir", str(data_dir), "--report", str(report_path)]):
                self.assertEqual(convert_pdfs.main(), 0)
            self.assertEqual(json.loads((data_dir / "ai103.json").read_text(encoding="utf-8")), existing)
            self.assertEqual(json.loads((data_dir / "ab100.json").read_text(encoding="utf-8")), [])
            report = json.loads(report_path.read_text(encoding="utf-8"))
            self.assertEqual(report["counts"]["AI-103"], 1)
            self.assertEqual(report["validatedCounts"]["AI-103"], 1)


if __name__ == "__main__":
    unittest.main()
