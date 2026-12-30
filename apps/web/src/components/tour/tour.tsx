'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button } from '../button';
import { BUTTON_TEXT } from '../styles';
import { lightAround, placeCard } from './place-card';
import type { Box } from './place-card';
import type { TourStep, TourTarget } from './steps';

/** The one that is showing: the other navigation is in the page too, hidden. */
function find(target: TourTarget): Element | undefined {
  return [...document.querySelectorAll(`[data-tour="${target}"]`)].find((e) => e.getClientRects().length > 0);
}

/** Shows the real screen, one part lit at a time. A step whose part is not on the screen is left out. */
export function Tour({ steps, onEnd }: { steps: TourStep[]; onEnd: () => void }) {
  const [present, setPresent] = useState<TourStep[]>([]);
  // What is on the screen is only known in the browser, so the server renders nothing.
  useEffect(() => setPresent(steps.filter((s) => find(s.target) !== undefined)), []); // the stops are chosen once, when it opens
  return present.length === 0 ? null : <TourDialog steps={present} onEnd={onEnd} />;
}

/** Over a native `<dialog>`, which already traps focus and closes with Esc or the Back gesture. */
function TourDialog({ steps, onEnd }: { steps: TourStep[]; onEnd: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [index, setIndex] = useState(0);
  const [light, setLight] = useState<Box | null>(null);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const step = steps[index]!;
  const last = index === steps.length - 1;

  useEffect(() => dialog.current?.showModal(), []);

  useLayoutEffect(() => {
    find(step.target)?.scrollIntoView?.({ block: 'nearest' });
    const measure = () => {
      const element = find(step.target);
      if (element === undefined || card.current === null) return;
      const viewport = { width: window.innerWidth, height: window.innerHeight };
      const box = lightAround(element.getBoundingClientRect(), viewport);
      setLight(box);
      setPosition(placeCard(box, { width: card.current.offsetWidth, height: card.current.offsetHeight }, viewport));
    };
    measure();
    // The first time, the card only has a size after the dialog opens. After that, whatever moves or resizes the page moves the light.
    const frame = requestAnimationFrame(() => {
      measure();
      title.current?.focus();
    });
    const resized = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    for (const element of [document.body, card.current, find(step.target)]) if (element) resized?.observe(element);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      cancelAnimationFrame(frame);
      resized?.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [step.target]);

  return (
    <dialog
      ref={dialog} aria-labelledby="title-tour" aria-describedby="text-tour" onClose={onEnd}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-auto border-0 bg-transparent p-0 text-plum backdrop:bg-transparent"
    >
      {/* The outline only shows with forced colors, which drop the shadows. */}
      {light !== null && (
        <div
          aria-hidden="true" style={light}
          className="absolute rounded-xl outline-3 outline-transparent shadow-[0_0_0_3px_var(--color-accent),0_0_0_200vmax_rgb(58_29_40/0.7)] motion-safe:transition-[top,left,width,height] motion-safe:duration-200"
        />
      )}
      <div ref={card} style={position} className="absolute flex w-[min(340px,calc(100vw-32px))] flex-col gap-2 rounded-2xl bg-white p-5">
        <p className="m-0 text-[15px] text-muted">{index + 1} de {steps.length}</p>
        <h2 id="title-tour" ref={title} tabIndex={-1} className="m-0 font-heading text-[22px] leading-[1.15] font-bold outline-none">{step.title}</h2>
        <p id="text-tour" className="m-0 text-base leading-[1.45]">{step.text}</p>
        <div className="flex items-center justify-between gap-3 pt-2">
          {!last && <button type="button" className={BUTTON_TEXT} onClick={() => dialog.current?.close()}>Pular tour</button>}
          {index > 0 && <button type="button" className={BUTTON_TEXT} onClick={() => setIndex(index - 1)}>Voltar</button>}
          <Button onClick={() => (last ? dialog.current?.close() : setIndex(index + 1))}>{last ? 'Começar a usar' : 'Próximo'}</Button>
        </div>
      </div>
    </dialog>
  );
}
