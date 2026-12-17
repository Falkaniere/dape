import type { Centavos, DataCivil } from '@dape/core';
import type { Tx } from './executor-transacional';

export interface Preferencias {
  estrategiaSobra: 'avalanche' | 'ordem_manual';
  gastoDiario: Centavos;
  dataAlvo: DataCivil | null;
}

export interface RepositorioPreferencias {
  carregar(tx: Tx): Promise<Preferencias>;
  salvar(tx: Tx, alteracoes: Partial<Preferencias>): Promise<void>;
}
