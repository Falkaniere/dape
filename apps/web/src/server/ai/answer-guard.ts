import type { KeyTemplate } from './templates';

/** The prompt asks for three short sentences; a full list of bills still fits here. An essay does not. */
export const MAX_ANSWER_CHARS = 1500;

/** Things a finance answer never has: code blocks, links, HTML tags and lines of code. */
const NOT_FINANCE: readonly RegExp[] = [
  /```/,
  /https?:\/\/|\bwww\./i,
  /<\/?[a-z][a-z0-9-]*(\s[^<>]*)?\/?>/i,
  /^\s*(def|class|function|const|let|var|import|from|return|#include)\b/m,
  /^\s*(print|console\.log)\(/m,
  /^\s*select\b.+\bfrom\b/im,
  /[{}]\s*$/m,
];

/**
 * Last barrier, independent of the AI obeying the prompt: says which fixed text replaces an answer that does not
 * look like one from this app, or null when it can be shown.
 */
export function blockedAnswer(text: string): Extract<KeyTemplate, 'off_topic' | 'too_long'> | null {
  if (NOT_FINANCE.some((pattern) => pattern.test(text))) return 'off_topic';
  return text.length > MAX_ANSWER_CHARS ? 'too_long' : null;
}
