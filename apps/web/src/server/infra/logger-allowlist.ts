import { createHmac } from 'node:crypto';
import type { EventoLog, Logger } from '../portas/logger';

const PERMITIDOS = ['rota', 'status', 'duracao_ms', 'tokens', 'user_hash'] as const;
type Saida = (linha: string) => void;

function ehPrimitivo(valor: unknown): valor is string | number {
  return typeof valor === 'string' || typeof valor === 'number';
}

/**
 * Logger só com allowlist. Qualquer chave fora dela é descartada e só o NOME vira `campo_descartado`
 * (nunca o valor). Valores não primitivos nos campos permitidos também são descartados.
 */
export function criarLogger(saida: Saida = (linha) => process.stdout.write(`${linha}\n`)): Logger {
  const emitir = (nivel: 'info' | 'erro', evento: EventoLog): void => {
    const bruto = evento as Record<string, unknown>;
    const limpo: Record<string, unknown> = { nivel };
    const descartados: string[] = [];
    for (const [chave, valor] of Object.entries(bruto)) {
      if ((PERMITIDOS as readonly string[]).includes(chave) && ehPrimitivo(valor)) limpo[chave] = valor;
      else descartados.push(chave);
    }
    if (descartados.length > 0) limpo['campo_descartado'] = descartados.sort();
    saida(JSON.stringify(limpo));
  };
  return { info: (e) => emitir('info', e), erro: (e) => emitir('erro', e) };
}

/** HMAC-SHA256 do user_id com segredo do ambiente, truncado em 16 caracteres: correlaciona sem identificar. */
export function hashDoUsuario(userId: string, segredo: string): string {
  return createHmac('sha256', segredo).update(userId).digest('hex').slice(0, 16);
}
