'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { detectInstallPlatform, isInstalled } from '../../client/install/platform';
import type { InstallPlatform } from '../../client/install/platform';
import { installPromptStore } from '../../client/install/prompt-store';
import type { InstallPromptStore } from '../../client/install/prompt-store';
import { isKept, markShown, wasShown } from '../../client/install/shown';
import { isSnoozed, snooze } from '../../client/install/snooze';
import { Button } from '../button';
import { isTouring } from '../tour/steps';

interface Device {
  platform: InstallPlatform | null;
  installed: boolean;
}

interface Props {
  store?: InstallPromptStore;
  readDevice?: () => Device;
  send?: typeof fetch;
}

const post: typeof fetch = (...a) => fetch(...a);

const readBrowserDevice = (): Device => ({ platform: detectInstallPlatform(navigator), installed: isInstalled(window) });

/**
 * Invitation to add the app to the home screen. Android: native prompt, offered by the browser only while the app is not installed,
 * so it may come back. iOS: step by step, once per browser, because Safari cannot tell whether the app was installed.
 */
export function InstallModal({ store = installPromptStore, readDevice = readBrowserDevice, send = post }: Props) {
  const offer = useSyncExternalStore(store.subscribe, store.get, () => null);
  const path = usePathname();
  const [platform, setPlatform] = useState<InstallPlatform | null>(null);

  // The device is only known in the browser, so the server always renders nothing.
  // It never opens over the tour, nor right after it: it waits for the next screen.
  useEffect(() => {
    if (isTouring(window.location.search)) {
      setPlatform(null);
      return;
    }
    // Right after sign-in, /now may only be passing by on its way to the first access: there is no screen to open over yet.
    if (document.querySelector('main') === null) return;
    const device = readDevice();
    if (device.installed || device.platform === null) return;
    if (device.platform === 'android') {
      if (!isSnoozed(() => localStorage, Date.now())) setPlatform('android');
      return;
    }
    const shown = wasShown(() => localStorage, document.cookie);
    // Counts from when it opens: who follows the steps leaves with it still open.
    if (!isKept(document.cookie)) markShown(() => localStorage, send);
    if (!shown) setPlatform('ios');
  }, [readDevice, send, path]);

  function dismiss() {
    snooze(() => localStorage, Date.now());
    setPlatform(null);
  }

  async function install() {
    const current = offer;
    dismiss();
    // A rejected prompt (already used by the browser) leaves nothing to do: the invitation comes back after the snooze.
    await current?.prompt().catch(() => undefined);
  }

  if (platform === 'ios') return <InstallDialog onDismiss={dismiss}><IosSteps onDismiss={dismiss} /></InstallDialog>;
  if (platform === 'android' && offer !== null) {
    return (
      <InstallDialog onDismiss={dismiss}>
        <Button className="mt-2 py-3 text-lg" onClick={() => void install()}>Adicionar à tela inicial</Button>
        <button type="button" onClick={dismiss} className="min-h-11 border-0 bg-transparent text-base text-plum underline underline-offset-[3px]">Agora não</button>
      </InstallDialog>
    );
  }
  return null;
}

/** Bottom sheet over a native `<dialog>`, which already traps focus and closes with Esc or the Back gesture. */
function InstallDialog({ children, onDismiss }: { children: ReactNode; onDismiss: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog
      ref={ref} aria-labelledby="title-install" onClose={onDismiss}
      className="mx-auto mt-auto mb-0 w-full max-w-[480px] rounded-t-3xl border-0 bg-mist p-0 text-plum backdrop:bg-plum/60"
    >
      <div className="flex flex-col gap-3 px-7 pt-7 pb-[max(1.75rem,env(safe-area-inset-bottom))]">
        <h2 id="title-install" className="m-0 font-heading text-[26px] leading-[1.1] font-extrabold">Deixe o dápé na tela inicial</h2>
        <p className="m-0 text-[17px] leading-[1.4] text-muted">Ele abre com um toque, em tela cheia, como os outros apps do celular.</p>
        {children}
      </div>
    </dialog>
  );
}

function IosSteps({ onDismiss }: { onDismiss: () => void }) {
  return (
    <>
      <ol className="m-0 flex list-decimal flex-col gap-3 pl-6 text-[17px] leading-[1.4] marker:font-bold">
        <li>Toque em <strong>Compartilhar</strong> <ShareIcon /> no navegador. Se não achar, toque antes em <strong>•••</strong>.</li>
        <li>Role a lista e escolha <strong>Adicionar à Tela de Início</strong>.</li>
        <li>Toque em <strong>Adicionar</strong>.</li>
      </ol>
      <p className="m-0 text-[15px] leading-[1.4] text-muted">Na primeira vez que abrir pelo ícone, pode ser preciso entrar de novo com seu e-mail.</p>
      <Button className="mt-2 py-3 text-lg" onClick={onDismiss}>Entendi</Button>
    </>
  );
}

function ShareIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="inline h-5 w-5 align-[-3px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2" />
    </svg>
  );
}
