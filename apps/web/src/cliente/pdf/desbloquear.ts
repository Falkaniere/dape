import { escreverPdf } from './escrever-pdf';
import type { ItemDeTexto, PaginaDePdf } from './escrever-pdf';

/**
 * Desbloqueio de PDF com senha NO NAVEGADOR (pdf.js). A senha só existe como argumento desta chamada:
 * não é guardada, logada nem enviada; só o PDF desbloqueado segue para o servidor.
 *
 * Escolha registrada: o pdf.js não regrava um PDF sem criptografia, então reconstruímos o documento a partir do texto
 * posicionado de cada página (mesmo número de páginas e texto extraível, fonte Helvetica; imagens e layout fino se perdem).
 * Para faturas em PDF de texto isso basta para a IA ler; PDFs só-imagem não são suportados por esta via.
 */

export type ResultadoDoDesbloqueio =
  | { tipo: 'ok'; bytes: Uint8Array; paginas: number }
  | { tipo: 'senha_necessaria' }
  | { tipo: 'senha_errada' }
  | { tipo: 'erro' };

interface ItemDoPdfjs {
  str?: string;
  transform?: number[];
  height?: number;
}
interface PaginaDoPdfjs {
  view: number[];
  getTextContent(): Promise<{ items: ItemDoPdfjs[] }>;
}
interface DocumentoDoPdfjs {
  numPages: number;
  getPage(n: number): Promise<PaginaDoPdfjs>;
}
interface TarefaDoPdfjs {
  promise: Promise<DocumentoDoPdfjs>;
  destroy(): Promise<void>;
}
export interface Pdfjs {
  getDocument(opcoes: { data: Uint8Array; password?: string }): TarefaDoPdfjs;
  GlobalWorkerOptions?: { workerSrc: string };
}

const NECESSITA_SENHA = 1;
const SENHA_INCORRETA = 2;

export async function carregarPdfjs(): Promise<Pdfjs> {
  const modulo = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as unknown as Pdfjs;
  if (typeof window !== 'undefined' && modulo.GlobalWorkerOptions && !modulo.GlobalWorkerOptions.workerSrc) {
    modulo.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString();
  }
  return modulo;
}

function codigoDoErro(erro: unknown): number | null {
  return erro !== null && typeof erro === 'object' && (erro as { name?: string }).name === 'PasswordException' ? ((erro as { code?: number }).code ?? null) : null;
}

/** O pdf.js transfere o buffer para o worker: sempre passamos uma cópia. */
const copia = (bytes: Uint8Array): Uint8Array => bytes.slice();

/** `true` se o PDF exige senha para abrir. */
export async function pdfPrecisaDeSenha(bytes: Uint8Array, carregar: () => Promise<Pdfjs> = carregarPdfjs): Promise<boolean> {
  const pdfjs = await carregar();
  const tarefa = pdfjs.getDocument({ data: copia(bytes) });
  try {
    await tarefa.promise;
    return false;
  } catch (erro) {
    return codigoDoErro(erro) === NECESSITA_SENHA || codigoDoErro(erro) === SENHA_INCORRETA;
  } finally {
    await tarefa.destroy();
  }
}

function itensDaPagina(itens: readonly ItemDoPdfjs[]): ItemDeTexto[] {
  return itens.flatMap((it) => {
    const t = it.transform;
    if (!it.str || it.str.trim() === '' || !t || t.length < 6) return [];
    return [{ x: t[4] as number, y: t[5] as number, tamanho: it.height && it.height > 0 ? it.height : Math.abs(t[3] as number) || 10, texto: it.str }];
  });
}

export async function desbloquearPdf(bytes: Uint8Array, senha: string, carregar: () => Promise<Pdfjs> = carregarPdfjs): Promise<ResultadoDoDesbloqueio> {
  const pdfjs = await carregar();
  const tarefa = pdfjs.getDocument({ data: copia(bytes), password: senha });
  let doc: DocumentoDoPdfjs;
  try {
    doc = await tarefa.promise;
  } catch (erro) {
    await tarefa.destroy();
    const codigo = codigoDoErro(erro);
    if (codigo === SENHA_INCORRETA) return { tipo: 'senha_errada' };
    if (codigo === NECESSITA_SENHA) return { tipo: 'senha_necessaria' };
    return { tipo: 'erro' };
  }
  try {
    const paginas: PaginaDePdf[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const pagina = await doc.getPage(i);
      const [x0 = 0, y0 = 0, x1 = 595, y1 = 842] = pagina.view;
      paginas.push({ largura: x1 - x0, altura: y1 - y0, itens: itensDaPagina((await pagina.getTextContent()).items) });
    }
    return { tipo: 'ok', bytes: escreverPdf(paginas), paginas: paginas.length };
  } catch {
    return { tipo: 'erro' };
  } finally {
    await tarefa.destroy();
  }
}
