# ADR-015: Control de impresión de la orden de despacho

## Contexto

El flujo alternativo 1 del CU-06 exige advertir cuando una venta ya tiene una orden de despacho y pedir una validación adicional para reimprimirla, a fin de evitar despachos físicos duplicados (RF-DES-03). La API registraba las reimpresiones con motivo (migración V12), pero la interfaz conectada no ofrecía un camino para llegar a esa operación y el documento se imprimía sin restricción. El sistema tampoco conservaba si una guía ya se había impreso, por lo que no podía distinguir la primera impresión de las siguientes.

## Decisión

1. La guía conserva `fecha_primera_impresion` e `id_usuario_primera_impresion`, informados juntos u omitidos juntos (migración V22).
2. La primera impresión no exige motivo y se registra con `POST /guias-despacho/{id}/impresion`. Una guía ya impresa responde `IMPRESION_YA_REGISTRADA`; una guía anulada, `TRANSICION_NO_PERMITIDA`.
3. Toda impresión posterior exige registrar una reimpresión con su motivo (`POST /guias-despacho/{id}/reimpresiones`), reservada al Almacenero.
4. La primera impresión corresponde a quien puede despachar la guía: el Almacenero, o el Vendedor en los retiros en tienda. El Administrador consulta el documento sin imprimirlo.
5. La interfaz autoriza una sola impresión por registro. Fuera de esa autorización, la hoja no se imprime, tampoco desde el menú del navegador.
6. Las guías con la salida confirmada o entregadas antes de la migración se consideran impresas. Las pendientes conservan una impresión libre.

## Justificación

- Cumple el flujo alternativo 1 con un dato persistente, independiente de la sesión o del equipo desde el que se imprima.
- No modifica el estado de la guía, el inventario ni el Kardex (RF-DES-05).
- El bloqueo de la fila evita que dos solicitudes simultáneas obtengan ambas la impresión libre.

## Alternativas consideradas

| Alternativa | Motivo de descarte |
| --- | --- |
| Autorizar sin motivo solo la impresión inmediata a la emisión, sin cambiar la base de datos | Pide motivo a órdenes que nunca se imprimieron y registra reimpresiones que no lo son. |
| Mantener la impresión libre y limitar el motivo al listado | No impide imprimir de nuevo desde la ficha de la orden. |

## Consecuencias

**Favorables:**

- Cada copia adicional queda asociada a un usuario, una fecha y un motivo.

**Desfavorables:**

- El navegador no informa si el diálogo de impresión se cancela: la impresión queda registrada aunque no se obtenga el documento, y la siguiente exige motivo.
- El control reside en la interfaz y en el registro. Una captura de pantalla del documento no se puede impedir.

## Referencias

- [Especificación del CU-06](../especificaciones-casos-de-uso.md#cu-06)
- [Contrato del módulo de despacho](../../backend/api/modulos/despacho.yaml)
- [Migración V22](../../database/migraciones/V22__registrar_primera_impresion_guia.sql)
- [Modelo y diccionario de datos](../modelo-y-diccionario-datos.md)
