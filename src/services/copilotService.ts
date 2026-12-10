import type { CertificationCode, Option } from '../types';

export const DEFAULT_COPILOT_AGENT_URL =
  'https://teams.microsoft.com/l/app/?titleId=T_a796740b-15c5-7742-a7ed-b461deec49dd';

export const COPILOT_URL_STORAGE_KEY = 'certprep-copilot-url';

export interface ExplanationPromptInput {
  certification: CertificationCode;
  question: string;
  selectedAnswer: string | string[];
  correctAnswer?: string | string[];
  topic: string;
  isSubmitted?: boolean;
  options?: Option[];
}

export interface SummaryPromptInput {
  certification: CertificationCode;
  topic: string;
}

export interface ClarificationPromptInput {
  certification: CertificationCode;
  subject: string;
}

function formatAnswerSelection(
  answer: string | string[] | undefined,
  options?: Option[],
  fallback = 'None selected',
): string {
  if (!answer) return fallback;
  const values = Array.isArray(answer) ? answer : [answer];
  const cleaned = values.map(item => item.trim()).filter(Boolean);
  if (!cleaned.length) return fallback;
  if (!options?.length) return cleaned.join(', ');
  return cleaned
    .map(id => {
      const match = options.find(option => option.id === id);
      return match ? `${match.id}. ${match.text}` : id;
    })
    .join('\n');
}

export function isSafeHttpsUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getCopilotAgentUrl(): string {
  let stored = '';
  try {
    stored = typeof localStorage !== 'undefined' ? (localStorage.getItem(COPILOT_URL_STORAGE_KEY) ?? '') : '';
  } catch {
    stored = '';
  }
  const configured = stored.trim() || String(import.meta.env.VITE_COPILOT_STUDIO_URL ?? '').trim();
  if (configured && isSafeHttpsUrl(configured)) return configured;
  return DEFAULT_COPILOT_AGENT_URL;
}

/**
 * Generates a structured explanation prompt.
 * Never includes the correct answer unless `isSubmitted` is true.
 */
export function generateExplanationPrompt({
  certification,
  question,
  selectedAnswer,
  correctAnswer,
  topic,
  isSubmitted = false,
  options,
}: ExplanationPromptInput): string {
  const formattedSelected = formatAnswerSelection(selectedAnswer, options);
  const formattedCorrect = isSubmitted
    ? formatAnswerSelection(correctAnswer, options, 'Not available')
    : null;

  const lines = [
    `I'm preparing for ${certification}.`,
    '',
    'Question:',
    question.trim(),
    '',
    'My selected answer:',
    formattedSelected,
  ];

  if (formattedCorrect !== null) {
    lines.push('', 'Correct answer:', formattedCorrect);
  }

  lines.push(
    '',
    'Topic:',
    topic.trim(),
    '',
    'Explain why the correct answer is appropriate.',
    'Explain why my selected answer is incorrect,',
    'if applicable.',
    '',
    'Use a practical Microsoft technology example.',
    '',
    'Keep the explanation clear and concise.',
  );

  return lines.join('\n');
}

/** Generates a structured topic summary prompt for Copilot. */
export function generateSummaryPrompt({ certification, topic }: SummaryPromptInput): string {
  return [
    `I'm preparing for ${certification}.`,
    '',
    'Summarize the following topic:',
    '',
    topic.trim(),
    '',
    'Include:',
    '1. Key concepts.',
    '2. Important technical distinctions.',
    '3. Practical Microsoft technology examples.',
    '4. Common examination mistakes.',
    '5. Important points to remember.',
    '',
    'Keep the summary concise and structured.',
  ].join('\n');
}

/** Generates a plain-language clarification prompt for Copilot. */
export function generateClarificationPrompt({ certification, subject }: ClarificationPromptInput): string {
  return [
    `I'm preparing for ${certification}.`,
    '',
    'I need help understanding:',
    '',
    subject.trim(),
    '',
    'Explain this concept in simple language.',
    '',
    'Use a real-world example.',
    '',
    'Explain when and why the technology is used.',
    '',
    'Avoid unnecessary technical jargon.',
  ].join('\n');
}

/** Copies the prepared prompt to the browser clipboard. Returns false on failure. */
export async function copyPromptToClipboard(prompt: string): Promise<boolean> {
  if (!prompt || typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
    return false;
  }
  try {
    await navigator.clipboard.writeText(prompt);
    return true;
  } catch {
    return false;
  }
}

/** Opens the published Microsoft Teams Copilot agent in a new tab/window. */
export function openCopilotAgent(url?: string): boolean {
  const targetUrl = (url ?? getCopilotAgentUrl()).trim();
  if (!isSafeHttpsUrl(targetUrl) || typeof window === 'undefined') {
    return false;
  }
  const opened = window.open(targetUrl, '_blank', 'noopener,noreferrer');
  return opened !== null;
}
