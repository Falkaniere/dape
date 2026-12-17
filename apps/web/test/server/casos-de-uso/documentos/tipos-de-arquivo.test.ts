import { describe, expect, it } from 'vitest';
import { detectarTipo } from '@/server/casos-de-uso/documentos/tipos-de-arquivo';

const bytes = (...v: number[]) => new Uint8Array(v);

describe('detectarTipo (magic bytes)', () => {
  it('reconhece JPEG, PNG, WebP e PDF', () => {
    expect(detectarTipo(bytes(0xff, 0xd8, 0xff, 0xe0))).toEqual({ tipo: 'imagem', mime: 'image/jpeg' });
    expect(detectarTipo(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toEqual({ tipo: 'imagem', mime: 'image/png' });
    expect(detectarTipo(bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50))).toEqual({ tipo: 'imagem', mime: 'image/webp' });
    expect(detectarTipo(new TextEncoder().encode('%PDF-1.7\n'))).toEqual({ tipo: 'pdf', mime: 'application/pdf' });
  });

  it('executáveis, scripts e arquivos vazios não passam', () => {
    expect(detectarTipo(bytes(0x4d, 0x5a, 0x90, 0x00))).toBeNull(); // PE/Windows
    expect(detectarTipo(bytes(0x7f, 0x45, 0x4c, 0x46))).toBeNull(); // ELF
    expect(detectarTipo(new TextEncoder().encode('#!/bin/sh\nrm -rf /'))).toBeNull();
    expect(detectarTipo(new Uint8Array(0))).toBeNull();
  });

  it('RIFF que não é WebP (ex.: WAV) não passa', () => {
    expect(detectarTipo(bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45))).toBeNull();
  });
});
