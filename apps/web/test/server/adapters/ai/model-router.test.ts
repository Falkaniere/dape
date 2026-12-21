import { describe, expect, it } from 'vitest';
import { routeModel } from '../../../../src/server/adapters/ai/model-router';

describe('routeModel', () => {
  it('text → Haiku, low effort, 30 s, no fallback', () => {
    expect(routeModel('text')).toEqual({
      model: 'claude-haiku-5-5',
      effort: 'low',
      timeoutMs: 30_000,
      useFallback: false,
    });
  });

  it('attachment → Sonnet, medium effort, 120 s, with default fallback', () => {
    expect(routeModel('attachment')).toEqual({
      model: 'claude-sonnet-5-5',
      effort: 'medium',
      timeoutMs: 120_000,
      useFallback: true,
    });
  });

  it('effort is configurable per route', () => {
    expect(routeModel('text', { text: 'medium' }).effort).toBe('medium');
    expect(routeModel('attachment', { text: 'high' }).effort).toBe('medium');
  });
});
