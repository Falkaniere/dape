import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { invalidBody } from '@/server/use-cases/spending/invalid-body';

const errorOf = (value: unknown) => z.strictObject({ category: z.string() }).safeParse(value).error as z.ZodError;

describe('invalidBody', () => {
  it.each([[{ category: 1 }, 'category'], [{ category: 'a', extra: 1 }, 'extra'], [null, 'body']])('%j names the field %s', (value, field) => {
    expect(invalidBody(errorOf(value))).toEqual({ status: 422, body: { error: { field, message: `Confira o campo "${field}".` } } });
  });
});
