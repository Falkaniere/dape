import { describe, expect, it } from 'vitest';
import { AiError } from '../../src/server/ports/ai-client';

describe('ErroIa', () => {
  it('carries the domain code and does not leak details in the message', () => {
    const error = new AiError('refusal');
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe('refusal');
    expect(error.message).toBe('ai_error:refusal');
  });
});
