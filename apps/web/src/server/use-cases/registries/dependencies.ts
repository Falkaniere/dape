import type { Clock } from '../../ports/clock';
import type { RepositoryRegistries } from '../../ports/repository-registries';

export interface RegistryDependencies {
  repo: RepositoryRegistries;
  clock: Clock;
  ids: () => string;
}

/** The id does not exist or belongs to another user: the same answer in both cases. */
export class NotFound extends Error {
  constructor() {
    super('Not found');
    this.name = 'NotFound';
  }
}
