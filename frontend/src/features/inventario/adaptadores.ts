import type { CambioStock } from '@/components/domain/Constancia/Constancia';
import { diaDelNegocio, horaDelNegocio } from '@/lib/format';
import type { Movimiento, ProductoDisponibilidad } from './types';

/** Existencia de un producto en una ubicación, según `ExistenciaUbicacion` del contrato de inventario. */
export interface ExistenciaUbicacionDto {
  ubicacionId: string;
  nombre: string;
  fisica: number;
  reservada: number;
  libre: number;
}

/** Existencias consolidadas y por ubicación, según `ProductoExistencias` del contrato de inventario. */
export interface ProductoExistenciasDto {
  productoId: string;
  sku: string;
  nombre: string;
  categoria: string;
  unidad: string;
  stockMinimo: number;
  fisico: number;
  reservado: number;
  libre: number;
  planificado: number;
  faltanteVentas: number;
  proximaLlegada: string | null;
  precioReferencial: number;
  nivelAlerta: 'normal' | 'minimo' | 'critico';
  ubicaciones: ExistenciaUbicacionDto[];
}

/** Movimiento de Kardex según `MovimientoKardex` del contrato de inventario. */
export interface MovimientoKardexDto {
  id: string;
  fechaHora: string;
  productoId: string;
  sku: string;
  nombreProducto: string;
  tipoOperacion: 'entrada' | 'salida';
  cantidad: number;
  origenMovimiento: 'despacho' | 'recepcion' | 'ajuste' | 'traslado';
  ubicacionId: string;
  usuarioId: string;
}

/** Existencia antes y después de una operación, según `CambioExistencia` del contrato de inventario. */
export interface CambioExistenciaDto {
  productoId: string;
  sku: string;
  ubicacionId: string;
  unidad: string;
  antes: number;
  despues: number;
}

/** Ubicación según `Almacen` del contrato de catálogo. */
export interface AlmacenDto {
  id: string;
  nombre: string;
  /** Clasificación de la ubicación (`tienda` o `almacen`); la base de datos no restringe sus valores. */
  tipoUbicacion?: string;
}

/**
 * Identificador de la ubicación que la interfaz nombra. Primero por nombre exacto; si no existe, la tienda se reconoce
 * por su tipo, porque la interfaz la llama "Tienda principal" y los datos de demostración la crean como "Tienda".
 */
export const idDeUbicacion = (
  almacenes: readonly AlmacenDto[],
  nombre: string,
): string | undefined =>
  almacenes.find((a) => a.nombre === nombre)?.id ??
  (/^tienda/i.test(nombre) ? almacenes.find((a) => a.tipoUbicacion === 'tienda')?.id : undefined);

/**
 * Convierte las existencias de la API al formato de disponibilidad de la interfaz, con tres ubicaciones fijas (tienda
 * principal, almacén 1 y almacén 2). El contrato devuelve solo las ubicaciones que tienen registro de existencias, por
 * lo que cada una se reconoce por su nombre y nunca por su posición. La tienda admite cualquier nombre que empiece por
 * "Tienda". Las ubicaciones ausentes se muestran sin existencias.
 */
export const aDisponibilidad = (dto: ProductoExistenciasDto): ProductoDisponibilidad => {
  const fisicaEn = (patron: RegExp) =>
    dto.ubicaciones.filter((u) => patron.test(u.nombre)).reduce((suma, u) => suma + u.fisica, 0);
  return {
    sku: dto.sku,
    nombre: dto.nombre,
    categoria: dto.categoria,
    unidad: dto.unidad,
    tienda: fisicaEn(/^tienda/i),
    almacen1: fisicaEn(/^Almacén 1$/i),
    almacen2: fisicaEn(/^Almacén 2$/i),
    reservado: dto.reservado,
    planificado: dto.planificado,
    faltanteVentas: dto.faltanteVentas,
    proximaLlegada: dto.proximaLlegada,
    precio: dto.precioReferencial,
    minimo: dto.stockMinimo,
  };
};

const ORIGEN_DE_API: Record<MovimientoKardexDto['origenMovimiento'], Movimiento['origen']> = {
  despacho: 'Despacho',
  recepcion: 'Recepcion',
  ajuste: 'Ajuste',
  traslado: 'Traslado',
};

/** Movimiento de Kardex a la forma de la interfaz. La ubicación y el responsable se muestran por su nombre o identificador. */
export const aMovimiento = (
  dto: MovimientoKardexDto,
  nombresUbicacion: Map<string, string>,
): Movimiento => ({
  id: dto.id,
  fecha: diaDelNegocio(dto.fechaHora),
  hora: horaDelNegocio(dto.fechaHora),
  sku: dto.sku,
  producto: dto.nombreProducto,
  tipo: dto.tipoOperacion === 'entrada' ? 'Entrada' : 'Salida',
  cantidad: dto.cantidad,
  origen: ORIGEN_DE_API[dto.origenMovimiento],
  ubicacion: nombresUbicacion.get(dto.ubicacionId) ?? dto.ubicacionId,
  usuario: dto.usuarioId,
});

/** Existencia antes y después a la forma de la constancia de la interfaz. */
export const aCambioStock = (
  dto: CambioExistenciaDto,
  nombreProducto: string,
  nombresUbicacion: Map<string, string>,
): CambioStock => ({
  producto: nombreProducto,
  ubicacion: nombresUbicacion.get(dto.ubicacionId) ?? dto.ubicacionId,
  antes: dto.antes,
  despues: dto.despues,
  unidad: dto.unidad,
});
