import type { ReactNode } from 'react';

/** Splits on `**bold**`: the odd pieces are the bold ones. */
function inline(text: string): ReactNode[] {
  return text.split('**').map((piece, i) => (i % 2 === 1 ? <strong key={i}>{piece}</strong> : piece));
}

function block(text: string, key: number): ReactNode {
  const lines = text.split('\n');
  if (text.startsWith('## ')) return <h4 key={key} className="m-0 mt-2 font-heading text-[17px] font-bold">{inline(text.slice(3))}</h4>;
  if (text.startsWith('# ')) return <h3 key={key} className="m-0 font-heading text-lg font-bold">{inline(text.slice(2))}</h3>;
  if (text.startsWith('> ')) return <blockquote key={key} className="m-0 rounded-xl bg-sky-2 px-4 py-3">{inline(lines.map((l) => l.replace(/^> ?/, '')).join(' '))}</blockquote>;
  if (lines.every((l) => l.startsWith('- '))) {
    return <ul key={key} className="m-0 flex list-disc flex-col gap-1.5 pl-5">{lines.map((l) => <li key={l}>{inline(l.slice(2))}</li>)}</ul>;
  }
  return <p key={key} className="m-0">{inline(lines.join(' '))}</p>;
}

/** Draws the app's own texts (`src/content/*.md`): headings, paragraphs, lists, notes and bold. Anything else stays as plain text. */
export function RichText({ text }: { text: string }) {
  return <div className="flex flex-col gap-3 text-[15px] leading-[1.5]">{text.trim().split(/\n{2,}/).map(block)}</div>;
}
