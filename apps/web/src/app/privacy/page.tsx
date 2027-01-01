import Link from 'next/link';
import { RichText } from '@/components/rich-text';
import { readContent } from '@/server/content/read-content';

/** The policy for who has no account yet: the waitlist asks for an e-mail. */
export default function Page() {
  return (
    <main className="min-h-dvh bg-mist text-plum">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-6 py-8">
        <Link href="/onboarding" className="flex min-h-11 items-center self-start underline underline-offset-[3px]">Voltar</Link>
        <div className="rounded-2xl bg-white p-4"><RichText text={readContent('privacy')} /></div>
      </div>
    </main>
  );
}
