export type CertificationCode = 'AI-103' | 'AB-100' | 'GH-300';
export type QuestionType = 'single-choice' | 'multiple-choice' | 'case-study' | 'scenario';
export type Difficulty = 'Easy' | 'Medium' | 'Hard';
export interface Option { id: string; text: string }
export interface Question {
  id: string; certification: CertificationCode; topic: string; difficulty: Difficulty;
  type: QuestionType; question: string; options: Option[]; correctAnswers: string[];
  explanation: string; optionExplanations?: Record<string, string>; source: string; validationStatus: 'validated' | 'draft';
}
export interface AnswerRecord { questionId: string; certification: CertificationCode; topic: string; selected: string[]; correct: boolean; at: string; mode: 'practice' | 'exam' }
export interface PracticeSession { id: string; certification: CertificationCode; date: string; score: number; total: number; questionIds: string[] }
export interface ExamRecord { id: string; certification: CertificationCode; date: string; score: number; correct: number; total: number; durationSeconds: number; answers: AnswerRecord[] }
export interface ProgressState {
  version: 1; answers: AnswerRecord[]; practiceSessions: PracticeSession[]; exams: ExamRecord[];
  bookmarks: string[]; importedQuestions: Question[]; lastActivity: string | null;
}
export interface ExamState {
  id: string; certification: CertificationCode; questionIds: string[]; order: string[];
  optionOrder: Record<string, string[]>; answers: Record<string, string[]>; flagged: string[]; startedAt: string; deadline: number;
}
