import type { Clock } from '../../ports/clock';
import type { RegistryRepository } from '../../ports/registry-repository';

export interface RegistryDependencies {
  repo: RegistryRepository;
  clock: Clock;
  ids: () => string;
}

/** The id does not exist or belongs to another user: the same answer in both cases. */
export class NotFound extends Error {
  constructor() {
    super('Não encontrado');
    this.name = 'NaoEncontrado';
  }
}
