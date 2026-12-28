import type { ReactNode } from 'react';

function Icon({ size = 22, className = '', children }: { size?: number; className?: string; children: ReactNode }) {
  return (
    <svg
      aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"
      strokeLinecap="round" strokeLinejoin="round" className={`flex-none ${className}`}
    >
      {children}
    </svg>
  );
}

export const CheckIcon = () => <Icon className="text-green"><path d="m5 13 4 4L19 7" /></Icon>;
export const EmptyIcon = () => <Icon><circle cx="12" cy="12" r="8" /></Icon>;
export const WarningIcon = () => <Icon><path d="M12 4 2.5 20h19zM12 10v4M12 17v.01" /></Icon>;
export const PlusIcon = () => <Icon><path d="M12 5v14M5 12h14" /></Icon>;
export const ChevronIcon = ({ className }: { className?: string }) => <Icon size={20} {...(className !== undefined && { className })}><path d="m6 9 6 6 6-6" /></Icon>;
