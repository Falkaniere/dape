// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RichText } from '@/components/rich-text';

describe('RichText', () => {
  it('draws headings, bold, lists and notes instead of the markup', () => {
    const { container } = render(<RichText text={'> Nota\n\n# Título\n\n## Parte\n\n**Forte.** Resto\nda frase\n\n- um\n- **dois**'} />);
    expect(screen.getByRole('heading', { level: 3, name: 'Título' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: 'Parte' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((i) => i.textContent)).toEqual(['um', 'dois']);
    expect(container.querySelector('blockquote')).toHaveTextContent('Nota');
    expect([...container.querySelectorAll('strong')].map((s) => s.textContent)).toEqual(['Forte.', 'dois']);
    expect(container.querySelector('p')?.textContent).toBe('Forte. Resto da frase');
  });
  it('HTML stays as plain text', () => {
    const { container } = render(<RichText text="<img src=x>" />);
    expect(container.querySelector('img')).toBeNull();
    expect(container).toHaveTextContent('<img src=x>');
  });
  it.each(['ai-terms-v1', 'privacy', 'terms'] as const)('%s shows no leftover markup', (name) => {
    const { container } = render(<RichText text={readFileSync(resolve(import.meta.dirname, `../../src/content/${name}.md`), 'utf8')} />);
    expect(container.textContent).not.toMatch(/\*\*|^#|\n#|^>|\n- /);
  });
});
