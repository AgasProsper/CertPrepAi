import type { ProgressState } from '../types';
import { validateQuestions } from './questions';
export const STORAGE_KEY = 'certprep-ai-progress-v1';
export const emptyProgress = (): ProgressState => ({ version: 1, answers: [], practiceSessions: [], exams: [], bookmarks: [], importedQuestions: [], lastActivity: null });
export function readProgress(storage: Storage = localStorage): ProgressState {
  try { const parsed = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null'); return validateProgress(parsed) ? parsed : emptyProgress(); } catch { return emptyProgress(); }
}
export function writeProgress(progress: ProgressState, storage: Storage = localStorage): void { storage.setItem(STORAGE_KEY, JSON.stringify(progress)); }
export function validateProgress(value: unknown): value is ProgressState {
  if (!value || typeof value !== 'object') return false;
  const p = value as Partial<ProgressState>;
  if (p.version !== 1 || !Array.isArray(p.answers) || !Array.isArray(p.practiceSessions) || !Array.isArray(p.exams) || !Array.isArray(p.bookmarks) || !Array.isArray(p.importedQuestions) || !(p.lastActivity === null || typeof p.lastActivity === 'string')) return false;
  const validCode = (code: unknown) => code === 'AI-103' || code === 'AB-100' || code === 'GH-300';
  const validAnswer = (answer: unknown) => {
    if (!answer || typeof answer !== 'object') return false;
    const a = answer as Record<string, unknown>;
    return typeof a.questionId === 'string' && validCode(a.certification) && typeof a.topic === 'string' && Array.isArray(a.selected) && a.selected.every(x => typeof x === 'string') && typeof a.correct === 'boolean' && typeof a.at === 'string' && (a.mode === 'practice' || a.mode === 'exam');
  };
  if (!p.answers.every(validAnswer)) return false;
  if (!p.bookmarks.every(item => typeof item === 'string')) return false;
  if (!p.practiceSessions.every(item => {
    if (!item || typeof item !== 'object') return false;
    const s = item as unknown as Record<string, unknown>;
    return typeof s.id === 'string' && validCode(s.certification) && typeof s.date === 'string' && typeof s.score === 'number' && s.score >= 0 && s.score <= 100 && Number.isInteger(s.total) && Number(s.total) > 0 && Array.isArray(s.questionIds) && s.questionIds.length === s.total && s.questionIds.every(id => typeof id === 'string');
  })) return false;
  if (!p.exams.every(item => {
    if (!item || typeof item !== 'object') return false;
    const e = item as unknown as Record<string, unknown>;
    return typeof e.id === 'string' && validCode(e.certification) && typeof e.date === 'string' && typeof e.score === 'number' && e.score >= 0 && e.score <= 100 && Number.isInteger(e.correct) && Number(e.correct) >= 0 && Number.isInteger(e.total) && Number(e.total) > 0 && Number(e.correct) <= Number(e.total) && typeof e.durationSeconds === 'number' && e.durationSeconds >= 0 && Array.isArray(e.answers) && e.answers.length === e.total && e.answers.every(validAnswer);
  })) return false;
  const importedShapeValid = p.importedQuestions.every(item => {
    if (!item || typeof item !== 'object') return false;
    const q = item as unknown as Record<string, unknown>;
    const options = Array.isArray(q.options) ? q.options as unknown[] : [];
    const correctAnswers = Array.isArray(q.correctAnswers) ? q.correctAnswers : [];
    const optionIds = new Set(options.map(option => (option as Record<string, unknown>)?.id));
    const optionExplanationsValid = q.optionExplanations === undefined || (!!q.optionExplanations && typeof q.optionExplanations === 'object' && Object.entries(q.optionExplanations as Record<string, unknown>).every(([id, text]) => optionIds.has(id) && typeof text === 'string'));
    return typeof q.id === 'string' && validCode(q.certification) && typeof q.topic === 'string' && ['Easy', 'Medium', 'Hard'].includes(String(q.difficulty)) && ['single-choice', 'multiple-choice', 'case-study', 'scenario'].includes(String(q.type)) && typeof q.question === 'string' && options.length >= 2 && options.every(option => !!option && typeof option === 'object' && typeof (option as Record<string, unknown>).id === 'string' && typeof (option as Record<string, unknown>).text === 'string') && correctAnswers.length > 0 && correctAnswers.every(id => typeof id === 'string' && optionIds.has(id)) && optionExplanationsValid && typeof q.explanation === 'string' && typeof q.source === 'string' && q.validationStatus === 'validated';
  });
  return importedShapeValid && validateQuestions(p.importedQuestions).valid.length === p.importedQuestions.length;
}
export function exportProgress(progress: ProgressState): string { return JSON.stringify({ app: 'CertPrep AI', exportedAt: new Date().toISOString(), progress }, null, 2); }
export function parseProgressImport(text: string): ProgressState {
  const parsed: unknown = JSON.parse(text);
  const candidate = parsed && typeof parsed === 'object' && 'progress' in parsed ? (parsed as { progress: unknown }).progress : parsed;
  if (!validateProgress(candidate)) throw new Error('Invalid CertPrep AI progress file.');
  return candidate;
}
