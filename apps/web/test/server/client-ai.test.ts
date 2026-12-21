import { describe, expect, it } from 'vitest';
import { ErrorAi } from '../../src/server/ports/client-ai';

describe('ErrorAi', () => {
  it('carries the domain code and does not leak details in the message', () => {
    const error = new ErrorAi('refusal');
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe('refusal');
    expect(error.message).toBe('error_ai:refusal');
  });
});
