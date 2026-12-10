import type { AnswerRecord, CertificationCode } from '../types';
export interface TopicStat { topic: string; certification: CertificationCode; attempts: number; correct: number; accuracy: number; missed: number }
export function topicStats(answers: AnswerRecord[]): TopicStat[] {
  const map = new Map<string, TopicStat>();
  for (const a of answers) { const key = `${a.certification}::${a.topic}`; const s = map.get(key) ?? { topic: a.topic, certification: a.certification, attempts: 0, correct: 0, accuracy: 0, missed: 0 }; s.attempts++; if (a.correct) s.correct++; else s.missed++; s.accuracy = Math.round(s.correct / s.attempts * 100); map.set(key, s); }
  return [...map.values()].sort((a, b) => a.accuracy - b.accuracy || b.missed - a.missed || b.attempts - a.attempts);
}
export function recommendations(answers: AnswerRecord[], allTopics: { certification: CertificationCode; topic: string }[] = []): TopicStat[] {
  const stats = topicStats(answers);
  const keys = new Set(stats.map(s => `${s.certification}::${s.topic}`));
  const seen = new Set<string>();
  const untried = allTopics.filter(t => {
    const key = `${t.certification}::${t.topic}`;
    if (keys.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map(t => ({ ...t, attempts: 0, correct: 0, accuracy: 0, missed: 0 }));
  return [...stats.filter(s => s.missed > 0 || s.accuracy < 80), ...untried].sort((a, b) => (b.missed - a.missed) || (a.accuracy - b.accuracy) || (a.attempts - b.attempts));
}
