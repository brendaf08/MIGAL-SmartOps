# Registros de decisiones de arquitectura

Esta carpeta contiene los registros de decisiones de arquitectura (ADR, Architecture Decision Records) de MIGAL SmartOps. Cada registro documenta una decisión técnica relevante, su contexto, las alternativas evaluadas y sus consecuencias.

## Índice

| ADR | Decisión |
| --- | --- |
| [ADR-001](adr-001-stack-frontend.md) | Stack tecnológico del frontend. |
| [ADR-002](adr-002-sistema-de-diseno.md) | Sistema de diseño del frontend. |
| [ADR-003](adr-003-reglas-ventas-reservas-despacho.md) | Reglas de ventas, reservas, Kardex y despacho. |
| [ADR-004](adr-004-arquitectura-backend.md) | Arquitectura y stack del backend. |
| [ADR-005](adr-005-base-de-datos.md) | Base de datos, migraciones y concurrencia. |
| [ADR-006](adr-006-contrato-api.md) | Contrato de la API REST. |
| [ADR-007](adr-007-hosting-base-de-datos-supabase.md) | Hosting de la base de datos en Supabase. |
| [ADR-008](adr-008-ajustes-contrato-api.md) | Ajustes al contrato de la API REST. |
| [ADR-009](adr-009-ajustes-seguridad-y-componentes-contrato.md) | Ajustes de seguridad, sesión y componentes del contrato. |
| [ADR-010](adr-010-estrategia-implementacion-backend.md) | Estrategia de implementación del backend. |
| [ADR-011](adr-011-estrategia-ocr-fuzzy-matching.md) | Estrategia de OCR y Fuzzy Matching para el catálogo ferretero. |
| [ADR-012](adr-012-integracion-ocr-y-agente-con-gemini.md) | Integración del servicio de OCR y del Agente de IA con Gemini. |
| [ADR-013](adr-013-rol-de-demostracion.md) | Rol de demostración con los permisos de los cuatro roles. |
| [ADR-014](adr-014-registro-cotizaciones-administrador.md) | Registro de cotizaciones por el Administrador. |
| [ADR-015](adr-015-control-impresion-guia-despacho.md) | Control de impresión de la orden de despacho. |

## Registrar una decisión

1. Copiar [plantilla.md](plantilla.md) con el nombre `adr-NNN-descripcion.md`, donde `NNN` es el siguiente número correlativo y la descripción se escribe en minúsculas, sin tildes y separada por guiones.
2. Completar todas las secciones y referenciar los identificadores oficiales de requerimientos y casos de uso.
3. Agregar el registro al índice de este documento.

Para modificar una decisión registrada, se recomienda registrarla en un nuevo ADR que referencie al anterior y actualizar los documentos afectados.
