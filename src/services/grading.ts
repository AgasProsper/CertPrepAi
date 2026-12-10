import type { Question } from '../types';
export function gradeAnswer(question: Pick<Question, 'correctAnswers'>, selected: string[]): boolean {
  const expected = [...question.correctAnswers].sort();
  const actual = [...new Set(selected)].sort();
  return expected.length === actual.length && expected.every((answer, i) => answer === actual[i]);
}
export function percentage(correct: number, total: number): number { return total ? Math.round((correct / total) * 100) : 0; }
