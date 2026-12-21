import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(import.meta.dirname, '../../src/app/globals.css'), 'utf8');
const color = (token: string) => new RegExp(`--color-${token}:\\s*(#[0-9A-Fa-f]{6})`).exec(css)?.[1] as string;
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe('theme contrast (WCAG 1.4.11: 3:1 for controls and focus)', () => {
  it.each(['mist', 'sky', 'sky-2'])('field border against %s', (background) => {
    expect(contrast(color('field-border'), color(background))).toBeGreaterThanOrEqual(3);
  });
  it('the focus ring is plum on light surfaces and yellow on plum', () => {
    expect(css).toMatch(/--focus-ring:\s*var\(--color-plum\)/);
    expect(css).toMatch(/\.bg-plum > \*\s*\{\s*--focus-ring:\s*var\(--color-accent\)/);
    expect(contrast(color('plum'), color('sky'))).toBeGreaterThanOrEqual(3);
    expect(contrast(color('accent'), color('plum'))).toBeGreaterThanOrEqual(3);
  });
});
