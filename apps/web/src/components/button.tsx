import type { ButtonHTMLAttributes } from 'react';

/** The design's primary button: yellow, 12px corners, bold plum text. */
export function Button({ className = '', type = 'button', ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={`min-h-11 min-w-11 rounded-xl border-0 bg-highlight px-6 font-bold text-plum disabled:opacity-50 ${className}`}
      {...rest}
    />
  );
}
