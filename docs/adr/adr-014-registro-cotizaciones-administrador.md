# ADR-014: Registro de cotizaciones por el Administrador

## Contexto

El contrato de la API reservaba la emisión, la modificación y el duplicado de cotizaciones al rol Vendedor (RF-COT-01, CU-09). La interfaz oculta las acciones que el backend rechaza, por lo que un usuario con rol Administrador veía el módulo de Cotizaciones sin ninguna opción para registrar una cotización a mano. El mismo rol ya puede registrar la venta directa (ADR-009, decisión 8), que genera una cotización en la misma operación.

El Administrador corresponde a la propietaria del negocio, que atiende cotizaciones además de validar su viabilidad (ADR-008).

## Decisión

1. Los roles Vendedor y Administrador pueden emitir (`POST /cotizaciones`), modificar (`PUT /cotizaciones/{id}`) y duplicar (`POST /cotizaciones/{id}/duplicado`) cotizaciones.
2. La aceptación del cliente, la división de una cotización y su conversión en venta continúan reservadas al Vendedor.
3. La validación de viabilidad continúa reservada al Administrador.
4. El resto de los permisos del Administrador no cambia.

## Justificación

- Resuelve la falta de una vía de registro manual para el Administrador sin ampliar los demás flujos operativos.
- Mantiene la separación entre quien registra la aceptación del cliente y quien valida la viabilidad.
- Las reglas de negocio de la emisión no cambian: cliente registrado y activo, al menos un producto y sin efecto sobre las existencias (RF-COT-02, RF-COT-08).

## Alternativas consideradas

| Alternativa | Motivo de descarte |
| --- | --- |
| Mantener el registro solo para el Vendedor | Obliga al Administrador a usar otra cuenta para atender una cotización. |
| Conceder al Administrador todas las acciones del Vendedor | Permite que una sola persona emita, acepte, valide y convierta una cotización sin intervención de otro rol. |
| Usar el rol de demostración (ADR-013) | Es una cuenta de presentación, desactivada por defecto, y no corresponde a un rol del negocio. |

## Consecuencias

**Favorables:**

- El Administrador registra cotizaciones desde el módulo correspondiente.
- La carga de un documento con OCR con destino a una cotización queda disponible de punta a punta para el Administrador.

**Desfavorables:**

- Una misma persona puede emitir una cotización y validar su viabilidad. La aceptación del cliente, registrada por un Vendedor, se mantiene como control intermedio.
- Una cotización emitida por el Administrador requiere un Vendedor para registrar la aceptación y convertirla en venta.

## Referencias

- [ADR-008](adr-008-ajustes-contrato-api.md)
- [ADR-009](adr-009-ajustes-seguridad-y-componentes-contrato.md)
- [ADR-013](adr-013-rol-de-demostracion.md)
- [Contrato del módulo comercial](../../backend/api/modulos/comercial.yaml)
- [Especificación del CU-09](../especificaciones-casos-de-uso.md#cu-09)
