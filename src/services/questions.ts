import type { CertificationCode, Question } from '../types';
import ai103 from '../data/ai103.json';
import ab100 from '../data/ab100.json';
import gh300 from '../data/gh300.json';

export const certifications: { code: CertificationCode; title: string; accent: string }[] = [
  { code: 'AI-103', title: 'Developing AI Apps and Agents on Azure', accent: 'violet' },
  { code: 'AB-100', title: 'Agentic AI Business Solutions Architect', accent: 'blue' },
  { code: 'GH-300', title: 'GitHub Copilot', accent: 'mint' },
];
export interface ValidationIssue { index: number; id?: string; message: string }
export function validateQuestions(input: unknown, certification?: CertificationCode): { valid: Question[]; issues: ValidationIssue[] } {
  const rows: unknown[] = Array.isArray(input) ? input : [];
  const issues: ValidationIssue[] = [];
  const valid: Question[] = [];
  const ids = new Set<string>();
  const contentKeys = new Set<string>();
  rows.forEach((value, index) => {
    if (!value || typeof value !== 'object') { issues.push({ index, message: 'Question must be an object.' }); return; }
    const q = value as Partial<Question>;
    const add = (message: string) => issues.push({ index, id: q.id, message });
    let bad = false;
    if (!q.id?.trim()) { add('Missing question ID.'); bad = true; }
    else if (ids.has(q.id)) { add('Duplicate question ID.'); bad = true; }
    else ids.add(q.id);
    const contentKey = `${q.certification ?? ''}::${q.question?.trim().toLowerCase() ?? ''}`;
    if (q.question?.trim() && contentKeys.has(contentKey)) { add('Duplicate question text for this certification.'); bad = true; }
    if (q.question?.trim()) contentKeys.add(contentKey);
    if (!['AI-103', 'AB-100', 'GH-300'].includes(q.certification ?? '') || (certification && q.certification !== certification)) { add('Missing or mismatched certification code.'); bad = true; }
    if (!q.topic?.trim() || !q.question?.trim() || !q.explanation?.trim()) { add('Topic, question and explanation are required.'); bad = true; }
    if (!['single-choice', 'multiple-choice', 'case-study', 'scenario'].includes(q.type ?? '')) { add('Unsupported question type.'); bad = true; }
    if (!['Easy', 'Medium', 'Hard'].includes(q.difficulty ?? '')) { add('Difficulty must be Easy, Medium or Hard.'); bad = true; }
    if (!Array.isArray(q.options) || q.options.length < 2 || q.options.some(o => !o?.id?.trim() || !o?.text?.trim()) || new Set((q.options ?? []).map(o => o.id)).size !== (q.options ?? []).length) { add('At least two options with unique IDs and text are required.'); bad = true; }
    const optionIds = new Set((q.options ?? []).map(o => o.id));
    if (!Array.isArray(q.correctAnswers) || q.correctAnswers.length === 0 || q.correctAnswers.some(a => !optionIds.has(a))) { add('Correct answers must reference existing option IDs.'); bad = true; }
    if (Array.isArray(q.correctAnswers) && new Set(q.correctAnswers).size !== q.correctAnswers.length) { add('Correct answer IDs must be unique.'); bad = true; }
    if (q.type === 'single-choice' && q.correctAnswers?.length !== 1) { add('Single-choice questions require exactly one correct answer.'); bad = true; }
    if (q.optionExplanations !== undefined && (!q.optionExplanations || typeof q.optionExplanations !== 'object' || Object.entries(q.optionExplanations).some(([id, text]) => !optionIds.has(id) || typeof text !== 'string' || !text.trim()))) { add('Option explanations must reference existing option IDs and contain text.'); bad = true; }
    if (!q.source?.trim()) { add('A source reference is required.'); bad = true; }
    if (q.validationStatus !== 'validated') { add('Question is not marked validated.'); bad = true; }
    if (!bad) valid.push(q as Question);
  });
  return { valid, issues };
}
const bundled = [...ai103, ...ab100, ...gh300] as Question[];
export function loadQuestionBank(progressQuestions: Question[] = []): Question[] {
  const seenIds = new Set<string>();
  const seenText = new Set<string>();
  return [...bundled, ...progressQuestions].filter(question => {
    if (!question || typeof question.id !== 'string' || typeof question.question !== 'string') return false;
    const textKey = `${question.certification}::${question.question.trim().toLowerCase()}`;
    if (seenIds.has(question.id) || seenText.has(textKey)) return false;
    seenIds.add(question.id);
    seenText.add(textKey);
    return true;
  });
}
export function loadQuestions(progressQuestions: Question[] = []): Question[] {
  return validateQuestions(loadQuestionBank(progressQuestions)).valid;
}
export function getTopics(questions: Question[], code: CertificationCode): string[] {
  return [...new Set(questions.filter(q => q.certification === code).map(q => q.topic))].sort();
}
export function selectRandom<T>(items: T[], count: number, random = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; }
  return copy.slice(0, Math.min(Math.max(0, count), copy.length));
}
