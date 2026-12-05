package com.migal.smartops.inventario.service;

import com.migal.smartops.comun.errores.CodigoError;
import com.migal.smartops.comun.errores.ErrorDeNegocio;
import com.migal.smartops.comun.web.Ordenamiento;
import com.migal.smartops.inventario.model.OrigenMovimiento;
import com.migal.smartops.inventario.model.TipoOperacion;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Consultas de inventario (CU-04 y CU-07): disponibilidad, existencias por producto, alertas de stock y Kardex.
 * Son operaciones de solo lectura que no generan movimientos. El stock libre es la existencia física menos las
 * reservas activas, y el nivel de alerta se calcula sobre él: crítico si es igual o inferior a cero, mínimo si es
 * igual o inferior al stock mínimo y normal en otro caso.
 */
@Service
public class ConsultaInventarioService {

	/** Zona horaria con la que se interpretan los rangos de fechas del Kardex. */
	static final ZoneId ZONA = ZoneId.of("America/Lima");

	/** Campos ordenables del Kardex en el contrato, asociados a su columna. */
	private static final Map<String, String> ORDEN_KARDEX = Map.of("fecha", "m.fecha_hora", "sku", "p.sku",
			"cantidad", "m.cantidad");

	/** Existencias de un producto en una ubicación. */
	public record ExistenciaUbicacion(long ubicacionId, String nombre, BigDecimal fisica, BigDecimal reservada,
			BigDecimal libre) {
	}

	/** Existencias de un producto, consolidadas y por ubicación. */
	public record ProductoExistencias(long productoId, String sku, String nombre, String categoria, String unidad,
			BigDecimal stockMinimo, BigDecimal fisico, BigDecimal reservado, BigDecimal libre, BigDecimal planificado,
			BigDecimal faltanteVentas, LocalDate proximaLlegada, BigDecimal precioReferencial, String nivelAlerta, List<ExistenciaUbicacion> ubicaciones) {
	}

	/** Producto en nivel crítico o mínimo, con lo que falta para alcanzar el stock mínimo. */
	public record AlertaStock(long productoId, String sku, String nombre, String unidad, BigDecimal stockMinimo,
			BigDecimal libre, BigDecimal faltante, String nivelAlerta) {
	}

	/**
	 * Producto que falta para atender las ventas pendientes de abastecimiento: la cantidad vendida menos la reservada,
	 * lo que ya está pedido en órdenes de compra abiertas y lo que resta por cubrir con una nueva compra.
	 */
	public record FaltanteVenta(long productoId, String sku, String nombre, String unidad, BigDecimal faltante,
			BigDecimal planificado, long ventas, List<OrigenFaltante> origenes) {
	}

	/** Venta que origina parte de un faltante: su cliente, su fecha, la fecha en que se requiere y lo que falta. */
	public record OrigenFaltante(long ventaId, String ventaCodigo, long cotizacionId, String cotizacionCodigo, String cliente, java.time.Instant fechaVenta,
			java.time.LocalDate fechaEntregaRequerida, BigDecimal faltante) {
	}

	/** Página de disponibilidad con los totales del catálogo sin filtros. */
	public record Disponibilidad(Page<ProductoExistencias> pagina, long enAlerta, long totalGeneral) {
	}

