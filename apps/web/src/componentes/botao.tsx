import type { ButtonHTMLAttributes } from 'react';

export function Botao({ className = '', type = 'button', ...resto }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={`min-h-11 min-w-11 rounded-full bg-[var(--cor-destaque)] px-6 font-bold text-[var(--cor-texto)] disabled:opacity-50 ${className}`}
      {...resto}
    />
  );
}
