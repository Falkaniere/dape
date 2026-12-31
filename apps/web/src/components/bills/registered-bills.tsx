'use client';

import { useState } from 'react';
import type { RegisteredBill } from '@/server/use-cases/bills/get-bills';
import { Sheet } from '../sheet';
import { BUTTON_CONTORNO } from '../styles';
import { EditBillForm } from './edit-bill-form';
import { Folded } from './folded';

/** The bills the user registered, each with "Editar". */
export function RegisteredBills({ bills, onChange, send }: { bills: RegisteredBill[]; onChange: () => void; send: typeof fetch }) {
  const [editing, setEditing] = useState<RegisteredBill | null>(null);
  const [saved, setSaved] = useState(false);
  if (bills.length === 0) return null;

  const edit = (bill: RegisteredBill | null) => {
    setEditing(bill);
    setSaved(false);
  };
  return (
    <>
      <Folded summary="Editar contas a pagar">
        <p aria-live="polite" className={saved ? 'm-0 pb-2 font-bold text-green' : 'sr-only'}>{saved && 'Conta alterada.'}</p>
        <ul className="m-0 list-none p-0 pb-4">
          {bills.map((b) => (
            <li key={b.id} className="flex min-h-[68px] items-center justify-between gap-4 border-t border-line-light py-2.5">
              <span className="min-w-0 text-[17px] leading-[1.3] break-words">{b.name}<br /><span className="text-[15px] text-muted">{b.detail}</span></span>
              <button type="button" aria-label={`Editar ${b.name}`} className={`${BUTTON_CONTORNO} min-h-11 flex-none`} onClick={() => edit(b)}>Editar</button>
            </li>
          ))}
        </ul>
      </Folded>
      {editing !== null && (
        <Sheet label="Editar conta a pagar" onDismiss={() => edit(null)}>
          <EditBillForm bill={editing} send={send} onSaved={() => { setEditing(null); setSaved(true); onChange(); }} />
        </Sheet>
      )}
    </>
  );
}
