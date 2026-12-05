/** Existencias de un producto por ubicación (CU-04, RF-KAR-02). El reservado es consolidado. */
export interface ProductoDisponibilidad {
  sku: string;
  nombre: string;
  categoria: string;
  unidad: string;
  tienda: number;
  almacen1: number;
  almacen2: number;
  reservado: number;
  /** Pendiente de recibir en órdenes de compra; no es existencia física ni libre. */
  planificado: number;
  /** Lo que las ventas pendientes de abastecimiento ya reclaman y aún no tiene reserva. */
  faltanteVentas?: number;
  /** Fecha estimada más próxima de llegada de las órdenes de compra abiertas; nula si ninguna la indica. */
  proximaLlegada?: string | null;
  /** Precio de venta de referencia; precio inicial de las líneas de cotizaciones y ventas. */
  precio: number;
  minimo: number;
}

export interface ConsultaDisponibilidad {
  q: string;
  soloAlerta: boolean;
  page: number;
  pageSize: number;
}

export interface RespuestaDisponibilidad {
  items: ProductoDisponibilidad[];
  /** Total que cumple la consulta, para paginar. */
  total: number;
  /** Productos en el mínimo o críticos, para el contador de la pestaña "En alerta". */
  enAlerta: number;
  /** Total de productos sin filtros, para el contador de la pestaña "Todos". */
  totalGeneral: number;
}

/** Movimiento de Kardex: un traslado interno genera dos (salida en el origen y entrada en el destino). */
export interface Movimiento {
  /** Identificador técnico opaco del movimiento. */
  id: string;
  fecha: string;
  /** Hora `hh:mm` del registro en la zona del negocio. */
  hora?: string;
  sku: string;
  producto: string;
  tipo: 'Entrada' | 'Salida';
  cantidad: number;
  origen: 'Despacho' | 'Recepcion' | 'Ajuste' | 'Traslado';
  ubicacion: string;
  usuario: string;
}
