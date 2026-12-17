import { centavos, dataCivil } from '@dape/core';
import type { Tx } from '../../portas/executor-transacional';
import type { Preferencias, RepositorioPreferencias } from '../../portas/repositorio-preferencias';
import { drizzleDe } from './com-transacao-do-usuario';
import { paraCentavos } from './conversores';
import * as t from './schema';

const PADRAO: Preferencias = { estrategiaSobra: 'avalanche', gastoDiario: centavos(0), dataAlvo: null };

export class RepositorioPreferenciasDrizzle implements RepositorioPreferencias {
  async carregar(tx: Tx): Promise<Preferencias> {
    const [p] = await drizzleDe(tx).select().from(t.preferencias);
    if (!p) return PADRAO;
    return { estrategiaSobra: p.estrategiaSobra, gastoDiario: paraCentavos(p.gastoDiarioCentavos), dataAlvo: p.dataAlvo === null ? null : dataCivil(p.dataAlvo) };
  }

  async salvar(tx: Tx, a: Partial<Preferencias>): Promise<void> {
    const set: Record<string, unknown> = {};
    if (a.estrategiaSobra !== undefined) set['estrategiaSobra'] = a.estrategiaSobra;
    if (a.gastoDiario !== undefined) set['gastoDiarioCentavos'] = BigInt(a.gastoDiario);
    if (a.dataAlvo !== undefined) set['dataAlvo'] = a.dataAlvo;
    if (Object.keys(set).length === 0) return;
    await drizzleDe(tx).update(t.preferencias).set(set as never);
  }
}
