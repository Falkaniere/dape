import { describe, expect, it } from 'vitest';
import { parseContent } from '@/server/content/parse-content';
import { join } from 'node:path';

const base = join(__dirname, '../../src/content');

describe('parseContent', () => {
  const terms = parseContent('terms-ai-v1', base);
  it('brings the AI terms in plain language', () => {
    expect(terms).toContain('Como a IA do dápé usa os seus dados');
  });
  it('says the text goes through the Anthropic API (USA) and that it does not train models without permission', () => {
    expect(terms).toContain('Anthropic');
    expect(terms).toContain('Estados Unidos');
    expect(terms).toContain('não é usado para treinar modelos');
  });
  it('lists the retention periods (90 days, 24 hours, 7 days)', () => {
    expect(terms).toMatch(/90 dias/);
    expect(terms).toMatch(/24 horas/);
    expect(terms).toMatch(/7 dias/);
  });
  it('warns not to send a bank password, card number or CPF', () => {
    expect(terms).toContain('senha de banco, número de cartão ou CPF');
  });
  it('marks the pending item to confirm Anthropic\'s retention', () => {
    expect(terms).toContain('revisão humana pendente');
  });
});
