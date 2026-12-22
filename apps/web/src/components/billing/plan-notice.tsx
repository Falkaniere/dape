import Link from 'next/link';
import type { PlanView } from '../../server/use-cases/billing/plan-view';

/** Top-of-screen warning: trial about to end or late payment. */
export function PlanNotice({ notice }: { notice: PlanView['notice'] }) {
  if (!notice) return null;
  return (
    <aside className="flex flex-wrap items-center gap-x-3 bg-accent px-6 py-2 text-[15px] text-plum">
      <span>{notice.text}</span>
      <Link href={notice.href} className="flex min-h-11 items-center font-bold text-plum underline">{notice.action}</Link>
    </aside>
  );
}
