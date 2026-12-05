/** Ordenamiento y filtros por fecha de los listados que se resuelven en el cliente. */

export interface Orden {
  key: string;
  dir: 'asc' | 'desc';
}

/** Criterio de ordenamiento de un listado, con el rótulo de cada sentido. */
export interface Criterio<T = unknown> {
  key: string;
  asc: string;
  desc: string;
  /** Sentido que se ofrece primero; por omisión, ascendente. */
  primero?: Orden['dir'];
  /** Valor comparable de la fila. Se omite en los listados que ordena el servidor. */
  valor?: (fila: T) => string | number;
}

/** Criterio por fecha: lo más reciente se ofrece primero. */
export const porFecha = <T>(key: string, valor: (fila: T) => string | number): Criterio<T> => ({
  key,
  primero: 'desc',
  desc: 'Más recientes primero',
  asc: 'Más antiguos primero',
  valor,
});

/** Criterio alfabético sobre el campo que nombra `rotulo`. */
export const porTexto = <T>(
  key: string,
  rotulo: string,
  valor: (fila: T) => string,
): Criterio<T> => ({ key, asc: `${rotulo}: A a Z`, desc: `${rotulo}: Z a A`, valor });

/** Criterio por una cifra: la mayor se ofrece primero. */
export const porCifra = <T>(
  key: string,
  rotulo: string,
  valor: (fila: T) => number,
): Criterio<T> => ({
  key,
  primero: 'desc',
  desc: `${rotulo}: de mayor a menor`,
  asc: `${rotulo}: de menor a mayor`,
  valor,
});

/** Marca de tiempo comparable; sin dato vale cero y la fila conserva su posición relativa. */
export const instante = (marca?: string) => (marca ? Date.parse(marca) || 0 : 0);

const comparar = (a: string | number, b: string | number) =>
  typeof a === 'number' && typeof b === 'number'
    ? a - b
    : String(a).localeCompare(String(b), 'es', { numeric: true, sensitivity: 'base' });

/**
 * Ordena una copia de las filas. La entrada llega con lo más reciente primero (así responden la API y los datos
 * simulados), por lo que los empates conservan ese orden en sentido descendente y lo invierten en el ascendente.
 */
export function ordenar<T>(filas: readonly T[], orden: Orden, criterios: Criterio<T>[]): T[] {
  const valor = criterios.find((c) => c.key === orden.key)?.valor;
  const copia = [...filas];
  if (!valor) return copia;
  if (orden.dir === 'desc') return copia.sort((a, b) => comparar(valor(b), valor(a)));
  return copia.reverse().sort((a, b) => comparar(valor(a), valor(b)));
}

/** Indica si un día `aaaa-mm-dd` cae en el rango; ambos extremos son inclusivos y opcionales. */
export const enRango = (dia: string | undefined, desde: string, hasta: string) =>
  (!desde || (!!dia && dia >= desde)) && (!hasta || (!!dia && dia <= hasta));
