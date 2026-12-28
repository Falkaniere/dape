import { redirect } from 'next/navigation';

/** The old Map: shortcuts of installed apps still open it. */
export default function Page(): never {
  redirect('/outlook');
}