	private static final String BASE = """
			WITH stock AS (
			    SELECT p.id_producto, p.sku, p.nombre_oficial, c.id_categoria, c.id_categoria_padre,
			           c.nombre AS categoria, p.unidad_medida, p.stock_minimo, p.precio_referencial,
			           COALESCE(SUM(v.cantidad_fisica), 0)    AS fisico,
			           COALESCE(SUM(v.cantidad_reservada), 0) AS reservado,
			           -- Planificado: lo pendiente de recibir en las órdenes de compra pendientes o parciales.
			           COALESCE((SELECT SUM(GREATEST(dc.cantidad_comprada - COALESCE((
			                         SELECT SUM(dr.cantidad_recibida)
			                           FROM detalle_recepcion dr
			                           JOIN orden_recepcion orr ON orr.id_recepcion = dr.id_recepcion
			                          WHERE orr.id_orden = dc.id_orden AND dr.id_producto = dc.id_producto
			                            AND orr.estado = 'validada'), 0), 0))
			                       FROM detalle_compra dc
			                       JOIN orden_compra oc ON oc.id_orden = dc.id_orden
			                      WHERE dc.id_producto = p.id_producto
			                        AND oc.estado IN ('pendiente', 'parcial')), 0) AS planificado,
			           -- Lo que las ventas pendientes de abastecimiento ya reclaman de ese producto.
			           COALESCE((SELECT SUM(dv.cantidad_vendida - COALESCE((
			                         SELECT SUM(rs.cantidad_reservada)
			                           FROM reserva_stock rs
			                          WHERE rs.id_detalle_venta = dv.id_detalle_venta AND rs.estado = 'activa'), 0))
			                       FROM detalle_venta dv
			                       JOIN venta vp ON vp.id_venta = dv.id_venta
			                      WHERE dv.id_producto = p.id_producto
			                        AND vp.estado = 'pendiente_abastecimiento'), 0) AS faltante_ventas,
			           -- Fecha estimada más próxima de llegada entre las órdenes de compra abiertas del producto.
			           (SELECT MIN(oe.fecha_entrega_estimada)
			              FROM detalle_compra de
			              JOIN orden_compra oe ON oe.id_orden = de.id_orden
			             WHERE de.id_producto = p.id_producto
			               AND oe.estado IN ('pendiente', 'parcial')) AS proxima_llegada
			      FROM producto p
			      JOIN categoria c ON c.id_categoria = p.id_categoria
			      LEFT JOIN inventario i ON i.id_producto = p.id_producto
			      LEFT JOIN v_disponibilidad_inventario v ON v.id_inventario = i.id_inventario
			     WHERE %s
			     GROUP BY p.id_producto, c.id_categoria
			), nivelado AS (
			    SELECT s.*, s.fisico - s.reservado AS libre,
			           CASE WHEN s.fisico - s.reservado <= 0 THEN 'critico'
			                WHEN s.fisico - s.reservado <= s.stock_minimo THEN 'minimo'
			                ELSE 'normal' END AS nivel
			      FROM stock s
			)
			""";

	private static final String BASE_ACTIVOS = BASE.formatted("p.estado_activo");
	private static final String BASE_UN_PRODUCTO = BASE.formatted("p.id_producto = :id");

	private final JdbcClient jdbc;

