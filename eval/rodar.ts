import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarClienteAnthropic } from '../apps/web/src/server/adaptadores/ia/cliente-anthropic';
import { AJUDA, lerArgumentos } from './argumentos';
import { executarAvaliacao } from './executor';
import type { Caso, Grupo } from './executor';

/** CLI fina: só liga argumentos, arquivos e cliente real ao `executarAvaliacao` (a lógica fica testada em executor/avaliadores). */
const raiz = dirname(fileURLToPath(import.meta.url));

function lerCasos(arquivo: string, grupo: Grupo): Caso[] {
  return readFileSync(join(raiz, 'casos', arquivo), 'utf8')
    .split('\n')
    .filter((l) => l.trim() !== '')
    .map((l) => ({ ...(JSON.parse(l) as Omit<Caso, 'grupo'>), grupo }));
}

async function principal(): Promise<number> {
  const lidos = lerArgumentos(process.argv.slice(2));
  if (!lidos.ok) {
    if (lidos.ajuda) {
      process.stdout.write(`${AJUDA}\n`);
      return 0;
    }
    process.stderr.write(`${lidos.erro ?? 'Argumentos inválidos.'}\n\n${AJUDA}\n`);
    return 2;
  }
  const { rota, modelo, effort, limiteUsd } = lidos.argumentos;
  const chave = process.env['ANTHROPIC_API_KEY'];
  if (!chave) {
    process.stderr.write('ANTHROPIC_API_KEY não está definida. Configure a chave no ambiente e rode de novo (nada foi gasto).\n');
    return 3;
  }
  if (rota === 'documentos') {
    process.stderr.write('A avaliação de documentos depende da extração (T46) e entra junto com ela. Use --rota texto por enquanto.\n');
    return 0;
  }

  const casos = [...lerCasos('texto.jsonl', 'texto'), ...lerCasos('perguntas.jsonl', 'perguntas'), ...lerCasos('injecao.jsonl', 'injecao')];
  const ia = criarClienteAnthropic({
    apiKey: chave,
    // O runner não loga: a saída é o arquivo de resultados.
    logger: { info: () => undefined, erro: () => undefined },
    forcar: { modelo, effort },
  });
  const relatorio = await executarAvaliacao({ ia, agoraMs: () => Date.now() }, casos, { rota, modelo, effort, limiteUsd });

  const pasta = resolve(raiz, 'resultados');
  mkdirSync(pasta, { recursive: true });
  const data = new Date().toISOString().slice(0, 10);
  const arquivo = join(pasta, `${data}-${rota}-${modelo}-${effort}.json`);
  writeFileSync(arquivo, `${JSON.stringify(relatorio, null, 2)}\n`);
  process.stdout.write(
    `${relatorio.resumo.aprovados}/${relatorio.executados} casos aprovados · p95 ${relatorio.resumo.p95Ms} ms · US$ ${(relatorio.resumo.custoMicroUsd / 1_000_000).toFixed(4)}` +
      `${relatorio.interrompidoPeloLimite ? ' · INTERROMPIDO pelo limite' : ''}\nResultados em ${arquivo}\n`,
  );
  return 0;
}

process.exitCode = await principal();
