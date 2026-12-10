import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Question } from '../types';
import {
  DEFAULT_COPILOT_AGENT_URL,
  copyPromptToClipboard,
  generateClarificationPrompt,
  generateExplanationPrompt,
  generateSummaryPrompt,
  getCopilotAgentUrl,
  openCopilotAgent,
} from './copilotService';
import { CopilotActions } from '../components/CopilotActions';

const sampleQuestion: Question = {
  id: 'AI103-042',
  certification: 'AI-103',
  topic: 'Azure AI Foundry Agents',
  difficulty: 'Medium',
  type: 'single-choice',
  question: 'Which feature enables an agent to ground answers in private enterprise files?',
  options: [
    { id: 'A', text: 'Azure AI Search vector index' },
    { id: 'B', text: 'Static CSS stylesheet' },
  ],
  correctAnswers: ['A'],
  explanation: 'Azure AI Search retrieves grounded passages from enterprise documents.',
  source: 'Verified source',
  validationStatus: 'validated',
};

describe('copilotService', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('uses the published Microsoft Teams agent URL by default', () => {
    expect(getCopilotAgentUrl()).toBe(DEFAULT_COPILOT_AGENT_URL);
    expect(DEFAULT_COPILOT_AGENT_URL).toBe(
      'https://teams.microsoft.com/l/app/?titleId=T_a796740b-15c5-7742-a7ed-b461deec49dd',
    );
  });

  it('includes the correct answer in explanation prompts only after submission', () => {
    const beforeSubmit = generateExplanationPrompt({
      certification: 'AI-103',
      question: sampleQuestion.question,
      selectedAnswer: ['B'],
      correctAnswer: ['A'],
      topic: sampleQuestion.topic,
      isSubmitted: false,
      options: sampleQuestion.options,
    });
    expect(beforeSubmit).not.toContain('Correct answer:');
    expect(beforeSubmit).not.toContain('Azure AI Search vector index');

    const afterSubmit = generateExplanationPrompt({
      certification: 'AI-103',
      question: sampleQuestion.question,
      selectedAnswer: ['B'],
      correctAnswer: ['A'],
      topic: sampleQuestion.topic,
      isSubmitted: true,
      options: sampleQuestion.options,
    });
    expect(afterSubmit).toContain("I'm preparing for AI-103.");
    expect(afterSubmit).toContain(sampleQuestion.question);
    expect(afterSubmit).toContain('B. Static CSS stylesheet');
    expect(afterSubmit).toContain('Correct answer:\nA. Azure AI Search vector index');
    expect(afterSubmit).toContain('Topic:\nAzure AI Foundry Agents');
    expect(afterSubmit).toContain('Explain why the correct answer is appropriate.');
  });

  it('generates structured summary and clarification prompts', () => {
    const summary = generateSummaryPrompt({ certification: 'AB-100', topic: 'Agent orchestration' });
    expect(summary).toContain("I'm preparing for AB-100.");
    expect(summary).toContain('Agent orchestration');
    expect(summary).toContain('4. Common examination mistakes.');

    const clarify = generateClarificationPrompt({ certification: 'GH-300', subject: 'Copilot Workspace' });
    expect(clarify).toContain("I'm preparing for GH-300.");
    expect(clarify).toContain('Copilot Workspace');
    expect(clarify).toContain('Avoid unnecessary technical jargon.');
  });

  it('copies prompts safely and opens only https Copilot URLs', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    expect(await copyPromptToClipboard('hello')).toBe(true);
    expect(writeText).toHaveBeenCalledWith('hello');

    const openSpy = vi.spyOn(window, 'open').mockReturnValue({} as Window);
    expect(openCopilotAgent()).toBe(true);
    expect(openSpy).toHaveBeenCalledWith(DEFAULT_COPILOT_AGENT_URL, '_blank', 'noopener,noreferrer');
    expect(openCopilotAgent('javascript:alert(1)')).toBe(false);
  });
});

describe('CopilotActions component', () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('hides Explain with Copilot before submission so no answer key is exposed', () => {
    render(
      <CopilotActions
        certification="AI-103"
        topic={sampleQuestion.topic}
        question={sampleQuestion}
        selectedAnswer={['B']}
        isSubmitted={false}
      />,
    );
    expect(screen.queryByRole('button', { name: /Explain with Copilot/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Summarize Topic/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Clarify Concept/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ask Copilot/i })).toBeInTheDocument();
  });

  it('copies the prompt, opens Teams, and shows notification for Explain, Summarize, and Clarify', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const openSpy = vi.spyOn(window, 'open').mockReturnValue({} as Window);

    render(
      <CopilotActions
        certification="AI-103"
        topic={sampleQuestion.topic}
        question={sampleQuestion}
        selectedAnswer={['B']}
        isSubmitted={true}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Explain with Copilot/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText.mock.calls[0][0]).toContain('Correct answer:\nA. Azure AI Search vector index');
    expect(openSpy).toHaveBeenCalledWith(DEFAULT_COPILOT_AGENT_URL, '_blank', 'noopener,noreferrer');
    expect(screen.getByRole('status')).toHaveTextContent('Your request has been copied.');

    await user.click(screen.getByRole('button', { name: /Summarize Topic/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
    expect(writeText.mock.calls[1][0]).toContain('Summarize the following topic:\n\nAzure AI Foundry Agents');

    await user.click(screen.getByRole('button', { name: /Clarify Concept/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(3));
    expect(writeText.mock.calls[2][0]).toContain('I need help understanding:');
  });

  it('opens a manual Copy and Open Copilot dialog when clipboard access fails', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockRejectedValue(new Error('Clipboard denied'));
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const openSpy = vi.spyOn(window, 'open').mockReturnValue({} as Window);

    render(
      <CopilotActions
        certification="GH-300"
        topic="GitHub Copilot Chat"
        question={{ ...sampleQuestion, certification: 'GH-300', topic: 'GitHub Copilot Chat' }}
        selectedAnswer={['A']}
        isSubmitted={true}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Summarize Topic/i }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Prepared Copilot prompt/i })).toHaveValue(
      generateSummaryPrompt({ certification: 'GH-300', topic: 'GitHub Copilot Chat' }),
    );
    expect(screen.getByRole('button', { name: /^Copy$/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Open Copilot/i }));
    expect(openSpy).toHaveBeenCalledWith(DEFAULT_COPILOT_AGENT_URL, '_blank', 'noopener,noreferrer');
  });
});
