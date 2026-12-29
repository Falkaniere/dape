import { describe, expect, it } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { detectType, isOldSpreadsheet, sourceOf } from '@/server/use-cases/documents/file-types';

const bytes = (...v: number[]) => new Uint8Array(v);

describe('detectarTipo (magic bytes)', () => {
  it('reconhece JPEG, PNG, WebP e PDF', () => {
    expect(detectType(bytes(0xff, 0xd8, 0xff, 0xe0))).toEqual({ type: 'image', mime: 'image/jpeg' });
    expect(detectType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toEqual({ type: 'image', mime: 'image/png' });
    expect(detectType(bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50))).toEqual({ type: 'image', mime: 'image/webp' });
    expect(detectType(new TextEncoder().encode('%PDF-1.7\n'))).toEqual({ type: 'pdf', mime: 'application/pdf' });
  });

  it('recognizes a spreadsheet by what is inside', () => {
    const xlsx = zipSync({ 'xl/worksheets/sheet1.xml': strToU8('<worksheet/>') });
    expect(detectType(xlsx)).toMatchObject({ type: 'spreadsheet' });
    expect(detectType(new TextEncoder().encode('Data;Valor\n01/01/2027;1,00'))).toEqual({ type: 'spreadsheet', mime: 'text/csv' });
    expect(detectType(zipSync({ 'word/document.xml': strToU8('<w/>') }))).toBeNull();
    expect(['application/pdf', 'text/csv', 'image/jpeg'].map(sourceOf)).toEqual(['pdf', 'spreadsheet', 'photo']);
  });

  it('the old Excel format is told apart, to explain what to do', () => {
    const xls = bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0);
    expect(detectType(xls)).toBeNull();
    expect(isOldSpreadsheet(xls)).toBe(true);
  });

  it('executables, scripts and empty files do not pass', () => {
    expect(detectType(bytes(0x4d, 0x5a, 0x90, 0x00))).toBeNull(); // PE/Windows
    expect(detectType(bytes(0x7f, 0x45, 0x4c, 0x46))).toBeNull(); // ELF
    expect(detectType(new TextEncoder().encode('#!/bin/sh\nrm -rf /'))).toBeNull();
    expect(detectType(new Uint8Array(0))).toBeNull();
  });

  it('a RIFF that is not WebP (e.g. WAV) does not pass', () => {
    expect(detectType(bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45))).toBeNull();
  });
});
