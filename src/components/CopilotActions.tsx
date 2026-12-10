import { useEffect, useRef, useState } from 'react';
import { BookOpen, Check, Copy, ExternalLink, Lightbulb, MessageCircle, Sparkles, X } from 'lucide-react';
import type { CertificationCode, Question } from '../types';
import {
  copyPromptToClipboard,
  generateClarificationPrompt,
  generateExplanationPrompt,
  generateSummaryPrompt,
  openCopilotAgent,
} from '../services/copilotService';

export type CopilotActionType = 'explain' | 'summarize' | 'clarify' | 'ask';

export interface CopilotActionsProps {
  certification: CertificationCode;
  topic: string;
  question?: Question;
  selectedAnswer?: string[];
  isSubmitted?: boolean;
  accuracy?: number;
  attempts?: number;
  askPrompt?: string;
  actions?: CopilotActionType[];
  className?: string;
}

export const COPIED_NOTIFICATION_TEXT = 'Your request has been copied.\nPaste it into Copilot to continue.';

export function CopilotActions({
  certification,
  topic,
  question,
  selectedAnswer = [],
  isSubmitted = false,
  accuracy,
  attempts,
  askPrompt,
  actions = ['explain', 'summarize', 'clarify', 'ask'],
  className = '',
}: CopilotActionsProps) {
  const [notice, setNotice] = useState(false);
  const [fallbackPrompt, setFallbackPrompt] = useState<string | null>(null);
  const [manualCopied, setManualCopied] = useState(false);
  const timerRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const showCopiedNotice = () => {
    setNotice(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setNotice(false), 5000);
  };

  const buildAskPrompt = () => {
    if (askPrompt?.trim()) return askPrompt.trim();
    if (question && isSubmitted) {
      return [
        `I'm preparing for ${certification}.`,
        '',
        `I have a follow-up question about ${topic}:`,
        question.question.trim(),
      ].join('\n');
    }
    const statsLine = attempts !== undefined
      ? `\n\nMy recorded local performance for this topic is ${accuracy ?? 0}% accuracy across ${attempts} attempts.`
      : '';
    return `I'm preparing for ${certification} and need study guidance on ${topic}.${statsLine}`;
  };

  const buildPromptForAction = (action: CopilotActionType): string | null => {
    if (action === 'explain') {
      if (!question || !isSubmitted) return null;
      return generateExplanationPrompt({
        certification,
        question: question.question,
        selectedAnswer,
        correctAnswer: question.correctAnswers,
        topic: question.topic || topic,
        isSubmitted: true,
        options: question.options,
      });
    }
    if (action === 'summarize') {
      return generateSummaryPrompt({ certification, topic: question?.topic || topic });
    }
    if (action === 'clarify') {
      const subject = question ? `${question.topic || topic}\n${question.question}` : topic;
      return generateClarificationPrompt({ certification, subject });
    }
    return buildAskPrompt();
  };

  const handleAction = async (action: CopilotActionType) => {
    const prompt = buildPromptForAction(action);
    if (!prompt) return;
    const copied = await copyPromptToClipboard(prompt);
    if (copied) {
      openCopilotAgent();
      showCopiedNotice();
      return;
    }
    setManualCopied(false);
    setFallbackPrompt(prompt);
  };

  const handleManualCopy = async () => {
    if (!fallbackPrompt) return;
    let copied = await copyPromptToClipboard(fallbackPrompt);
    if (!copied && textareaRef.current) {
      textareaRef.current.focus();
      textareaRef.current.select();
      try {
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setManualCopied(true);
      showCopiedNotice();
    }
  };

  const canExplain = Boolean(question && isSubmitted) && actions.includes('explain');

  return (
    <>
      <div className={`context-actions ${className}`.trim()}>
        {canExplain && (
          <button type="button" className="button button-soft" onClick={() => void handleAction('explain')}>
            <Sparkles size={15} /> Explain with Copilot
          </button>
        )}
        {actions.includes('summarize') && (
          <button type="button" className="tool-button" onClick={() => void handleAction('summarize')}>
            <BookOpen size={14} /> Summarize Topic
          </button>
        )}
        {actions.includes('clarify') && (
          <button type="button" className="tool-button" onClick={() => void handleAction('clarify')}>
            <Lightbulb size={14} /> Clarify Concept
          </button>
        )}
        {actions.includes('ask') && (
          <button type="button" className="tool-button" onClick={() => void handleAction('ask')}>
            <MessageCircle size={14} /> Ask Copilot
          </button>
        )}
      </div>

      {notice && (
        <div className="copilot-toast" role="status" aria-live="polite">
          <Check size={16} />
          <span>{COPIED_NOTIFICATION_TEXT}</span>
          <button type="button" className="copilot-toast-close" onClick={() => setNotice(false)} aria-label="Dismiss notification">
            <X size={14} />
          </button>
        </div>
      )}

      {fallbackPrompt !== null && (
        <CopilotPromptDialog
          prompt={fallbackPrompt}
          manualCopied={manualCopied}
          textareaRef={textareaRef}
          onCopy={() => void handleManualCopy()}
          onOpen={() => openCopilotAgent()}
          onClose={() => setFallbackPrompt(null)}
        />
      )}
    </>
  );
}

export function CopilotPromptDialog({
  prompt,
  manualCopied = false,
  textareaRef,
  onCopy,
  onOpen,
  onClose,
}: {
  prompt: string;
  manualCopied?: boolean;
  textareaRef?: React.RefObject<HTMLTextAreaElement>;
  onCopy: () => void;
  onOpen: () => void;
  onClose: () => void;
}) {
  return (
    <div className="copilot-dialog-backdrop" role="presentation">
      <div className="copilot-dialog" role="dialog" aria-modal="true" aria-labelledby="copilot-fallback-title">
        <div className="copilot-dialog-header">
          <div>
            <h3 id="copilot-fallback-title">Copy prompt for Copilot</h3>
            <p>Clipboard access was unavailable. Copy the prepared prompt below, then open Copilot in Teams.</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close dialog">
            <X size={16} />
          </button>
        </div>
        <textarea
          ref={textareaRef}
          className="copilot-dialog-textarea"
          readOnly
          value={prompt}
          rows={10}
          aria-label="Prepared Copilot prompt"
        />
        <div className="copilot-dialog-actions">
          <button type="button" className="button button-outline" onClick={onCopy}>
            {manualCopied ? <Check size={15} /> : <Copy size={15} />}
            {manualCopied ? 'Copied' : 'Copy'}
          </button>
          <button type="button" className="button button-primary" onClick={onOpen}>
            <ExternalLink size={15} /> Open Copilot
          </button>
        </div>
      </div>
    </div>
  );
}
