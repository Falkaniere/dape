import { redirect } from 'next/navigation';

/** The old Reserva: shortcuts of installed apps still open it. */
export default function Page(): never {
  redirect('/money');
}
