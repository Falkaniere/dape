import type { DataCivil } from '@dape/core';

/** "Hoje" do produto (America/Sao_Paulo) é calculado só no servidor e passado como parâmetro ao core. */
export interface Relogio {
  hoje(): DataCivil;
  agora(): Date;
}
