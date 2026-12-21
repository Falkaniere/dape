import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Atkinson_Hyperlegible, Gabarito } from 'next/font/google';
import { CaptureInstallPrompt } from '@/components/install/capture-install-prompt';
import { RecordServiceWorker } from '@/components/register-service-worker';
import './globals.css';

const answerKey = Gabarito({ subsets: ['latin'], weight: ['500', '700', '800'], variable: '--font-gabarito', display: 'swap' });
const atkinson = Atkinson_Hyperlegible({ subsets: ['latin'], weight: ['400', '700'], variable: '--font-atkinson', display: 'swap' });

export const metadata: Metadata = { title: 'dápé', description: 'Saia do buraco um mês de cada vez.' };
export const viewport: Viewport = { themeColor: '#FFC02E' };

export default function LayoutRoot({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={`${answerKey.variable} ${atkinson.variable}`}>
      <body className="font-sans">
        {children}
        <RecordServiceWorker />
        <CaptureInstallPrompt />
      </body>
    </html>
  );
}
