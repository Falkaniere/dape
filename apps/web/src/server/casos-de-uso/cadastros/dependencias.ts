import type { Relogio } from '../../portas/relogio';
import type { RepositorioCadastros } from '../../portas/repositorio-cadastros';

export interface DependenciasDeCadastro {
  repo: RepositorioCadastros;
  relogio: Relogio;
  ids: () => string;
}

/** O id não existe ou é de outro usuário: a mesma resposta nos dois casos. */
export class NaoEncontrado extends Error {
  constructor() {
    super('Não encontrado');
    this.name = 'NaoEncontrado';
  }
}
