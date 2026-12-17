import type { Tx } from './executor-transacional';

export interface DetalheDeUso {
  rota: string;
  modelo: string;
  tokensEntrada: number;
  tokensSaida: number;
  tokensCacheEscrita: number;
  tokensCacheLeitura: number;
}

/** Consentimento e limite mensal de IA. Tudo por funções `security definer` do banco (o usuário só lê). */
export interface RepositorioUsoIa {
  consentimentoVigente(tx: Tx, versaoDoTermo: string): Promise<boolean>;
  aceitarConsentimento(tx: Tx, versaoDoTermo: string): Promise<void>;
  revogarConsentimento(tx: Tx): Promise<void>;
  /** Reserva atômica do custo máximo no limite mensal. `false` = limite estourado. */
  reservar(tx: Tx, mes: string, custoMaxMicrousd: number): Promise<boolean>;
  acertar(tx: Tx, mes: string, reservadoMicrousd: number, realMicrousd: number, uso: DetalheDeUso): Promise<void>;
}
