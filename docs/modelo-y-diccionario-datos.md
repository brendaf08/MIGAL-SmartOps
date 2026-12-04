# Modelo y diccionario de datos

El modelo y diccionario de datos de MIGAL SmartOps describe las entidades, atributos, relaciones y restricciones necesarias para almacenar y mantener la información de los procesos comerciales y operativos de la ferretería.

El diseño considera la gestión de productos, clientes, proveedores, cotizaciones, ventas, inventarios por ubicación, reservas de stock, abastecimiento, recepciones de mercadería, movimientos de Kardex y despachos. Asimismo, incluye las entidades necesarias para conservar la información obtenida mediante el procesamiento OCR de documentos.

El modelo se encuentra alineado con las clases del dominio y la arquitectura tecnológica propuesta, utilizando PostgreSQL como sistema gestor de base de datos relacional.

## Índice

- [Diagrama entidad-relación](#diagrama-entidad-relacion)
- [Entidades maestras y transaccionales](#entidades-maestras-y-transaccionales)
- [Relaciones con atributos](#relaciones-con-atributos)
- [Regla de consistencia en cantidades](#regla-consistencia-cantidades)
- [Relaciones sin atributos](#relaciones-sin-atributos)
- [Restricción de exclusividad documental](#exclusividad-documental)

<a id="diagrama-entidad-relacion"></a>

## Diagrama entidad-relación

El diagrama entidad-relación representa la organización lógica de la información de MIGAL SmartOps mediante entidades, atributos, claves y relaciones.

Se incorpora la separación entre operaciones comerciales y movimientos físicos del inventario. Las ventas conservan las cantidades comprometidas, las reservas identifican las existencias asignadas a cada venta por ubicación y los movimientos de Kardex registran las entradas y salidas físicas confirmadas.

![Diagrama entidad-relación de MIGAL SmartOps](imagenes/MIGAL-DER-01-modelo-entidad-relacion.png)

Las entidades y relaciones descritas a continuación constituyen la estructura propuesta del modelo. El diagrama se genera a partir de su [Código fuente](fuentes/der/MIGAL-DER-01-modelo-entidad-relacion.puml) y se actualiza en el mismo pull request que este documento.

### Convenciones de claves y de nomenclatura

Los tipos de atributo del diccionario se interpretan de la siguiente manera:

| Tipo de atributo | Significado en la base de datos |
| --- | --- |
| Único (PK) | Clave primaria. |
| Único | Clave alterna con restricción de unicidad (por ejemplo, `sku`, `ruc` y `username`). |
| Obligatorio (FK) | Clave foránea no nula. |
| Obligatorio (FK, único) | Clave foránea no nula con restricción de unicidad (por ejemplo, `id_cotizacion` en `Venta` e `id_venta` en `Guia_Despacho`). |
| Opcional (FK) | Clave foránea que admite nulos. |
| Condicional | Obligatorio según el estado u origen del registro. |
| Único (generado) | Clave alterna cuyo valor genera y almacena la base de datos a partir de la clave primaria (`codigo`). La aplicación no lo escribe. |
| Derivado | Valor calculado que no se almacena como columna. |

El diagrama entidad-relación subraya únicamente las claves primarias. Las claves alternas y las claves foráneas únicas se distinguen mediante este diccionario.

Los nombres de las relaciones son los de la tabla de relaciones sin atributos de este documento. El diagrama entidad-relación utiliza los mismos nombres.

<a id="codigos-de-negocio"></a>

### Códigos de negocio

Las entidades visibles para el usuario disponen del atributo `codigo`. La base de datos genera el valor y lo almacena a partir de la clave primaria, de modo que la aplicación no puede modificarlo. El código se compone de un prefijo propio de cada entidad, seguido del identificador con ceros a la izquierda hasta completar cuatro dígitos. Un identificador de más de cuatro dígitos se muestra completo y no se trunca.

| Entidad | Prefijo | Ejemplo | Clave primaria de origen |
| --- | --- | --- | --- |
| Cliente | `CLI-` | `CLI-0001` | `id_cliente` |
| Cotizacion | `COT-` | `COT-0812` | `id_cotizacion` |
| Venta | `V-` | `V-0038` | `id_venta` |
| Guia_Despacho | `D-` | `D-0031` | `id_guia` |
| Orden_Compra | `OC-` | `OC-0087` | `id_orden` |
| Orden_Recepcion | `R-` | `R-0012` | `id_recepcion` |

Cada código es único dentro de su tabla. El código constituye un dato de presentación; las relaciones entre entidades y las rutas de la interfaz de programación utilizan la clave primaria.

<a id="entidades-maestras-y-transaccionales"></a>

## Entidades maestras y transaccionales

Las entidades maestras almacenan información de referencia utilizada en diferentes operaciones del sistema. Las entidades transaccionales conservan los registros asociados a las actividades comerciales, de inventario, abastecimiento y procesamiento documental.

Los nombres de atributos utilizan la convención `snake_case`, manteniendo correspondencia con los atributos `camelCase` definidos en el modelo de clases.

### Usuario

| Atributo | Tipo de atributo | Descripción |
| --- | --- | --- |
| `id_usuario` | Único (PK) | Identificador interno del colaborador. |
| `nombres` | Simple | Nombres del usuario. |
| `apellidos` | Simple | Apellidos del usuario. |
| `username` | Único | Nombre de usuario utilizado para el inicio de sesión. |
| `password_hash` | Simple | Contraseña almacenada mediante una representación hash segura. |
| `rol` | Simple | Nivel de acceso: Administrador, Vendedor, Almacenero o Reponedor. |
| `estado_activo` | Simple | Indicador que determina si el usuario puede acceder al sistema. |
| `fecha_registro` | Simple | Fecha y hora de creación de la cuenta. |
| `fecha_actualizacion` | Opcional | Fecha y hora de la última modificación administrativa. |

La desactivación de un usuario no elimina su participación histórica en las operaciones registradas.

### Cliente

| Atributo | Tipo de atributo | Descripción |
| --- | --- | --- |
| `id_cliente` | Único (PK) | Identificador interno del cliente. |
| `codigo` | Único (generado) | Código de negocio `CLI-` seguido del identificador (`CLI-0001`). |
| `tipo_documento` | Condicional | Tipo de documento de identificación: `dni` o `ruc`. Se informa junto con `numero_documento` o se omite junto con él. |
| `numero_documento` | Condicional | Número de documento: ocho dígitos para el DNI y once dígitos para el RUC. Un mismo tipo y número no pertenece a dos clientes. |
| `nombre_razon_social` | Simple | Nombre completo o razón social del cliente. |
| `telefono_contacto` | Opcional | Número telefónico u otro contacto registrado. |
| `direccion_referencia` | Opcional | Dirección habitual o referencia del cliente, distinta de la dirección de despacho cuando corresponda. |
| `estado_activo` | Simple | Indicador de vigencia del registro del cliente. |
| `fecha_registro` | Simple | Fecha y hora de incorporación del cliente. |

Toda cotización y venta se encuentra asociada a un cliente registrado, conforme al [ADR-003](adr/adr-003-reglas-ventas-reservas-despacho.md). Las operaciones de mostrador utilizan un registro de cliente cuyo documento de identificación es opcional.

El documento de identificación se valida en la base de datos: el tipo pertenece al conjunto `dni` y `ruc`, y el número respeta su formato. La unicidad de la combinación de tipo y número se aplica solo a los clientes que informan documento, por lo que los clientes de mostrador sin documento no entran en conflicto entre sí.

### Almacen

| Atributo | Tipo de atributo | Descripción |
| --- | --- | --- |
| `id_almacen` | Único (PK) | Identificador interno de la ubicación física. |
| `nombre` | Simple | Nombre descriptivo de la tienda o almacén. |
| `tipo_ubicacion` | Simple | Clasificación de la ubicación dentro de la infraestructura de MIGAL. |
| `direccion_referencia` | Opcional | Dirección o referencia física de la ubicación. |
| `estado_activo` | Simple | Indicador de disponibilidad de la ubicación para operaciones de inventario. |

El modelo permite diferenciar las existencias mantenidas en la tienda principal y en los dos almacenes adicionales de MIGAL.

### Categoria

| Atributo | Tipo de atributo | Descripción |
| --- | --- | --- |
| `id_categoria` | Único (PK) | Identificador interno de la categoría o subcategoría. |
| `nombre` | Simple | Denominación de la categoría, como `Cemento y aglomerantes`. Es única dentro de un mismo padre. |
| `id_categoria_padre` | Opcional (FK) | Referencia a la categoría de nivel superior. Las categorías de primer nivel no la contienen. |
| `aprobacion_automatica` | Simple | Indicador que determina si la viabilidad de abastecimiento de los productos de la categoría se aprueba automáticamente cuando existe stock insuficiente. |
| `estado_activo` | Simple | Indicador de vigencia de la categoría. |

La jerarquía de productos consta de dos niveles. Las categorías de primer nivel agrupan a sus subcategorías, y los productos se asignan a una categoría mediante `id_categoria`. La categoría efectiva de un producto es la subcategoría a la que pertenece; si la categoría asignada no tiene subcategorías, ella es la categoría efectiva.

La unicidad del nombre se aplica sobre la combinación de `id_categoria_padre` y `nombre`, tratando el padre nulo como un valor único. Una categoría no puede ser su propia categoría padre.

Las categorías con `aprobacion_automatica` verdadero son `Cemento y aglomerantes`, `Agregados`, `Ladrillos y bloques` y `Fierro y acero de construcción`. Las demás categorías tienen este indicador en falso.

### Producto

| Atributo | Tipo de atributo | Descripción |
| --- | --- | --- |
| `id_producto` | Único (PK) | Identificador interno del producto en el catálogo maestro. |
| `sku` | Único | Código oficial y estandarizado del producto. |
| `nombre_oficial` | Simple | Denominación utilizada dentro del catálogo maestro. |
| `descripcion` | Opcional | Características y especificaciones adicionales del producto. |
| `unidad_medida` | Simple | Unidad de manejo, como bolsa, unidad, kilogramo o metro. |
| `precio_referencial` | Simple | Precio comercial de referencia utilizado como apoyo en cotizaciones y ventas. |
| `stock_minimo` | Simple | Umbral utilizado para generar alertas de reposición. |
| `estado_activo` | Simple | Indicador de vigencia del producto. |
| `id_categoria` | Obligatorio (FK) | Categoría asignada al producto. Su indicador `aprobacion_automatica` determina la viabilidad de abastecimiento aplicable. |
| `marca` | Opcional | Marca comercial del producto. |
| `presentacion` | Opcional | Presentación o formato de comercialización. |
| `fecha_registro` | Simple | Fecha de incorporación al catálogo. |
| `fecha_actualizacion` | Opcional | Fecha de la última modificación. |

El nivel mínimo de stock constituye un umbral de alerta y no una cantidad protegida que impida reservar existencias disponibles.

### Venta

| Atributo | Tipo de atributo | Descripción |
| --- | --- | --- |
| `id_venta` | Único (PK) | Identificador interno de la venta aprobada. |
| `codigo` | Único (generado) | Código de negocio `V-` seguido del identificador. |
| `id_cotizacion` | Obligatorio (FK, único) | Referencia a la cotización aceptada y validada que origina la venta. |
| `id_cliente` | Obligatorio (FK) | Referencia al cliente asociado a la venta. |
| `id_usuario_responsable` | Obligatorio (FK) | Usuario responsable del registro comercial. |
| `fecha_venta` | Simple | Fecha y hora de aprobación y registro de la venta. |
| `descuento` | Simple | Descuento monetario general aplicado a la operación. |
| `total_venta` | Derivado | Importe calculado a partir de los detalles y descuentos correspondientes. |
| `estado` | Simple | Situación operativa: pendiente de abastecimiento, pendiente de despacho, lista para despacho, despachada o cancelada. |
| `fecha_cancelacion` | Opcional | Fecha y hora de cancelación, cuando corresponda. |
| `motivo_cancelacion` | Condicional | Justificación obligatoria cuando la venta es cancelada. |
| `id_usuario_autorizante` | Condicional (FK) | Usuario que autoriza la cancelación. Obligatorio cuando la venta es cancelada. |

La entidad `Venta` representa el pedido comercial aprobado y conserva su relación con la cotización de origen. No se incorpora una entidad `Pedido` independiente.

El registro de la venta puede producirse aunque no exista stock suficiente, siempre que la operación haya sido aceptada por el cliente y validada comercialmente por MIGAL.

Los estados de la venta y sus transiciones son los siguientes:

| Estado | Condición | Transiciones permitidas |
| --- | --- | --- |
| Pendiente de abastecimiento | Existen cantidades sin reservar. | Pendiente de despacho, Cancelada. |
| Pendiente de despacho | Todas las cantidades están reservadas y no se emitió la guía de despacho. | Lista para despacho, Cancelada. |
| Lista para despacho | La guía de despacho está emitida. | Despachada, Cancelada. |
| Despachada | Se confirmó la salida física. Estado final. | Ninguna. |
| Cancelada | Cancelada antes del despacho. Estado final. | Ninguna. |

La cantidad comprometida se conserva en los detalles de venta. Las existencias disponibles se reservan según la ubicación, mientras que las cantidades faltantes quedan pendientes de abastecimiento.

El registro comercial no genera movimientos físicos de salida de Kardex.

La cancelación antes del despacho exige `motivo_cancelacion`, `fecha_cancelacion` e `id_usuario_autorizante`, libera las reservas activas y no genera movimientos de Kardex.

Cuando la cancelación se produce con la venta en estado lista para despacho, la guía de despacho emitida pasa a estado anulada. La anulación no genera movimientos de Kardex, pues la salida física no se había confirmado.

### Cotizacion

| Atributo | Tipo de atributo | Descripción |
| --- | --- | --- |
| `id_cotizacion` | Único (PK) | Identificador interno de la cotización. |
| `codigo` | Único (generado) | Código de negocio `COT-` seguido del identificador. |
| `id_cliente` | Obligatorio (FK) | Referencia al cliente destinatario de la propuesta comercial. |
| `id_usuario_responsable` | Obligatorio (FK) | Usuario responsable de elaborar la cotización. |
| `fecha_emision` | Simple | Fecha y hora de emisión. |
| `fecha_vencimiento` | Simple | Fecha límite de vigencia de la propuesta. |
| `condiciones_comerciales` | Opcional | Condiciones de precio, atención y otros términos comerciales aplicables. |
| `descuento` | Simple | Descuento monetario general aplicado a la cotización. |
| `estado` | Simple | Estado comercial de la cotización, considerando emisión, aceptación, validación, rechazo o vencimiento. |
| `total_cotizacion` | Derivado | Importe calculado a partir de los productos, cantidades, precios y descuentos. |
| `fecha_aceptacion_cliente` | Opcional | Fecha y hora en que se registra la aceptación del cliente. |
| `fecha_validacion_migal` | Opcional | Fecha y hora de validación de viabilidad por MIGAL. |
| `origen_rechazo` | Condicional | Parte que rechaza la cotización: `cliente` o `migal`. Obligatorio cuando el estado es rechazada. |
| `id_usuario_rechazo` | Condicional (FK) | Usuario que registra el rechazo. Obligatorio cuando el estado es rechazada. |
| `fecha_rechazo` | Condicional | Fecha y hora del rechazo. Obligatoria cuando el estado es rechazada. |
| `motivo_rechazo` | Condicional | Motivo del rechazo, no vacío. Obligatorio cuando el estado es rechazada. |

La conversión de una cotización a venta requiere la aceptación del cliente y la validación de viabilidad comercial.

El rechazo por el cliente procede desde el estado emitida y puede registrarlo el personal de ventas o el Administrador. El rechazo por MIGAL procede desde el estado aceptada y solo puede registrarlo el Administrador. Ambos son estados finales; el registro del rechazo no reserva ni libera existencias.

Cuando exista stock insuficiente, la evaluación de abastecimiento considera la categoría efectiva del producto, según lo descrito en la entidad `Categoria`. Si el indicador `aprobacion_automatica` de esa categoría es verdadero, la viabilidad de abastecimiento se aprueba automáticamente. Esta regla se aplica a las categorías Cemento y aglomerantes, Agregados, Ladrillos y bloques y Fierro y acero de construcción; las demás categorías requieren evaluación de la propietaria responsable.

Los estados de la cotización y sus transiciones son los siguientes:

| Estado | Descripción | Transiciones permitidas |
| --- | --- | --- |
| Emitida | Propuesta registrada y vigente. | Aceptada, Rechazada, Vencida. |
| Aceptada | El cliente aceptó la propuesta. | Validada, Rechazada (MIGAL determina que no es viable), Vencida. |
| Validada | MIGAL validó la viabilidad comercial. Puede convertirse en una venta. | Vencida, si no se convirtió antes de `fecha_vencimiento`. |
| Rechazada | Estado final. | Ninguna. |
| Vencida | Estado final. | Ninguna. |

La conversión de una cotización validada en venta no cambia su estado; la existencia de la venta indica que fue convertida.

### Guia_Despacho

| Atributo | Tipo de atributo | Descripción |
| --- | --- | --- |
| `id_guia` | Único (PK) | Identificador interno de la guía u orden de despacho. |
| `codigo` | Único (generado) | Código de negocio `D-` seguido del identificador. |
| `id_venta` | Obligatorio (FK, único) | Referencia a la venta que origina el despacho. |
| `direccion_entrega` | Simple | Dirección o ubicación de destino de la mercadería. |
| `fecha_despacho` | Opcional | Fecha programada para la salida o entrega. |
| `estado` | Simple | Situación del documento: preparación, emitida, salida confirmada, entregada o anulada. |
| `fecha_emision` | Simple | Fecha y hora de generación de la guía. |
| `fecha_salida_real` | Condicional | Fecha y hora en que se confirma la salida física de la mercadería. Obligatoria cuando el estado es salida confirmada o entregada. En anulada puede omitirse, pero se informa junto con `id_usuario_responsable` o se omite junto con él. |
| `id_usuario_responsable` | Condicional (FK) | Usuario que confirma la salida física. Obligatorio cuando el estado es salida confirmada o entregada. |
| `fecha_entrega` | Condicional | Fecha y hora en que se registra la entrega al cliente. Obligatoria cuando el estado es entregada y nula en los demás estados. |
| `fecha_primera_impresion` | Opcional | Fecha y hora de la primera impresión de la guía. Se informa junto con `id_usuario_primera_impresion` o se omite junto con él. |
| `id_usuario_primera_impresion` | Condicional (FK) | Usuario que registra la primera impresión. |

Una venta puede generar como máximo una guía de despacho.

La guía anulada conserva su registro y no puede reactivarse. Sus transiciones son: emitida a anulada, cuando la venta se cancela en lista para despacho. La salida confirmada y la entrega no admiten anulación.

La confirmación de la salida física exige identificar al usuario responsable (RNF-10, RF-USR-04).

La entrega al cliente registra `fecha_entrega` y cambia el estado de salida confirmada a entregada.

La primera impresión no exige motivo y queda registrada en la guía; cada impresión posterior se registra en `Reimpresion_Guia` con su motivo.

La emisión o impresión de la guía no modifica el inventario. La salida de Kardex se registra cuando se confirma físicamente el despacho completo de la mercadería.

### Reimpresion_Guia

| Atributo | Tipo de atributo | Descripción |
| --- | --- | --- |
| `id_reimpresion` | Único (PK) | Identificador interno de la reimpresión. |
| `id_guia` | Obligatorio (FK) | Referencia a la guía reimpresa. |
| `id_usuario` | Obligatorio (FK) | Usuario que registra la reimpresión. |
| `fecha_reimpresion` | Simple | Fecha y hora de la reimpresión. |
| `motivo` | Simple | Justificación de la reimpresión, no vacía. |

La reimpresión registra cada impresión adicional de la guía con su motivo obligatorio. No modifica el estado de la guía ni el inventario, y no genera movimientos de Kardex.

El registro es de solo anexión: no se modifican ni se eliminan reimpresiones, de acuerdo con el mismo criterio aplicado a `Movimiento_Kardex`.

### Orden_Compra

| Atributo | Tipo de atributo | Descripción |
| --- | --- | --- |
| `id_orden` | Único (PK) | Identificador interno de la orden de compra. |
| `codigo` | Único (generado) | Código de negocio `OC-` seguido del identificador. |
| `id_proveedor` | Obligatorio (FK) | Referencia al proveedor registrado y activo al momento de crear la orden. |
| `id_usuario_responsable` | Obligatorio (FK) | Usuario responsable del registro de la compra. |
| `fecha_emision` | Simple | Fecha y hora de emisión. |
| `estado` | Simple | Estado de cumplimiento: Pendiente, Parcial o Completada. |
| `fecha_entrega_estimada` | Opcional | Fecha referencial de entrega acordada con el proveedor. |
| `observaciones` | Opcional | Información adicional relacionada con la operación. |
| `modalidad_pago` | Opcional | Condición de pago registrada con fines informativos. |

El registro de una orden de compra no incrementa automáticamente las existencias. Las entradas de Kardex se originan cuando el personal responsable confirma la recepción física.

### Orden_Recepcion

| Atributo | Tipo de atributo | Descripción |
| --- | --- | --- |
| `id_recepcion` | Único (PK) | Identificador interno de la recepción. |
| `codigo` | Único (generado) | Código de negocio `R-` seguido del identificador. |
| `id_orden` | Obligatorio (FK) | Referencia a la orden de compra de origen. |
| `id_usuario_responsable` | Obligatorio (FK) | Usuario responsable del registro y validación de la recepción. |
| `fecha_recepcion` | Simple | Fecha en que se recibe físicamente la mercadería. |
| `estado` | Simple | Estado de la recepción: Pendiente o Validada. |
| `fecha_validacion` | Opcional | Fecha y hora de confirmación de cantidades recibidas. |
| `observaciones` | Opcional | Diferencias, incidencias u observaciones de recepción. |

Una orden de compra puede relacionarse con varias recepciones cuando el proveedor entrega la mercadería en diferentes oportunidades.

Las cantidades recibidas se registran en `Detalle_Recepcion` y generan movimientos de entrada únicamente cuando se confirma la recepción.

### Movimiento_Kardex

| Atributo | Tipo de atributo | Descripción |
| --- | --- | --- |
| `id_movimiento` | Único (PK) | Identificador interno del movimiento. |
| `id_inventario` | Obligatorio (FK) | Referencia al producto y almacén afectados. |
| `fecha_hora` | Simple | Momento en que se registra el movimiento físico. |
| `tipo_operacion` | Simple | Clasificación del movimiento como Entrada o Salida. |
| `cantidad` | Simple | Cantidad positiva de unidades afectadas. |
| `motivo` | Condicional | Justificación requerida especialmente para ajustes, mermas o traslados. |
| `id_usuario_responsable` | Obligatorio (FK) | Usuario responsable de registrar la operación. |
| `origen_movimiento` | Simple | Origen de la operación: Despacho, Recepcion, Ajuste o Traslado. |
| `id_guia` | Opcional (FK) | Referencia a la guía cuando el movimiento proviene de un despacho. |
| `id_recepcion` | Opcional (FK) | Referencia a la recepción cuando el movimiento corresponde a una entrada de abastecimiento. |
| `referencia_traslado` | Opcional | Identificador compartido por los movimientos de salida y entrada de un traslado interno. |
| `id_movimiento_corregido` | Opcional (FK) | Referencia al movimiento que corrige, cuando el registro es un movimiento compensatorio. |

Los movimientos de Kardex representan variaciones reales del inventario físico. El registro es de solo anexión: no se modifican ni se eliminan movimientos. Una corrección se registra como un movimiento compensatorio de tipo opuesto, con origen Ajuste, motivo obligatorio y referencia al movimiento corregido.

Cada movimiento se vincula a un inventario específico, evitando registrar separadamente referencias redundantes a producto y almacén cuando ambos ya se encuentran identificados mediante `id_inventario`.

Los movimientos asociados a despachos y recepciones deben conservar la referencia a su operación de origen. Los movimientos de origen Ajuste exigen motivo y no tienen referencia de operación. Los movimientos de origen Traslado exigen `referencia_traslado`: cada referencia agrupa exactamente una salida y una entrada de igual cantidad y del mismo producto, en inventarios distintos. Los traslados internos se registran mediante una salida del almacén de origen y una entrada en el almacén de destino, vinculadas por una misma referencia.

### Proveedor

| Atributo | Tipo de atributo | Descripción |
| --- | --- | --- |
| `id_proveedor` | Único (PK) | Identificador interno del proveedor. |
| `ruc` | Único | Registro Único de Contribuyentes del proveedor. |
| `razon_social` | Simple | Razón social del proveedor. |
| `contacto` | Simple | Información de contacto, como teléfono o correo electrónico. |
| `condiciones` | Opcional | Condiciones comerciales generales del proveedor. |
| `estado_activo` | Simple | Indicador que determina si el proveedor puede utilizarse en nuevas compras. |
| `fecha_registro` | Simple | Fecha y hora de incorporación del proveedor. |

La desactivación de un proveedor impide utilizarlo en nuevas órdenes de compra, sin eliminar las relaciones históricas con operaciones anteriores.

### Documento_Digital

| Atributo | Tipo de atributo | Descripción |
| --- | --- | --- |
| `id_documento` | Único (PK) | Identificador interno del documento cargado. |
| `ruta_archivo` | Simple | Ruta o referencia al archivo JPG, PNG o PDF almacenado. |
| `nombre_archivo` | Simple | Nombre original del archivo cargado, sin ruta. Obligatorio y no vacío. |
| `tamano_bytes` | Simple | Tamaño del archivo en bytes. Obligatorio y mayor que cero. |
| `fecha_subida` | Simple | Fecha y hora de carga del documento. |
| `fecha_encolado` | Simple | Fecha y hora del último envío al servicio de OCR. Coincide con `fecha_subida` en la carga, se actualiza en cada reprocesamiento y no puede ser anterior a `fecha_subida`. |
| `estado_procesamiento` | Simple | Estado de procesamiento: Pendiente, Procesado OCR o Validado. |
| `codigo_error` | Condicional | Código del error de procesamiento: `DOCUMENTO_ILEGIBLE` o `SERVICIO_NO_DISPONIBLE`. Solo se informa mientras el estado es pendiente. |
| `tipo_documento` | Simple | Clasificación funcional del archivo: `solicitud_cliente` o `documento_recepcion`. |
| `id_usuario` | Obligatorio (FK) | Referencia al usuario que cargó el documento. |
| `id_cotizacion` | Opcional (FK) | Referencia a la cotización para la cual se utiliza el documento como fuente de información. |
| `id_recepcion` | Opcional (FK) | Referencia a la recepción para la cual se utiliza el documento como apoyo documental. |
| `fecha_eliminacion` | Opcional | Fecha y hora de la eliminación lógica del documento. No puede ser anterior a `fecha_subida`. |

Un documento digital puede utilizarse como entrada para preparar una cotización o apoyar el registro de una recepción.

La eliminación de un documento es lógica. Al eliminarlo, se registra `fecha_eliminacion`, el documento y sus elementos extraídos se excluyen de las consultas habituales y la fila se conserva. La aplicación no elimina filas de documentos ni de detalles extraídos; la eliminación física se reserva a los datos de desarrollo, conforme al [ADR-005](adr/adr-005-base-de-datos.md).

La extracción de información no genera automáticamente ventas, recepciones confirmadas ni movimientos físicos de inventario.

### Detalle_Extraido

| Atributo | Tipo de atributo | Descripción |
| --- | --- | --- |
| `id_detalle_extraido` | Único (PK) | Identificador interno del elemento extraído. |
| `id_documento` | Obligatorio (FK) | Referencia al documento del cual se obtuvo la información. |
| `texto_crudo` | Simple | Texto original identificado mediante OCR. |
| `cantidad_leida` | Opcional | Cantidad interpretada durante el procesamiento. Cuando se informa, es igual o mayor que cero. |
| `id_producto` | Opcional (FK) | Producto del catálogo maestro asociado al elemento mediante Fuzzy Matching o validación manual. |
| `texto_corregido` | Opcional | Texto modificado o normalizado por el usuario responsable. |
| `sku_sugerido` | Opcional | SKU propuesto por el procesamiento OCR a partir del texto identificado. Es una sugerencia que no se asocia al producto hasta su confirmación. |
| `confianza` | Opcional | Grado de confianza del reconocimiento, expresado entre 0 y 1. |
| `cantidad_corregida` | Opcional | Cantidad fijada por el usuario responsable durante la revisión. Cuando se informa, es igual o mayor que cero. `cantidad_leida` conserva la lectura original del OCR. |
| `requiere_revision` | Simple | Indicador que señala que el elemento debe revisarse antes de utilizarse. Se crea en falso. |
| `descartado` | Simple | Indicador que señala que el elemento fue descartado en la revisión. Se crea en falso. |

La asociación con `Producto` puede permanecer vacía hasta que exista una coincidencia confiable y se confirme su validez.

El resultado del procesamiento OCR constituye información preliminar que requiere revisión antes de utilizarse en una operación definitiva.

### Conversacion_Agente

| Atributo | Tipo de atributo | Descripción |
| --- | --- | --- |
| `id_conversacion` | Único (PK) | Identificador interno de la conversación. |
| `id_usuario` | Obligatorio (FK) | Usuario propietario de la conversación. |
| `titulo` | Simple | Título generado a partir del primer mensaje. No puede estar vacío y admite hasta 200 caracteres. |
| `fecha_creacion` | Simple | Fecha y hora de creación de la conversación. |
| `fecha_ultimo_mensaje` | Simple | Fecha y hora del último mensaje agregado. Ordena el listado de conversaciones. |

Cada conversación pertenece a un único usuario. Solo el propietario puede consultarla o eliminarla. Las conversaciones no son entidades de negocio: no referencian inventario, ventas ni movimientos de Kardex, y su eliminación es física, como se describe en la sección de consideraciones de integridad.

### Mensaje_Agente

| Atributo | Tipo de atributo | Descripción |
| --- | --- | --- |
| `id_mensaje` | Único (PK) | Identificador interno del mensaje. |
| `id_conversacion` | Obligatorio (FK) | Conversación a la que pertenece el mensaje. |
| `rol` | Simple | Autor del mensaje: `usuario` o `agente`. |
| `texto` | Simple | Contenido del mensaje. No puede estar vacío. |
| `incierta` | Simple | Indicador que señala que la información disponible no basta para responder. Solo aplica a mensajes del agente; en los mensajes del usuario es falso. |
| `herramientas` | Simple | Arreglo JSON de las herramientas invocadas para responder, en orden de ejecución. Cada elemento contiene el nombre, los parámetros, el resumen y el código de error, que es nulo cuando la herramienta se ejecutó correctamente. Vacío en los mensajes del usuario. |
| `referencias` | Simple | Arreglo JSON de los registros de negocio consultados, con su tipo, identificador y código. Vacío en los mensajes del usuario. |
| `fecha` | Simple | Fecha y hora del mensaje. |

Los mensajes se ordenan por `fecha` dentro de su conversación. El agente no modifica mensajes existentes: un mensaje se elimina únicamente junto con su conversación.

**Excepción a la eliminación restringida.** El [ADR-005](adr/adr-005-base-de-datos.md) exige la acción `RESTRICT` en las claves foráneas. La relación entre `Conversacion_Agente` y `Mensaje_Agente` utiliza `ON DELETE CASCADE`, porque la eliminación de una conversación por el usuario borra sus mensajes de forma física. Los mensajes no son entidades de negocio y su conservación no aporta trazabilidad operativa. La relación con `Usuario` conserva `RESTRICT`.

<a id="relaciones-con-atributos"></a>

## Relaciones con atributos

Las relaciones con atributos representan asociaciones entre entidades que requieren almacenar información adicional, como cantidades, precios, estados y ubicaciones.

Estas asociaciones se implementan mediante tablas intermedias, permitiendo representar adecuadamente las relaciones de muchos a muchos y conservar los datos correspondientes a cada operación.

| Relación | Entidades que une | Atributos propios | Cardinalidad |
| --- | --- | --- | --- |
| `Inventario` | Producto + Almacen | `id_inventario` (PK)<br>`id_producto` (FK)<br>`id_almacen` (FK)<br>`cantidad_fisica` (Simple)<br>`cantidad_reservada` (Derivado)<br>`cantidad_libre` (Derivado) | Muchos a muchos resuelta mediante Inventario. Un producto puede encontrarse en múltiples almacenes y cada almacén puede contener distintos productos. Cada combinación producto-almacén es única (restricción de unicidad sobre `id_producto` e `id_almacen`). |
| `Reserva_Stock` | Detalle_Venta + Inventario | `id_reserva` (PK)<br>`id_detalle_venta` (FK)<br>`id_inventario` (FK)<br>`id_producto` (FK)<br>`cantidad_reservada` (Simple)<br>`estado` (Simple: activa, liberada o consumida)<br>`fecha_reserva` (Simple)<br>`fecha_cierre` (Condicional)<br>`id_usuario_responsable` (FK) | Una línea de venta puede tener múltiples reservas y un inventario puede estar asociado a reservas de diferentes ventas. Cada reserva corresponde a una línea y ubicación determinadas. |
| `Detalle_Venta` | Venta + Producto | `id_detalle_venta` (PK)<br>`id_venta` (FK)<br>`id_producto` (FK)<br>`cantidad_vendida` (Simple)<br>`precio_unitario` (Simple)<br>`subtotal_detalle` (Derivado)<br>`cantidad_reservada_actual` (Derivado)<br>`cantidad_pendiente_abastecimiento` (Derivado) | Muchos a muchos resuelta mediante Detalle_Venta. Una venta contiene uno o varios productos y un producto puede aparecer en distintas ventas. |
| `Detalle_Cotizacion` | Cotizacion + Producto | `id_cotizacion` (PK, FK)<br>`id_producto` (PK, FK)<br>`cantidad_cotizada` (Simple)<br>`precio_unitario` (Simple)<br>`subtotal_detalle` (Derivado) | Muchos a muchos. Una cotización puede incluir varios productos y un producto puede estar presente en diferentes cotizaciones. |
| `Detalle_Compra` | Orden_Compra + Producto | `id_orden` (PK, FK)<br>`id_producto` (PK, FK)<br>`cantidad_comprada` (Simple)<br>`costo_unitario` (Simple)<br>`subtotal_detalle` (Derivado)<br>`cantidad_pendiente_recepcion` (Derivado) | Muchos a muchos. Una orden de compra contiene uno o varios productos y un producto puede ser solicitado en distintas órdenes. |
| `Detalle_Recepcion` | Orden_Recepcion + Producto + Almacen | `id_recepcion` (PK, FK)<br>`id_producto` (PK, FK)<br>`id_almacen_destino` (PK, FK)<br>`cantidad_recibida` (Simple) | Una recepción puede incluir varios productos y distribuir sus cantidades entre diferentes ubicaciones. Un producto puede aparecer en múltiples recepciones. |
| `Catalogo_Proveedor` | Proveedor + Producto | `id_proveedor` (PK, FK)<br>`id_producto` (PK, FK)<br>`precio_compra` (Simple)<br>`plazo_entrega_referencial_dias` (Opcional)<br>`fecha_actualizacion_precio` (Opcional) | Muchos a muchos. Un proveedor puede suministrar diferentes productos y un producto puede encontrarse asociado a varios proveedores. |
| `Coincidencia_Detalle` | Detalle_Extraido + Producto | `id_coincidencia` (PK)<br>`id_detalle_extraido` (FK)<br>`id_producto` (FK)<br>`similitud` (Simple)<br>`posicion` (Simple) | Muchos a muchos. Un elemento extraído puede tener varios productos candidatos y un producto puede ser candidato de varios elementos. Un producto aparece una vez por elemento y cada posición es única dentro del elemento. |

### Consideraciones de las relaciones

**Claves foráneas.** Las claves foráneas de las tablas de relaciones con atributos son obligatorias, salvo que su descripción indique lo contrario.

**Inventario.** La combinación de producto y almacén debe ser única. `cantidad_fisica` representa las unidades existentes, mientras que `cantidad_reservada` y `cantidad_libre` son cantidades calculadas a partir de las reservas activas.

**Reserva_Stock.** Cada registro identifica una cantidad de un producto comprometida para una línea de venta desde una ubicación específica. Se consideran los estados Activa, Liberada y Consumida, conservando el historial de asignaciones. Toda reserva se crea en estado Activa. Pasa a Consumida cuando se confirma el despacho, en la misma transacción que la salida de Kardex, o a Liberada cuando se cancela la venta. Consumida y Liberada son estados finales y `fecha_cierre` se registra en ambas transiciones. `fecha_cierre` es obligatoria en los estados finales y nula mientras la reserva se encuentra activa. El atributo `id_producto` coincide con el producto de la línea de venta y con el del inventario: la reserva se vincula a `Detalle_Venta` mediante la pareja (`id_detalle_venta`, `id_producto`) y a `Inventario` mediante la pareja (`id_inventario`, `id_producto`), de modo que una reserva no puede corresponder a un producto distinto del de su línea.

**Detalle_Venta.** `cantidad_vendida` representa la cantidad comprometida comercialmente. No equivale a la cantidad físicamente despachada. Las cantidades reservadas y pendientes se obtienen a partir de los registros de reservas y del estado operativo de la venta.

**Detalle_Recepcion.** La inclusión de `id_almacen_destino` permite registrar el ingreso de productos a diferentes ubicaciones físicas sin perder la referencia a la recepción de origen.

**Catalogo_Proveedor.** Conserva las asociaciones entre productos y proveedores, junto con información comercial referencial. La selección y evaluación final de condiciones de abastecimiento permanece bajo responsabilidad del personal autorizado de MIGAL.

**Coincidencia_Detalle.** Registra los productos candidatos que el procesamiento OCR propone para un elemento extraído, con su similitud (un valor entre 0 y 1) y su posición en la lista de sugerencias. Las coincidencias son sugerencias: la asociación confirmada permanece en `id_producto` de `Detalle_Extraido`, que se registra únicamente tras la validación humana. Cada coincidencia pertenece a un único elemento extraído.

Los atributos derivados se calculan con las siguientes fórmulas:

```text
subtotal_detalle (cotización, venta) = cantidad × precio_unitario
subtotal_detalle (compra)            = cantidad_comprada × costo_unitario

total_cotizacion = SUM(subtotal_detalle) - descuento
total_venta      = SUM(subtotal_detalle) - descuento

cantidad_pendiente_recepcion =
    cantidad_comprada
    - SUM(cantidad_recibida de las recepciones validadas de la orden para el mismo producto)
```

`Detalle_Recepcion` no referencia a `Detalle_Compra`: su vínculo se establece mediante la orden de la recepción y el producto.

Los atributos marcados como derivados corresponden a valores calculados y no requieren almacenarse como columnas físicas independientes, salvo que una necesidad técnica posterior justifique su persistencia controlada.

<a id="regla-consistencia-cantidades"></a>

## Regla de consistencia en cantidades

El modelo distingue tres magnitudes principales del inventario: cantidad física, cantidad reservada y cantidad libre.

La cantidad física corresponde a las existencias registradas para un producto en una ubicación determinada.

La cantidad reservada corresponde a la suma de reservas activas asignadas a ese inventario.

La cantidad libre representa las existencias físicas que todavía pueden comprometerse en nuevas ventas.

Las relaciones de cálculo son:

```text
cantidad_reservada = SUM(cantidades de reservas activas)

cantidad_libre = cantidad_fisica - cantidad_reservada
```

Para cada línea de venta:

```text
cantidad_reservada_actual = SUM(reservas activas del detalle)

cantidad_pendiente_abastecimiento =
    cantidad_vendida - cantidad_reservada_actual
```

El cálculo de faltantes se aplica durante la preparación de una venta activa. Una venta despachada o cancelada no debe interpretarse nuevamente como pendiente de abastecimiento debido al cierre de sus reservas.

### Restricciones de cantidades

Se establecen las siguientes reglas:

- La cantidad física de un inventario no puede ser negativa.
- La suma de reservas activas no puede superar la cantidad física correspondiente.
- La cantidad reservada de una línea de venta no puede exceder su cantidad comprometida.
- Las reservas deben corresponder al mismo producto del detalle de venta.
- La creación de reservas no modifica las existencias físicas ni genera movimientos de Kardex.
- El registro de una orden de compra no incrementa el inventario.
- La confirmación de una recepción física genera los movimientos de entrada correspondientes.
- La confirmación de un despacho completo genera los movimientos de salida correspondientes.
- Una venta no puede despacharse mientras existan cantidades sin cobertura suficiente.
- Las operaciones de reserva, recepción, traslado, cancelación y despacho deben mantener integridad transaccional.

### Control de concurrencia

Cuando varias ventas soliciten simultáneamente existencias de un mismo producto, el sistema deberá controlar las operaciones de reserva para evitar comprometer una cantidad superior al stock libre.

Las operaciones que modifiquen el inventario se realizarán mediante transacciones y mecanismos de bloqueo adecuados, verificando las cantidades disponibles antes de confirmar los cambios.

Asimismo, la confirmación de una recepción o despacho deberá impedir que una misma operación genere movimientos duplicados ante solicitudes repetidas.

<a id="relaciones-sin-atributos"></a>

## Relaciones sin atributos

Las relaciones sin atributos representan asociaciones directas entre entidades que no requieren información adicional propia. Se implementan mediante claves foráneas y restricciones de integridad referencial.

| Relación | Entidades que une | Lógica y cardinalidad |
| --- | --- | --- |
| Registra | Usuario + Venta | Un usuario puede registrar múltiples ventas; cada venta corresponde a un usuario responsable. |
| Emite | Usuario + Cotizacion | Un usuario puede emitir múltiples cotizaciones; cada cotización conserva un único responsable de registro. |
| Registra_Movimiento | Usuario + Movimiento_Kardex | Un usuario puede registrar múltiples movimientos; cada movimiento identifica un único responsable. |
| Registra_Compra | Usuario + Orden_Compra | Un usuario puede registrar múltiples órdenes de compra; cada orden conserva un responsable. |
| Registra_Recepcion | Usuario + Orden_Recepcion | Un usuario puede registrar múltiples recepciones; cada recepción conserva un responsable. |
| Solicita_Cotizacion | Cliente + Cotizacion | Un cliente puede tener cero o múltiples cotizaciones; cada cotización corresponde a un único cliente según el diseño propuesto. |
| Realiza_Venta | Cliente + Venta | Un cliente puede tener cero o múltiples ventas; cada venta corresponde a un único cliente según el diseño propuesto. |
| Se_Convierte_En | Cotizacion + Venta | Una cotización aceptada y validada puede originar como máximo una venta. Toda venta debe proceder de una única cotización. |
| Genera | Venta + Guia_Despacho | Una venta puede generar cero o una guía de despacho; toda guía corresponde obligatoriamente a una venta. |
| Afecta | Inventario + Movimiento_Kardex | Un inventario puede registrar múltiples movimientos; cada movimiento afecta a un único inventario identificado por producto y ubicación. |
| Genera_Salida | Guia_Despacho + Movimiento_Kardex | Una guía con salida física confirmada puede originar múltiples movimientos de salida, según los productos y ubicaciones utilizados. Cada movimiento de despacho se vincula a una única guía. |
| Genera_Ingreso | Orden_Recepcion + Movimiento_Kardex | Una recepción validada puede generar múltiples movimientos de entrada. Cada movimiento de recepción se vincula a una única recepción de origen. |
| Tiene_Ordenes | Proveedor + Orden_Compra | Un proveedor puede tener cero o múltiples órdenes de compra; cada orden corresponde a un único proveedor. |
| Deriva_En | Orden_Compra + Orden_Recepcion | Una orden de compra puede originar cero o múltiples recepciones; cada recepción corresponde a una única orden de compra. |
| Registra_Reserva | Usuario + Reserva_Stock | Un usuario puede registrar múltiples reservas; cada reserva identifica a un único usuario responsable. |
| Corrige | Movimiento_Kardex + Movimiento_Kardex | Un movimiento puede ser corregido por cero o múltiples movimientos compensatorios; cada movimiento compensatorio corrige a un único movimiento. |
| Sube | Usuario + Documento_Digital | Un usuario puede cargar múltiples documentos; cada documento identifica a un único usuario responsable. |
| Contiene | Documento_Digital + Detalle_Extraido | Un documento puede contener cero o múltiples elementos extraídos; cada detalle pertenece a un único documento. |
| Asociado | Producto + Detalle_Extraido | Un producto puede asociarse a múltiples detalles extraídos; cada detalle puede asociarse opcionalmente a un único producto. |
| Origina_Cotizacion | Documento_Digital + Cotizacion | Un documento puede utilizarse como fuente principal de una cotización; la asociación es opcional en ambos extremos. |
| Apoya_Recepcion | Documento_Digital + Orden_Recepcion | Un documento puede utilizarse para precargar una recepción; la asociación es opcional en ambos extremos. |
| Clasifica | Categoria + Producto | Una categoría puede clasificar cero o múltiples productos; cada producto pertenece a una única categoría. |
| Contiene_Subcategoria | Categoria + Categoria | Una categoría puede contener cero o múltiples subcategorías; cada subcategoría tiene como máximo una categoría padre. |
| Registra_Rechazo | Usuario + Cotizacion | Un usuario puede registrar el rechazo de múltiples cotizaciones; cada cotización rechazada identifica un único usuario que lo registra. |
| Tiene_Reimpresiones | Guia_Despacho + Reimpresion_Guia | Una guía puede reimprimirse cero o múltiples veces; cada reimpresión corresponde a una única guía. |
| Registra_Impresion | Usuario + Guia_Despacho | Un usuario puede registrar la primera impresión de múltiples guías; cada guía impresa identifica al usuario que la registra. |
| Registra_Reimpresion | Usuario + Reimpresion_Guia | Un usuario puede registrar múltiples reimpresiones; cada reimpresión identifica un único usuario. |
| Tiene_Conversaciones | Usuario + Conversacion_Agente | Un usuario puede tener cero o múltiples conversaciones con el agente; cada conversación pertenece a un único usuario. |
| Contiene_Mensajes | Conversacion_Agente + Mensaje_Agente | Una conversación puede contener cero o múltiples mensajes; cada mensaje pertenece a una única conversación. Su eliminación es en cascada (excepción descrita en Mensaje_Agente). |

### Consideraciones de cardinalidad

La relación entre `Cotizacion` y `Venta` conserva una cardinalidad de uno a cero o uno desde la cotización, debido a que no todas las cotizaciones se convierten en ventas.

La relación entre `Venta` y `Guia_Despacho` también es de uno a cero o uno, puesto que una venta puede encontrarse pendiente de abastecimiento o de despacho.

En las relaciones con `Movimiento_Kardex`, el origen de la operación determina la referencia correspondiente. Los movimientos por recepción y despacho poseen vínculos diferentes de los utilizados para ajustes o traslados internos.

Las relaciones entre `Cliente`, `Cotizacion` y `Venta` deben mantener la coherencia de identificación del cliente. Una venta originada en una cotización conserva el mismo cliente de referencia.

Las asociaciones de reservas y detalles comerciales se encuentran descritas en la sección de relaciones con atributos, por lo que no se duplican como relaciones independientes.

<a id="exclusividad-documental"></a>

## Restricción de exclusividad de Documento_Digital

La entidad `Documento_Digital` permite conservar la relación entre un archivo procesado y la operación para la cual se utiliza como fuente de información.

Un documento puede clasificarse como entrada principal de uno de los siguientes procesos:

- Elaboración de una cotización a partir de una solicitud del cliente.
- Precarga de una recepción de mercadería a partir de documentación del proveedor.

Las relaciones `Origina_Cotizacion` y `Apoya_Recepcion` son mutuamente excluyentes para un mismo documento cuando este se utiliza como documento principal de la operación.

Por ello, se establece que `id_cotizacion` e `id_recepcion` no deben contener simultáneamente referencias válidas dentro de un mismo registro.

Ambos campos pueden permanecer vacíos mientras el archivo se encuentra pendiente de revisión o asociación a una operación definitiva.

No se contempla una relación de origen directo entre `Documento_Digital` y `Venta`, debido a que toda venta debe generarse a partir de una cotización previamente aceptada y validada.

La información extraída mediante OCR y Fuzzy Matching constituye una precarga sujeta a validación humana. Su procesamiento no debe generar automáticamente movimientos de inventario, órdenes de recepción confirmadas ni ventas aprobadas.

## Consideraciones de integridad del modelo

Para mantener la consistencia entre las entidades y los procesos del sistema, se consideran las siguientes restricciones generales:

- Los identificadores principales de las entidades deben ser únicos.
- Los códigos de negocio se generan a partir de la clave primaria y son únicos en su tabla (V11).
- Un rechazo de cotización registra su origen, el usuario, la fecha y un motivo no vacío. Las reimpresiones de guía son de solo anexión (V12).
- El documento de identificación de un cliente se informa completo o se omite. El DNI tiene ocho dígitos y el RUC, once, y un mismo tipo y número no pertenece a dos clientes (V11).
- El SKU de Producto, el username de Usuario y el RUC de Proveedor deben mantener restricciones de unicidad.
- La combinación de producto y almacén en Inventario debe ser única.
- Toda Venta debe encontrarse asociada a una Cotizacion aceptada y validada.
- Una Cotizacion puede originar como máximo una Venta.
- Una Venta puede generar como máximo una Guia_Despacho.
- Las reservas activas no deben superar las existencias físicas de un inventario.
- Los movimientos de Kardex deben identificar el inventario afectado y la operación que los originó.
- Las cancelaciones anteriores al despacho deben liberar las reservas y conservar el motivo y la autorización correspondiente.
- Todo producto debe pertenecer a una única categoría, y el nombre de una categoría es único dentro de su mismo padre.
- Los registros históricos deben conservarse cuando se desactiven clientes, proveedores, productos o usuarios.
- Un documento digital se elimina de forma lógica: `fecha_eliminacion` no puede anteceder a `fecha_subida` (V13).
- Un código de error de procesamiento solo se registra mientras el documento se encuentra pendiente (V13).
- Un elemento extraído no repite un producto entre sus coincidencias ni una posición dentro de ellas (V13).
- El último encolado de un documento digital no puede anteceder a su carga: `fecha_encolado` es igual o posterior a `fecha_subida` (V16).
- Las conversaciones y los mensajes del agente de IA son de solo lectura sobre el negocio: no referencian inventario, ventas ni movimientos de Kardex, y el agente no genera operaciones de escritura (V14).
- La eliminación de una conversación por su propietario es física y borra sus mensajes en cascada. La de un usuario queda restringida mientras conserve conversaciones (V14).
- Los movimientos de inventario y las reservas deben ejecutarse mediante operaciones transaccionales consistentes.

Para la implementación en PostgreSQL se propone utilizar tipos numéricos exactos, como `NUMERIC(14,3)` para cantidades y `NUMERIC(14,2)` para importes. Los registros temporales que requieran trazabilidad podrán utilizar `TIMESTAMPTZ`.

Las reglas de unicidad, claves foráneas, restricciones de cantidad y validaciones de estado deberán aplicarse mediante mecanismos de base de datos y de la capa de negocio, según corresponda.

La autorización de cancelaciones requiere conservar evidencia del usuario autorizante, la fecha, la operación y el motivo. El esquema de auditoría persistente correspondiente deberá precisarse antes de considerar completamente implementada esta responsabilidad.

Las reglas de reserva parcial, despacho único y completo, obligatoriedad del cliente, origen de la venta y salida de Kardex se establecen en el [ADR-003](adr/adr-003-reglas-ventas-reservas-despacho.md). Los requerimientos, los casos de uso y la matriz de trazabilidad se alinean con dicho ADR. Permanece pendiente únicamente la confirmación de la reserva parcial con el docente.

## Tablas técnicas

Las tablas técnicas sostienen mecanismos del sistema y no representan entidades de negocio. No forman parte del diagrama entidad-relación.

### Idempotencia

Guarda el resultado de las operaciones que exigen la cabecera `Idempotency-Key` ([ADR-009](adr/adr-009-ajustes-seguridad-y-componentes-contrato.md) y [ADR-010](adr/adr-010-estrategia-implementacion-backend.md)).

| Atributo | Tipo de atributo | Descripción |
| --- | --- | --- |
| `id_idempotencia` | Único (PK) | Identificador interno del registro. |
| `clave` | Simple | Valor de la cabecera `Idempotency-Key`, no vacío, de hasta 100 caracteres. |
| `id_usuario` | Obligatorio (FK) | Usuario que realizó la solicitud. |
| `operacion` | Simple | Operación invocada, por ejemplo `POST /inventario/traslados`. |
| `huella` | Simple | Resumen SHA-256 de la solicitud, en hexadecimal minúsculas. |
| `estado_http` | Condicional | Estado HTTP de la respuesta guardada. Nulo mientras la operación está en curso. |
| `respuesta` | Condicional | Cuerpo de la respuesta guardada, en JSON. Presente junto con `estado_http`. |
| `fecha_creacion` | Simple | Momento del registro. |
| `fecha_expiracion` | Simple | Momento a partir del cual el registro puede eliminarse. Es 24 horas posterior a la creación. |

La combinación de usuario, operación y clave es única. Una solicitud repetida con la misma huella devuelve la respuesta guardada; con otra huella responde `IDEMPOTENCIA_CONFLICTO`. Los registros vencidos se eliminan de forma periódica.
