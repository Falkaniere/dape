import type { DataCivil } from '../tipos/marcas';

/** '2027-02-10' → '10/02/2027'. */
export function formatarDataBR(d: DataCivil): string {
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
}
