import { RepositorioConversasSql } from './adaptadores/db/repositorio-conversas-sql';
import { RepositorioUsoIaSql } from './adaptadores/db/repositorio-uso-ia-sql';
import { criarClienteAnthropic } from './adaptadores/ia/cliente-anthropic';
import type { DependenciasDoPortaoDoChat } from './casos-de-uso/ia/tratar-chat';
import { dependenciasDoMapa, dependenciasDoPortao, dependenciasDoPortaoDePropostas } from './composicao';
import { criarLogger } from './infra/logger-allowlist';
import { criarLimiteDeMensagens } from './infra/rate-limit';
import { ErroIa } from './portas/cliente-ia';
import type { ClienteIa } from './portas/cliente-ia';

/** Sem ANTHROPIC_API_KEY o chat continua de pé: toda chamada vira "IA indisponível" e o app mostra o formulário manual. */
function clienteDeIa(): ClienteIa {
  const chave = process.env['ANTHROPIC_API_KEY'];
  if (!chave) {
    return {
      conversar: async () => {
        throw new ErroIa('indisponivel');
      },
    };
  }
  return criarClienteAnthropic({ apiKey: chave, logger: criarLogger() });
}

let dependenciasDoChatUnicas: DependenciasDoPortaoDoChat | undefined;

export function dependenciasDoChat(): DependenciasDoPortaoDoChat {
  if (dependenciasDoChatUnicas) return dependenciasDoChatUnicas;
  const base = dependenciasDoPortao();
  const mapa = dependenciasDoMapa();
  const propostas = dependenciasDoPortaoDePropostas();
  dependenciasDoChatUnicas = {
    verificador: base.verificador,
    limite: criarLimiteDeMensagens({ executor: base.executor, uso: new RepositorioUsoIaSql() }),
    chat: {
      executor: base.executor,
      ia: clienteDeIa(),
      conversas: new RepositorioConversasSql(),
      uso: { uso: new RepositorioUsoIaSql(), relogio: base.relogio },
      tools: {
        mapa: { snapshot: mapa.snapshot, preferencias: mapa.preferencias, relogio: base.relogio },
        propostas: { repo: propostas.propostas, snapshot: propostas.snapshot, relogio: base.relogio, ids: base.ids },
      },
      ids: base.ids,
    },
  };
  return dependenciasDoChatUnicas;
}