	public ConsultaInventarioService(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/**
	 * Lista los productos activos con su disponibilidad, ordenados por SKU. El filtro de categoría incluye a sus
	 * subcategorías. Los totales {@code enAlerta} y {@code totalGeneral} no dependen de los filtros.
	 */
	@Transactional(readOnly = true)
	public Disponibilidad disponibilidad(String q, String sku, Long idCategoria, boolean soloAlerta, int page,
			int pageSize) {
		String filtros = """
				WHERE (CAST(:q AS text) IS NULL OR sku ILIKE '%' || CAST(:q AS text) || '%'
				       OR nombre_oficial ILIKE '%' || CAST(:q AS text) || '%')
				  AND (CAST(:sku AS text) IS NULL OR sku = CAST(:sku AS text))
				  AND (CAST(:categoria AS bigint) IS NULL OR id_categoria = CAST(:categoria AS bigint)
				       OR id_categoria_padre = CAST(:categoria AS bigint))
				  AND (NOT :soloAlerta OR nivel <> 'normal')
				""";
		String texto = q == null || q.isBlank() ? null : q.trim();
		String clave = sku == null || sku.isBlank() ? null : sku.trim();

		long total = jdbc.sql(BASE_ACTIVOS + "SELECT count(*) FROM nivelado " + filtros)
				.param("q", texto).param("sku", clave).param("categoria", idCategoria).param("soloAlerta", soloAlerta)
				.query(Long.class).single();
		List<ProductoExistencias> items = jdbc.sql(BASE_ACTIVOS + "SELECT * FROM nivelado " + filtros
						+ " ORDER BY sku LIMIT :limite OFFSET :desplazamiento")
				.param("q", texto).param("sku", clave).param("categoria", idCategoria).param("soloAlerta", soloAlerta)
				.param("limite", pageSize).param("desplazamiento", (long) (page - 1) * pageSize)
				.query((rs, n) -> new ProductoExistencias(rs.getLong("id_producto"), rs.getString("sku"),
						rs.getString("nombre_oficial"), rs.getString("categoria"), rs.getString("unidad_medida"),
						rs.getBigDecimal("stock_minimo"), rs.getBigDecimal("fisico"), rs.getBigDecimal("reservado"),
						rs.getBigDecimal("libre"), rs.getBigDecimal("planificado"), rs.getBigDecimal("faltante_ventas"),
						rs.getObject("proxima_llegada", LocalDate.class), rs.getBigDecimal("precio_referencial"), rs.getString("nivel"), List.of()))
				.list();
		Map<Long, List<ExistenciaUbicacion>> ubicaciones = ubicaciones(items.stream().map(ProductoExistencias::productoId).toList());
		List<ProductoExistencias> completos = items.stream().map(p -> conUbicaciones(p, ubicaciones)).toList();

		long[] totales = jdbc.sql(BASE_ACTIVOS + "SELECT count(*) AS total, count(*) FILTER (WHERE nivel <> 'normal') AS alerta FROM nivelado")
				.query((rs, n) -> new long[] {rs.getLong("total"), rs.getLong("alerta")}).single();
		return new Disponibilidad(new PageImpl<>(completos, PageRequest.of(page - 1, pageSize), total), totales[1],
				totales[0]);
	}

	/** Productos que faltan para las ventas pendientes de abastecimiento, de mayor a menor faltante. */
	@Transactional(readOnly = true)
	public List<FaltanteVenta> faltantesDeVentas() {
		Map<Long, List<OrigenFaltante>> origenes = new java.util.LinkedHashMap<>();
		jdbc.sql("""
				SELECT dv.id_producto, v.id_venta, v.codigo AS venta_codigo, v.id_cotizacion, c.codigo AS cotizacion_codigo,
				       cl.nombre_razon_social, v.fecha_venta, v.fecha_entrega_requerida, dv.cantidad_vendida - COALESCE(r.reservada, 0) AS faltante
				  FROM venta v
				  JOIN cotizacion c ON c.id_cotizacion = v.id_cotizacion
				  JOIN cliente cl ON cl.id_cliente = v.id_cliente
				  JOIN detalle_venta dv ON dv.id_venta = v.id_venta
				  LEFT JOIN (SELECT id_detalle_venta, SUM(cantidad_reservada) AS reservada
				               FROM reserva_stock WHERE estado = 'activa' GROUP BY id_detalle_venta) r
				         ON r.id_detalle_venta = dv.id_detalle_venta
				 WHERE v.estado = 'pendiente_abastecimiento'
				   AND dv.cantidad_vendida - COALESCE(r.reservada, 0) > 0
				 ORDER BY v.fecha_entrega_requerida NULLS LAST, v.fecha_venta, v.id_venta
				""")
				.query((rs, n) -> {
					java.sql.Date entrega = rs.getDate("fecha_entrega_requerida");
					origenes.computeIfAbsent(rs.getLong("id_producto"), k -> new java.util.ArrayList<>())
							.add(new OrigenFaltante(rs.getLong("id_venta"), rs.getString("venta_codigo"), rs.getLong("id_cotizacion"),
									rs.getString("cotizacion_codigo"),
									rs.getString("nombre_razon_social"), rs.getTimestamp("fecha_venta").toInstant(),
									entrega == null ? null : entrega.toLocalDate(), rs.getBigDecimal("faltante")));
					return null;
				}).list();
		return jdbc.sql("""
				SELECT p.id_producto, p.sku, p.nombre_oficial, p.unidad_medida,
				       SUM(dv.cantidad_vendida - COALESCE(r.reservada, 0)) AS faltante,
				       COUNT(DISTINCT v.id_venta) AS ventas,
				       COALESCE((SELECT SUM(GREATEST(dc.cantidad_comprada - COALESCE((
				                     SELECT SUM(dr.cantidad_recibida)
				                       FROM detalle_recepcion dr
				                       JOIN orden_recepcion orr ON orr.id_recepcion = dr.id_recepcion
				                      WHERE orr.id_orden = dc.id_orden AND dr.id_producto = dc.id_producto
				                        AND orr.estado = 'validada'), 0), 0))
				                   FROM detalle_compra dc
				                   JOIN orden_compra oc ON oc.id_orden = dc.id_orden
				                  WHERE dc.id_producto = p.id_producto
				                    AND oc.estado IN ('pendiente', 'parcial')), 0) AS planificado
				  FROM venta v
				  JOIN detalle_venta dv ON dv.id_venta = v.id_venta
				  JOIN producto p ON p.id_producto = dv.id_producto
				  LEFT JOIN (SELECT id_detalle_venta, SUM(cantidad_reservada) AS reservada
				               FROM reserva_stock WHERE estado = 'activa' GROUP BY id_detalle_venta) r
				         ON r.id_detalle_venta = dv.id_detalle_venta
				 WHERE v.estado = 'pendiente_abastecimiento'
				 GROUP BY p.id_producto, p.sku, p.nombre_oficial, p.unidad_medida
				HAVING SUM(dv.cantidad_vendida - COALESCE(r.reservada, 0)) > 0
				 ORDER BY faltante DESC, p.sku
				 LIMIT 200
				""")
				.query((rs, n) -> new FaltanteVenta(rs.getLong("id_producto"), rs.getString("sku"),
						rs.getString("nombre_oficial"), rs.getString("unidad_medida"), rs.getBigDecimal("faltante"),
						rs.getBigDecimal("planificado"), rs.getLong("ventas"),
						origenes.getOrDefault(rs.getLong("id_producto"), List.of())))
				.list();
	}

	/** Existencias de un producto, activo o no, consolidadas y por ubicación. */
	@Transactional(readOnly = true)
	public ProductoExistencias existencias(long idProducto) {
		ProductoExistencias producto = jdbc.sql(BASE_UN_PRODUCTO + "SELECT * FROM nivelado").param("id", idProducto)
				.query((rs, n) -> new ProductoExistencias(rs.getLong("id_producto"), rs.getString("sku"),
						rs.getString("nombre_oficial"), rs.getString("categoria"), rs.getString("unidad_medida"),
						rs.getBigDecimal("stock_minimo"), rs.getBigDecimal("fisico"), rs.getBigDecimal("reservado"),
						rs.getBigDecimal("libre"), rs.getBigDecimal("planificado"), rs.getBigDecimal("faltante_ventas"),
						rs.getObject("proxima_llegada", LocalDate.class), rs.getBigDecimal("precio_referencial"), rs.getString("nivel"), List.of()))
				.optional()
				.orElseThrow(() -> new ErrorDeNegocio(CodigoError.RECURSO_NO_ENCONTRADO, "El producto no existe."));
		return conUbicaciones(producto, ubicaciones(List.of(idProducto)));
	}

	/**
	 * Lista los productos activos en alerta. El orden es fijo: crítico antes que mínimo, mayor faltante primero y
	 * SKU ascendente.
	 *
	 * @param nivel {@code critico}, {@code minimo} o {@code null} para ambos
	 */
	@Transactional(readOnly = true)
	public Page<AlertaStock> alertas(String nivel, int page, int pageSize) {
		if (nivel != null && !nivel.equals("critico") && !nivel.equals("minimo")) {
			throw new ErrorDeNegocio(CodigoError.VALIDACION_FALLIDA, "El nivel debe ser critico o minimo.");
		}
		String filtro = "WHERE nivel <> 'normal' AND (CAST(:nivel AS text) IS NULL OR nivel = CAST(:nivel AS text)) ";
		long total = jdbc.sql(BASE_ACTIVOS + "SELECT count(*) FROM nivelado " + filtro).param("nivel", nivel)
				.query(Long.class).single();
		List<AlertaStock> items = jdbc.sql(BASE_ACTIVOS + "SELECT * FROM nivelado " + filtro
						+ " ORDER BY (nivel = 'critico') DESC, stock_minimo - libre DESC, sku LIMIT :limite OFFSET :desplazamiento")
				.param("nivel", nivel).param("limite", pageSize).param("desplazamiento", (long) (page - 1) * pageSize)
				.query((rs, n) -> new AlertaStock(rs.getLong("id_producto"), rs.getString("sku"),
						rs.getString("nombre_oficial"), rs.getString("unidad_medida"), rs.getBigDecimal("stock_minimo"),
						rs.getBigDecimal("libre"),
						rs.getBigDecimal("stock_minimo").subtract(rs.getBigDecimal("libre")).max(BigDecimal.ZERO),
						rs.getString("nivel")))
				.list();
		return new PageImpl<>(items, PageRequest.of(page - 1, pageSize), total);
	}

	/**
	 * Consulta el Kardex del más reciente al más antiguo. Todos los filtros son opcionales y combinables; el
	 * rango de fechas es inclusivo y se interpreta en la zona horaria de Lima.
	 */
	@Transactional(readOnly = true)
	public Page<MovimientoDetalle> kardex(String q, String sku, Long idUbicacion, String tipoOperacion, String origen,
			LocalDate desde, LocalDate hasta, int page, int pageSize) {
		return kardex(q, sku, idUbicacion, tipoOperacion, origen, desde, hasta, null, page, pageSize);
	}

	/** Igual que {@link #kardex(String, String, Long, String, String, LocalDate, LocalDate, int, int)}, limitado a los movimientos de una recepción. */
	@Transactional(readOnly = true)
	public Page<MovimientoDetalle> kardex(String q, String sku, Long idUbicacion, String tipoOperacion, String origen,
			LocalDate desde, LocalDate hasta, Long idRecepcion, int page, int pageSize) {
		return kardex(q, sku, idUbicacion, tipoOperacion, origen, desde, hasta, idRecepcion, null, null, page, pageSize);
	}

	/**
	 * Igual que el anterior, y además limitado a los movimientos de una guía de despacho o a una lista de movimientos
	 * concretos (por ejemplo, los que acaba de registrar una operación).
	 */
	@Transactional(readOnly = true)
	public Page<MovimientoDetalle> kardex(String q, String sku, Long idUbicacion, String tipoOperacion, String origen,
			LocalDate desde, LocalDate hasta, Long idRecepcion, Long idGuia, List<Long> idsMovimiento, int page,
			int pageSize) {
		return kardex(q, sku, idUbicacion, tipoOperacion, origen, desde, hasta, idRecepcion, idGuia, idsMovimiento, null,
				page, pageSize);
	}

	/** Igual que el anterior, con el criterio de ordenamiento del contrato ({@code campo:direccion,...}). */
	@Transactional(readOnly = true)
	public Page<MovimientoDetalle> kardex(String q, String sku, Long idUbicacion, String tipoOperacion, String origen,
			LocalDate desde, LocalDate hasta, Long idRecepcion, Long idGuia, List<Long> idsMovimiento, String orden,
			int page, int pageSize) {
		String ordenSql = ordenDelKardex(orden, page, pageSize);
		boolean conIds = idsMovimiento != null && !idsMovimiento.isEmpty();
		List<Long> ids = conIds ? idsMovimiento : List.of(-1L);
		String tipo = tipoOperacion == null ? null : normalizar(TipoOperacion.class, tipoOperacion).valor();
		String origenValor = origen == null ? null : normalizar(OrigenMovimiento.class, origen).valor();
		if (desde != null && hasta != null && hasta.isBefore(desde)) {
			throw new ErrorDeNegocio(CodigoError.VALIDACION_FALLIDA, "La fecha hasta no puede ser anterior a desde.");
		}
		OffsetDateTime inicio = desde == null ? null : desde.atStartOfDay(ZONA).toOffsetDateTime();
		OffsetDateTime fin = hasta == null ? null : hasta.plusDays(1).atStartOfDay(ZONA).toOffsetDateTime();
		String filtros = """
				WHERE (CAST(:q AS text) IS NULL OR p.sku ILIKE '%' || CAST(:q AS text) || '%'
				       OR p.nombre_oficial ILIKE '%' || CAST(:q AS text) || '%')
				  AND (CAST(:sku AS text) IS NULL OR p.sku = CAST(:sku AS text))
				  AND (CAST(:ubicacion AS bigint) IS NULL OR i.id_almacen = CAST(:ubicacion AS bigint))
				  AND (CAST(:tipo AS text) IS NULL OR m.tipo_operacion = CAST(:tipo AS text))
				  AND (CAST(:origen AS text) IS NULL OR m.origen_movimiento = CAST(:origen AS text))
				  AND (CAST(:desde AS timestamptz) IS NULL OR m.fecha_hora >= CAST(:desde AS timestamptz))
				  AND (CAST(:hasta AS timestamptz) IS NULL OR m.fecha_hora < CAST(:hasta AS timestamptz))
				  AND (CAST(:recepcion AS bigint) IS NULL OR m.id_recepcion = CAST(:recepcion AS bigint))
				  AND (CAST(:guia AS bigint) IS NULL OR m.id_guia = CAST(:guia AS bigint))
				  AND (NOT :conIds OR m.id_movimiento IN (:ids))
				""";
		String union = """
				  FROM movimiento_kardex m
				  JOIN inventario i ON i.id_inventario = m.id_inventario
				  JOIN producto p ON p.id_producto = i.id_producto
				""";
		String texto = q == null || q.isBlank() ? null : q.trim();
		String clave = sku == null || sku.isBlank() ? null : sku.trim();
		long total = jdbc.sql("SELECT count(*) " + union + filtros)
				.param("q", texto).param("sku", clave).param("ubicacion", idUbicacion).param("tipo", tipo)
				.param("origen", origenValor).param("desde", inicio).param("hasta", fin).param("recepcion", idRecepcion).param("guia", idGuia).param("conIds", conIds).param("ids", ids)
				.query(Long.class).single();
		List<MovimientoDetalle> items = jdbc.sql("""
				SELECT m.id_movimiento, m.fecha_hora, p.id_producto, p.sku, p.nombre_oficial, m.tipo_operacion,
				       m.cantidad, m.origen_movimiento, i.id_almacen, m.id_usuario_responsable, m.motivo,
				       m.id_guia, m.id_recepcion, m.referencia_traslado, m.id_movimiento_corregido
				""" + union + filtros + ordenSql + " LIMIT :limite OFFSET :desplazamiento")
				.param("q", texto).param("sku", clave).param("ubicacion", idUbicacion).param("tipo", tipo)
				.param("origen", origenValor).param("desde", inicio).param("hasta", fin).param("recepcion", idRecepcion).param("guia", idGuia).param("conIds", conIds).param("ids", ids)
				.param("limite", pageSize).param("desplazamiento", (long) (page - 1) * pageSize)
				.query((rs, n) -> new MovimientoDetalle(rs.getLong("id_movimiento"),
						rs.getObject("fecha_hora", OffsetDateTime.class).toInstant(), rs.getLong("id_producto"),
						rs.getString("sku"), rs.getString("nombre_oficial"),
						TipoOperacion.de(rs.getString("tipo_operacion")), rs.getBigDecimal("cantidad"),
						OrigenMovimiento.de(rs.getString("origen_movimiento")), rs.getLong("id_almacen"),
						rs.getLong("id_usuario_responsable"), rs.getString("motivo"), nulable(rs.getObject("id_guia")),
						nulable(rs.getObject("id_recepcion")), (UUID) rs.getObject("referencia_traslado"),
						nulable(rs.getObject("id_movimiento_corregido"))))
				.list();
		return new PageImpl<>(items, PageRequest.of(page - 1, pageSize), total);
	}

	/**
	 * Cláusula ORDER BY del Kardex. Las columnas provienen de la lista blanca, nunca del texto recibido. El
	 * identificador desempata en el mismo sentido que el primer criterio, para que la paginación sea estable.
	 */
	private static String ordenDelKardex(String orden, int page, int pageSize) {
		Sort sort = Ordenamiento.paginacion(page, pageSize, orden, ORDEN_KARDEX,
				Sort.by(Sort.Order.desc("m.fecha_hora"))).getSort();
		String criterios = sort.stream().map(o -> o.getProperty() + " " + o.getDirection().name())
				.collect(Collectors.joining(", "));
		return " ORDER BY " + criterios + ", m.id_movimiento " + sort.iterator().next().getDirection().name();
	}

	private static Long nulable(Object valor) {
		return valor == null ? null : ((Number) valor).longValue();
	}

	private static <E extends Enum<E>> E normalizar(Class<E> tipo, String valor) {
		try {
			return Enum.valueOf(tipo, valor.toUpperCase());
		} catch (IllegalArgumentException e) {
			throw new ErrorDeNegocio(CodigoError.VALIDACION_FALLIDA, "El valor '" + valor + "' no es válido.");
		}
	}

	private Map<Long, List<ExistenciaUbicacion>> ubicaciones(List<Long> idsProducto) {
		Map<Long, List<ExistenciaUbicacion>> porProducto = new LinkedHashMap<>();
		if (idsProducto.isEmpty()) {
			return porProducto;
		}
		jdbc.sql("""
				SELECT i.id_producto, a.id_almacen, a.nombre, v.cantidad_fisica, v.cantidad_reservada, v.cantidad_libre
				  FROM inventario i
				  JOIN almacen a ON a.id_almacen = i.id_almacen
				  JOIN v_disponibilidad_inventario v ON v.id_inventario = i.id_inventario
				 WHERE i.id_producto IN (:ids)
				 ORDER BY i.id_producto, (lower(a.tipo_ubicacion) NOT LIKE 'tienda%'), a.id_almacen
				""").param("ids", idsProducto)
				.query((rs, n) -> {
					porProducto.computeIfAbsent(rs.getLong("id_producto"), k -> new ArrayList<>())
							.add(new ExistenciaUbicacion(rs.getLong("id_almacen"), rs.getString("nombre"),
									rs.getBigDecimal("cantidad_fisica"), rs.getBigDecimal("cantidad_reservada"),
									rs.getBigDecimal("cantidad_libre")));
					return null;
				}).list();
		return porProducto;
	}

	private static ProductoExistencias conUbicaciones(ProductoExistencias p, Map<Long, List<ExistenciaUbicacion>> mapa) {
		return new ProductoExistencias(p.productoId(), p.sku(), p.nombre(), p.categoria(), p.unidad(), p.stockMinimo(),
				p.fisico(), p.reservado(), p.libre(), p.planificado(), p.faltanteVentas(), p.proximaLlegada(), p.precioReferencial(),
				p.nivelAlerta(),
				mapa.getOrDefault(p.productoId(), List.of()));
	}
}
