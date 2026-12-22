'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

const ATTEMPTS = 10;
const INTERVAL_MS = 3000;

/** Back from the payment page: only the webhook confirms, so the page is reread for a while. */
export function PaymentConfirmation() {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (attempt >= ATTEMPTS) return;
    const timer = setTimeout(() => {
      router.refresh();
      setAttempt((a) => a + 1);
    }, INTERVAL_MS);
    return () => clearTimeout(timer);
  }, [attempt, router]);

  return (
    <p role="status" className="m-0 rounded-2xl bg-white p-4">
      {attempt < ATTEMPTS ? 'Confirmando seu pagamento…' : 'A confirmação pode levar alguns minutos. Volte daqui a pouco.'}
    </p>
  );
}
