import type { ExamState, Question } from '../types';
import { selectRandom } from './questions';
export function newId(): string { return globalThis.crypto?.randomUUID?.() ?? `certprep-${Date.now()}-${Math.random().toString(36).slice(2)}`; }
export function createExam(questions: Question[], count: number, durationMinutes: number, now = Date.now(), random = Math.random): ExamState {
  const unique = [...new Map(questions.map(question => [question.id, question])).values()];
  const chosen = selectRandom(unique, count, random);
  if (!chosen.length) throw new Error('No validated questions are available for this examination.');
  const order = selectRandom(chosen, chosen.length, random).map(q => q.id);
  const optionOrder = Object.fromEntries(chosen.map(question => [question.id, selectRandom(question.options, question.options.length, random).map(option => option.id)]));
  return { id: newId(), certification: chosen[0].certification, questionIds: chosen.map(q => q.id), order, optionOrder, answers: {}, flagged: [], startedAt: new Date(now).toISOString(), deadline: now + durationMinutes * 60_000 };
}
export function remainingSeconds(deadline: number, now = Date.now()): number { return Math.max(0, Math.ceil((deadline - now) / 1000)); }
export function shouldAutoSubmit(deadline: number, now = Date.now()): boolean { return now >= deadline; }
