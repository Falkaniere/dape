import { describe, expect, it } from 'vitest';
import { readContent } from '@/server/content/read-content';
import { join } from 'node:path';

const base = join(__dirname, '../../src/content');

describe('readContent', () => {
  const terms = readContent('ai-terms-v2', base);
  it('brings the AI terms in plain language', () => {
    expect(terms).toContain('Como a IA do dápé usa os seus dados');
  });
  it('says the text goes through the Anthropic API (US) and that it does not train models without permission', () => {
    expect(terms).toContain('Anthropic');
    expect(terms).toContain('Estados Unidos');
    expect(terms).toContain('não é usado para treinar modelos');
  });
  it('lists the retention periods (90 days, 48 hours, 7 days)', () => {
    expect(terms).toMatch(/90 dias/);
    expect(terms).toMatch(/48 horas/);
    expect(terms).toMatch(/7 dias/);
  });
  it('warns not to send a bank password, card number or CPF', () => {
    expect(terms).toContain('senha de banco, número de cartão ou CPF');
  });
  it.each(['ai-terms-v2', 'privacy', 'terms'] as const)('shows %s as a final text, without draft marks', (name) => {
    expect(readContent(name, base)).not.toMatch(/rascunho|revisão humana|a preencher|🔶/i);
  });
  it.each(['ai-terms-v2', 'privacy'] as const)('%s says everything that goes to the AI and how long Anthropic keeps it', (name) => {
    const text = readContent(name, base);
    expect(text).toMatch(/nomes das suas contas e cartões/);
    expect(text).toMatch(/saldo/);
    expect(text).toMatch(/últimas mensagens/);
    expect(text).toMatch(/30 dias/);
    expect(text).toMatch(/2 anos/);
  });
  it('the policy brings the contact, the suppliers and who can technically read the data', () => {
    const privacy = readContent('privacy', base);
    expect(privacy).toContain('jfsdever@gmail.com');
    for (const supplier of ['Supabase', 'Vercel', 'Resend', 'Anthropic']) expect(privacy).toContain(supplier);
    expect(privacy).toMatch(/não é de ponta a ponta/);
  });
  it('does not promise to delete what was read from a document or a proposal, which stays until the account is deleted', () => {
    expect(terms).toMatch(/perdem a validade em 7 dias/);
    expect(terms).toMatch(/o que foi lido/);
    expect(readContent('privacy', base)).toMatch(/o que foi lido/);
  });
  it('both say where to withdraw the acceptance', () => {
    expect(terms).toMatch(/em Ajustes/);
    expect(readContent('privacy', base)).toMatch(/retirar o aceite/);
  });
});
