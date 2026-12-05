import { describe, expect, it } from 'vitest';
import {
  aDisponibilidad,
  idDeUbicacion,
  type AlmacenDto,
  type ProductoExistenciasDto,
} from './adaptadores';

const ALMACENES: AlmacenDto[] = [
  { id: '1', nombre: 'Tienda', tipoUbicacion: 'tienda' },
  { id: '2', nombre: 'Almacén 1', tipoUbicacion: 'almacen' },
  { id: '3', nombre: 'Almacén 2', tipoUbicacion: 'almacen' },
];

describe('idDeUbicacion', () => {
  it('reconoce la tienda por su tipo aunque la interfaz la llame "Tienda principal"', () => {
    expect(idDeUbicacion(ALMACENES, 'Tienda principal')).toBe('1');
  });

  it('usa el nombre exacto cuando existe', () => {
    expect(idDeUbicacion(ALMACENES, 'Almacén 2')).toBe('3');
    expect(
      idDeUbicacion([{ id: '9', nombre: 'Tienda principal' }, ...ALMACENES], 'Tienda principal'),
    ).toBe('9');
  });

  it('no inventa un almacén que no existe', () => {
    expect(idDeUbicacion(ALMACENES, 'Almacén 3')).toBeUndefined();
  });
});

describe('aDisponibilidad', () => {
  /** El backend devuelve solo las ubicaciones que tienen registro de existencias. */
  const con = (...filas: [nombre: string, fisica: number][]) =>
    aDisponibilidad({
      sku: 'CEM-067',
      ubicaciones: filas.map(([nombre, fisica], i) => ({
        ubicacionId: String(i + 1),
        nombre,
        fisica,
        reservada: 0,
        libre: fisica,
      })),
    } as ProductoExistenciasDto);

  const reparto = ({ tienda, almacen1, almacen2 }: ReturnType<typeof con>) => ({
    tienda,
    almacen1,
    almacen2,
  });

  it('no atribuye a la tienda las existencias de un almacén cuando la tienda no tiene registro', () => {
    expect(reparto(con(['Almacén 1', 600]))).toEqual({ tienda: 0, almacen1: 600, almacen2: 0 });
    expect(reparto(con(['Almacén 2', 25]))).toEqual({ tienda: 0, almacen1: 0, almacen2: 25 });
  });

  it('asigna cada existencia por el nombre de su ubicación', () => {
    expect(reparto(con(['Tienda', 10], ['Almacén 2', 30]))).toEqual({
      tienda: 10,
      almacen1: 0,
      almacen2: 30,
    });
    expect(reparto(con(['Tienda principal', 40], ['Almacén 1', 120]))).toEqual({
      tienda: 40,
      almacen1: 120,
      almacen2: 0,
    });
  });
});
