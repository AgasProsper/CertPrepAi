import unittest

from convert_pdfs import answer_ids, parse_block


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


if __name__ == "__main__":
    unittest.main()
