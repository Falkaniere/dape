import { centavos, lerDataTexto, lerJurosTexto, lerParcelasTexto, lerValorBR, resumoSimulacao, simularCompra as simularNoCore } from '@dape/core';
import type { CompraSimulada } from '@dape/core';
import type { Tx } from '../../portas/executor-transacional';
import type { RepositorioPreferencias } from '../../portas/repositorio-preferencias';
import type { Relogio } from '../../portas/relogio';
import type { LeitorDeSnapshot } from '../../portas/repositorio-snapshot';
import { erroDeEntrada, esquemaSimularCompra, resultadoOk } from './definicoes';
import type { ResultadoTool } from './definicoes';

export interface DependenciasDaSimulacao {
  snapshot: LeitorDeSnapshot;
  preferencias: Pick<RepositorioPreferencias, 'carregar'>;
  relogio: Relogio;
}

type Faltando = { campo: string; pergunta: string };

/** Compra hipotética: carrega, calcula no core e responde. Não existe escrita nesta dependência. */
export async function simularCompra(dep: DependenciasDaSimulacao, tx: Tx, entradaBruta: unknown): Promise<ResultadoTool> {
  const entrada = esquemaSimularCompra.safeParse(entradaBruta);
  if (!entrada.success) return erroDeEntrada('simular_compra');
  const e = entrada.data;
  const hoje = dep.relogio.hoje();
  const { snapshot } = await dep.snapshot.carregar(tx);
  const faltando: Faltando[] = [];

  const valor = lerValorBR(e.valor_texto);
  if (!valor.ok) faltando.push({ campo: 'valor_texto', pergunta: 'Qual é o valor exato? Use algo como 84,90.' });

  let nParcelas = 1;
  if (e.parcelas_texto !== null) {
    const p = lerParcelasTexto(e.parcelas_texto);
    if (p.ok) nParcelas = p.valor;
    else faltando.push({ campo: 'parcelas_texto', pergunta: 'Em quantas parcelas?' });
  }

  let taxa = null;
  if (e.juros_texto !== null) {
    const j = lerJurosTexto(e.juros_texto);
    if (j.ok) taxa = j.valor;
    else faltando.push({ campo: 'juros_texto', pergunta: 'Qual é a taxa de juros ao mês?' });
  }

  let data = hoje;
  if (e.data_texto !== null) {
    const d = lerDataTexto(e.data_texto, hoje, 'futuro');
    if (d.ok) data = d.valor;
    else faltando.push({ campo: 'data_texto', pergunta: 'Em que dia seria a compra?' });
  }

  // Id inexistente e id de outro usuário são indistinguíveis: o snapshot só traz os dados do próprio usuário.
  const conta = snapshot.contas.find((c) => c.id === e.meio_id);
  const cartao = snapshot.cartoes.find((c) => c.id === e.meio_id);
  const meio: CompraSimulada['meio'] | null = cartao ? { cartaoId: cartao.id } : conta ? { contaId: conta.id } : null;
  if (meio === null) faltando.push({ campo: 'meio_id', pergunta: 'Em qual conta ou cartão? Use listar_contas para achar o id.' });

  if (faltando.length > 0 || !valor.ok || meio === null) return resultadoOk({ resumo: 'Faltam dados para simular.', faltando });

  const prefs = await dep.preferencias.carregar(tx);
  const resultado = simularNoCore(
    snapshot,
    hoje,
    { gastoDiario: centavos(prefs.gastoDiario), estrategiaSobra: prefs.estrategiaSobra },
    { valor: valor.valor, nParcelas, taxa, meio, data },
  );
  return resultadoOk({ resumo: resumoSimulacao(resultado, hoje).texto, faltando: [] });
}
