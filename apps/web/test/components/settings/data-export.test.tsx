// @vitest-environment jsdom
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DataExport } from '@/components/settings/data-export';

describe('DataExport', () => {
  it.each([['Baixar tudo (JSON)', 'json'], ['Baixar lançamentos (CSV)', 'csv']])('"%s" points to the existing export route', (name, format) => {
    render(<DataExport />);
    const url = new URL((screen.getByRole('link', { name }) as HTMLAnchorElement).href, 'http://localhost');
    expect(existsSync(resolve(import.meta.dirname, '../../../src/app', `.${url.pathname}`, 'route.ts'))).toBe(true);
    expect(url.searchParams.get('format')).toBe(format);
  });
});
