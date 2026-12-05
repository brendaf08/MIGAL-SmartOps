import { describe, expect, it } from 'vitest';
import { enRango, instante, ordenar, porCifra, porFecha, porTexto, type Criterio } from './ordenar';

interface Fila {
  id: string;
  fecha: string;
  nombre: string;
  total: number;
}

/* La entrada llega con lo más reciente primero, como la entregan la API y los datos simulados. */
const FILAS: Fila[] = [
  { id: 'V-10', fecha: '2026-11-07', nombre: 'Óscar', total: 5 },
  { id: 'V-9', fecha: '2026-11-07', nombre: 'ana', total: 90 },
  { id: 'V-8', fecha: '2026-11-01', nombre: 'Zoe', total: 100 },
];

const CRITERIOS: Criterio<Fila>[] = [
  porFecha('fecha', (f) => f.fecha),
  porTexto('nombre', 'Nombre', (f) => f.nombre),
  porTexto('id', 'Número', (f) => f.id),
  porCifra('total', 'Total', (f) => f.total),
];

const ids = (key: string, dir: 'asc' | 'desc') =>
  ordenar(FILAS, { key, dir }, CRITERIOS).map((f) => f.id);

describe('ordenar', () => {
  it('conserva lo más reciente primero entre las filas del mismo día e invierte en ascendente', () => {
    expect(ids('fecha', 'desc')).toEqual(['V-10', 'V-9', 'V-8']);
    expect(ids('fecha', 'asc')).toEqual(['V-8', 'V-9', 'V-10']);
  });

  it('compara textos en español, números dentro del texto y cifras', () => {
    expect(ids('nombre', 'asc')).toEqual(['V-9', 'V-10', 'V-8']);
    expect(ids('id', 'asc')).toEqual(['V-8', 'V-9', 'V-10']);
    expect(ids('total', 'desc')).toEqual(['V-8', 'V-9', 'V-10']);
  });

  it('no modifica la entrada ni reordena ante un criterio desconocido', () => {
    expect(ids('otro', 'asc')).toEqual(['V-10', 'V-9', 'V-8']);
    ordenar(FILAS, { key: 'total', dir: 'asc' }, CRITERIOS);
    expect(FILAS[0]!.id).toBe('V-10');
  });
});

describe('enRango e instante', () => {
  it('incluye los dos extremos y excluye las filas sin fecha cuando hay rango', () => {
    expect(enRango('2026-11-01', '2026-11-01', '2026-11-07')).toBe(true);
    expect(enRango('2026-11-08', '', '2026-11-07')).toBe(false);
    expect(enRango(undefined, '', '')).toBe(true);
    expect(enRango(undefined, '2026-11-01', '')).toBe(false);
  });

  it('trata como cero una marca ausente o ilegible', () => {
    expect(instante(undefined)).toBe(0);
    expect(instante('sin fecha')).toBe(0);
    expect(instante('2026-11-07T10:00:00Z')).toBeGreaterThan(0);
  });
});
