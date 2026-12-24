'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { RegistryForm } from './registry-form';

/** "Adicionar" beside the "Contas a pagar" title: opens the bill form right below it. */
export function AddBill({ send = (...a) => fetch(...a) }: { send?: typeof fetch }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)}
        className="flex h-11 items-center gap-1.5 rounded-full border-0 bg-accent px-4 text-base font-bold text-plum"
      >
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
          <path d="M12 5v14M5 12h14" />
        </svg>
        Adicionar
      </button>
      {open && <div className="basis-full"><RegistryForm type="bills" onChange={() => router.refresh()} send={send} /></div>}
    </>
  );
}
