import { cents } from '@dape/core';
import type { Cents } from '@dape/core';
import { shortBrl } from '../money';
import { PageHeader } from '../page-header';

/** Conversa, with how much still fits. */
export function ChatHeader({ left }: { left: Cents | null }) {
  return (
    <PageHeader title="Conversa" back={{ href: '/now', label: 'Voltar para Agora' }} isTab>
      {left !== null && (
        <p className={`m-0 text-right text-[15px] ${left < 0 ? 'text-alert' : ''}`}>
          {left < 0 ? <><strong>{shortBrl(cents(-left))}</strong> acima do teto</> : <>Ainda cabem <strong>{shortBrl(left)}</strong></>}
        </p>
      )}
    </PageHeader>
  );
}
