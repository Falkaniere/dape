import { describe, expect, it } from 'vitest';
import { TEMPLATES, templateForNumberWithoutSource } from '@/server/ai/templates';

describe('templates', () => {
  it('no template contains a digit: a number never comes from fixed text', () => {
    for (const text of Object.values(TEMPLATES)) expect(text).not.toMatch(/\d/);
  });

  it('when the verifier fails, offers the calculation by the app and does not repeat the AI\'s number', () => {
    const text = templateForNumberWithoutSource();
    expect(text).toMatch(/Projeção|calcul/i);
    expect(text).not.toMatch(/\d/);
  });

  it('AI unavailability leads to the manual form', () => {
    expect(TEMPLATES.ai_unavailable).toMatch(/formulário/);
  });
});
