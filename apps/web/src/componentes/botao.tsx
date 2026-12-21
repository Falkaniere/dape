import type { ButtonHTMLAttributes } from 'react';

/** Botão principal do design: amarelo, cantos de 12px, texto ameixa em negrito. */
export function Botao({ className = '', type = 'button', ...resto }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={`min-h-11 min-w-11 rounded-xl border-0 bg-destaque px-6 font-bold text-ameixa disabled:opacity-50 ${className}`}
      {...resto}
    />
  );
}
