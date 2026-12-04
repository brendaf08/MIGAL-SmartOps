# Verificación integral de calidad

El script `scripts/verificar-calidad.ps1` ejecuta en una sola corrida todas las pruebas del sistema y deja un resumen con los resultados. Permite comprobar una versión antes de una entrega o de integrar un cambio grande en `main`, y obtener la evidencia que se reporta en los informes.

## Qué ejecuta

| Paso | Suite | Qué verifica | Duración aproximada |
| --- | --- | --- | --- |
| 1 | Backend: `mvnw clean verify` | Pruebas unitarias, de API, de repositorios, de migraciones y de concurrencia, con PostgreSQL real mediante Testcontainers. | 10 min |
| 2 | Frontend: ESLint, TypeScript, Vitest y `npm run build` | Estilo, tipos, pruebas de componentes y pantallas, y compilación de producción. | 3 min |
| 3 | Servicio de OCR: Ruff y pytest | Estilo y pruebas del extractor, del emparejamiento difuso y de la API. Gemini se reemplaza por dobles de prueba. | 1 min |
| 4 | E2E con Playwright | Recorridos de la interfaz contra el backend real y una base temporal. Ver [Verificación E2E local](e2e-local.md). | 3 min |
| 5 | Docker Compose, perfil completo | Que los cuatro servicios queden saludables, que el frontend y el backend respondan, el inicio de sesión y la respuesta 405 ante un método HTTP no admitido. | 2 min |
| 6 | Carga con k6 (`scripts/carga-k6.js`) | Consultas de disponibilidad, alertas y sesión con hasta 100 usuarios virtuales. Falla si el percentil 95 de alguna consulta supera 3 s (RNF-06) o si más del 1 % de las solicitudes falla. | 3 min |

El paso 1 limpia la compilación antes de probar. Sin esa limpieza, Maven puede contar informes de pruebas de clases que ya no existen y el total resulta mayor que el real.

## Requisitos

- PowerShell 7 (`pwsh`). En Windows se instala con `winget install Microsoft.PowerShell`. Windows PowerShell 5.1, el que trae Windows por defecto, no sirve: el verificador E2E falla al leer la versión de Java.
- Docker Desktop iniciado. Lo usan Testcontainers, el E2E, Docker Compose y k6, que se ejecuta en un contenedor (`grafana/k6`), de modo que no hace falta instalarlo.
- JDK 21, Node.js 22 con npm y Python 3.12.
- Un archivo `.env` en la raíz, necesario para los pasos 5 y 6. Si no existe, `scripts/levantar-demo.ps1` lo crea con claves aleatorias y carga los datos de demostración.
- La primera ejecución descarga las dependencias de Maven, npm y pip, Chromium para Playwright y las imágenes de Docker, por lo que tarda más.

## Uso

Desde la raíz del repositorio, con Docker Desktop iniciado:

```powershell
pwsh -File scripts/verificar-calidad.ps1
```

La corrida completa tarda unos 20 minutos. Cada paso puede omitirse con su opción, por ejemplo para revisar solo lo que cambió:

| Opción | Omite |
| --- | --- |
| `-SinBackend` | Paso 1 |
| `-SinFrontend` | Paso 2 |
| `-SinOcr` | Paso 3 |
| `-SinE2E` | Paso 4 |
| `-SinCompose` | Pasos 5 y 6 |
| `-SinCarga` | Paso 6 |

```powershell
# Solo el frontend y el servicio de OCR
pwsh -File scripts/verificar-calidad.ps1 -SinBackend -SinE2E -SinCompose
```

El script termina con código 0 si todas las suites ejecutadas resultan correctas y con código 1 en caso contrario.

## Resultados

Cada ejecución crea `artifacts/verificacion/<fecha-hora>/`, carpeta ignorada por Git:

| Archivo | Contenido |
| --- | --- |
| `resumen.md` | Rama, commit, versiones de las herramientas y una tabla con el resultado y el detalle de cada suite. |
| `1-backend.log` a `6-carga.log` | Salida completa de cada paso, para revisar un fallo. |
| `4-e2e-resumen.md` | Copia del resumen del verificador E2E. Su reporte completo queda en `artifacts/e2e-local/`. |
| `5-compose-ps.txt` | Estado de los contenedores al terminar el arranque. |
| `6-carga-resumen.json` | Métricas de k6: solicitudes, tasa, errores y percentiles por consulta. |

Para reportar los resultados en un informe, indicar el commit que aparece en `resumen.md`. Las cifras de una corrida corresponden a esa versión del repositorio.

## Seguridad de los datos

- El script lee del `.env` solo el puerto del backend y las credenciales del administrador inicial, y se las pasa a k6 como variables de entorno, no en la línea de comandos.
- El resumen de k6 incluye en `setup_data` el token de sesión usado en la prueba. El script elimina ese campo antes de guardar el archivo. Si k6 se ejecuta a mano con `--summary-export`, hay que eliminarlo antes de compartir el resultado.
- No se ejecuta ningún comando que borre volúmenes. Al terminar, el sistema queda levantado. Para detenerlo sin perder datos: `docker compose --profile completo down`, nunca con `-v`.

## Problemas frecuentes

| Síntoma | Causa y solución |
| --- | --- |
| `#Requires` impide ejecutar el script | Se abrió con Windows PowerShell 5.1. Usar `pwsh`. |
| El backend falla con errores de Testcontainers | Docker Desktop no está iniciado o no tiene memoria suficiente. Iniciarlo y repetir. |
| Docker Compose: «no existe .env» | Ejecutar `scripts/levantar-demo.ps1` una vez. |
| «no se pudo iniciar sesión» | `MIGAL_ADMIN_USERNAME` o `MIGAL_ADMIN_CLAVE` del `.env` no coinciden con la base. Si la cuenta se bloqueó por intentos fallidos, esperar 15 minutos. |
| La carga reporta alguna solicitud fallida aislada | En Docker Desktop puede vencer el tiempo de espera de la red interna con 100 usuarios. Se acepta mientras la tasa de fallos sea menor que 1 %. |
