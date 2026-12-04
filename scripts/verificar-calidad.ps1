#Requires -Version 7
<#
.SYNOPSIS
Verificación integral de MIGAL SmartOps: pruebas de cada componente, sistema completo y prueba de carga.

.DESCRIPTION
Ejecuta en orden:
  1. Backend: mvnw clean verify (pruebas unitarias, de integración con Testcontainers y de concurrencia).
  2. Frontend: ESLint, TypeScript, Vitest y compilación de producción.
  3. Servicio de OCR: Ruff y pytest.
  4. Pruebas E2E con Playwright (scripts/verificar-e2e-local.ps1).
  5. Sistema completo con Docker Compose (perfil completo) y comprobaciones HTTP.
  6. Prueba de carga con k6 (scripts/carga-k6.js) frente al RNF-06.
Guarda los registros y un resumen en artifacts/verificacion/<fecha-hora>/, carpeta ignorada por Git.
Ver docs/verificacion-calidad.md.

.EXAMPLE
pwsh -File scripts/verificar-calidad.ps1

.EXAMPLE
pwsh -File scripts/verificar-calidad.ps1 -SinE2E -SinCarga
#>
[CmdletBinding()]
param(
    [switch]$SinBackend,
    [switch]$SinFrontend,
    [switch]$SinOcr,
    [switch]$SinE2E,
    [switch]$SinCompose,
    [switch]$SinCarga
)

$ErrorActionPreference = 'Continue'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$sello = Get-Date -Format 'yyyyMMdd-HHmmss'
$salida = Join-Path $repo "artifacts/verificacion/$sello"
$null = New-Item -ItemType Directory -Force -Path $salida
$resumen = [System.Collections.Generic.List[string]]::new()
$estados = [System.Collections.Generic.List[object]]::new()

function Paso([string]$Texto) { Write-Host "`n==> $Texto" -ForegroundColor Cyan }
function Anotar([string]$Texto) { $resumen.Add($Texto); Write-Host $Texto }
function Registrar([string]$Suite, [bool]$Ok, [string]$Detalle) {
    $estados.Add([pscustomobject]@{ Suite = $Suite; Resultado = $(if ($Ok) { 'OK' } else { 'FALLÓ' }); Detalle = $Detalle })
}
function Minutos([datetime]$Inicio) { [Math]::Round(((Get-Date) - $Inicio).TotalMinutes, 1) }

function Ejecutar([string]$Log, [scriptblock]$Bloque) {
    & $Bloque *>> (Join-Path $salida $Log)
    return $LASTEXITCODE
}

function Estado-Http([string]$Url, [hashtable]$Cabeceras = @{}) {
    try {
        return [int](Invoke-WebRequest -Uri $Url -Headers $Cabeceras -TimeoutSec 15 -SkipHttpErrorCheck).StatusCode
    } catch {
        return 0
    }
}

function Leer-Env([string]$Clave) {
    $archivo = Join-Path $repo '.env'
    if (-not (Test-Path $archivo)) { return '' }
    $linea = Get-Content $archivo -Encoding UTF8 | Where-Object { $_ -match "^$Clave=" } | Select-Object -Last 1
    if ($linea) { return $linea.Substring($Clave.Length + 1).Trim('"') } else { return '' }
}

Set-Location $repo
Anotar "# Verificación de MIGAL SmartOps ($((Get-Date).ToString('yyyy-MM-dd HH:mm')))"
Anotar ''
Anotar "- Rama: $(git rev-parse --abbrev-ref HEAD) | Commit: $(git rev-parse --short HEAD)"
Anotar "- Archivos con cambios sin confirmar: $((git status --porcelain | Measure-Object).Count)"
Anotar "- Docker: $(docker version --format '{{.Server.Version}}' 2>$null) | Java: $(java -version 2>&1 | Where-Object { "$_" -match 'version' } | Select-Object -First 1) | Node: $(node --version 2>$null)"
Anotar ''

# 1. Backend --------------------------------------------------------------------------------------------------------
if (-not $SinBackend) {
    Paso 'Backend: mvnw clean verify (unos 10 minutos; requiere Docker para Testcontainers)'
    Push-Location (Join-Path $repo 'backend')
    $inicio = Get-Date
    $mvnw = if ($IsWindows) { '.\mvnw.cmd' } else { './mvnw' }
    $codigo = Ejecutar '1-backend.log' { & $mvnw -B -ntp clean verify }
    $total = 0; $fallos = 0; $omitidas = 0
    foreach ($dir in 'target/surefire-reports', 'target/failsafe-reports') {
        Get-ChildItem $dir -Filter 'TEST-*.xml' -ErrorAction SilentlyContinue | ForEach-Object {
            $s = ([xml](Get-Content $_.FullName)).testsuite
            $total += [int]$s.tests; $fallos += [int]$s.failures + [int]$s.errors; $omitidas += [int]$s.skipped
        }
    }
    Pop-Location
    Registrar 'Backend' ($codigo -eq 0) "$total pruebas, $fallos fallidas, $omitidas omitidas ($(Minutos $inicio) min)"
}

# 2. Frontend -------------------------------------------------------------------------------------------------------
if (-not $SinFrontend) {
    Paso 'Frontend: ESLint, TypeScript, Vitest y compilación'
    Push-Location (Join-Path $repo 'frontend')
    $inicio = Get-Date
    $codigo = Ejecutar '2-frontend.log' { npm ci --no-audit --no-fund }
    foreach ($tarea in 'lint', 'typecheck', 'test', 'build') {
        if ($codigo -ne 0) { break }
        $codigo = Ejecutar '2-frontend.log' { npm run $tarea }
    }
    $pruebas = Select-String -Path (Join-Path $salida '2-frontend.log') -Pattern 'Tests\s+(\d+) passed' |
        Select-Object -Last 1 | ForEach-Object { $_.Matches[0].Groups[1].Value }
    Pop-Location
    Registrar 'Frontend' ($codigo -eq 0) "$(if ($pruebas) { "$pruebas pruebas de Vitest aprobadas" } else { 'ver 2-frontend.log' }) ($(Minutos $inicio) min)"
}

# 3. Servicio de OCR ------------------------------------------------------------------------------------------------
if (-not $SinOcr) {
    Paso 'Servicio de OCR: Ruff y pytest (entorno virtual en servicio-ocr/.venv)'
    Push-Location (Join-Path $repo 'servicio-ocr')
    $inicio = Get-Date
    $python = if ($IsWindows) { '.venv\Scripts\python.exe' } else { '.venv/bin/python' }
    $codigo = 0
    if (-not (Test-Path $python)) {
        $base = if (Get-Command py -ErrorAction SilentlyContinue) { 'py' } else { 'python' }
        $codigo = Ejecutar '3-ocr.log' { & $base -m venv .venv }
    }
    if ($codigo -eq 0) { $codigo = Ejecutar '3-ocr.log' { & $python -m pip install -q -e '.[desarrollo]' } }
    if ($codigo -eq 0) { $codigo = Ejecutar '3-ocr.log' { & $python -m ruff check . } }
    if ($codigo -eq 0) { $codigo = Ejecutar '3-ocr.log' { & $python -m ruff format --check . } }
    if ($codigo -eq 0) { $codigo = Ejecutar '3-ocr.log' { & $python -m pytest -q } }
    $pruebas = Select-String -Path (Join-Path $salida '3-ocr.log') -Pattern '(\d+) passed' |
        Select-Object -Last 1 | ForEach-Object { $_.Matches[0].Groups[1].Value }
    Pop-Location
    Registrar 'Servicio de OCR' ($codigo -eq 0) "$(if ($pruebas) { "$pruebas pruebas aprobadas" } else { 'ver 3-ocr.log' }) ($(Minutos $inicio) min)"
}

# 4. E2E ------------------------------------------------------------------------------------------------------------
if (-not $SinE2E) {
    Paso 'Pruebas E2E con Playwright (base PostgreSQL temporal)'
    $inicio = Get-Date
    $codigo = Ejecutar '4-e2e.log' { pwsh -NoProfile -File (Join-Path $repo 'scripts/verificar-e2e-local.ps1') }
    $ultimo = Get-ChildItem (Join-Path $repo 'artifacts/e2e-local') -Directory -ErrorAction SilentlyContinue |
        Sort-Object Name | Select-Object -Last 1
    if ($ultimo -and (Test-Path (Join-Path $ultimo.FullName 'resumen.md'))) {
        Copy-Item (Join-Path $ultimo.FullName 'resumen.md') (Join-Path $salida '4-e2e-resumen.md')
    }
    Registrar 'E2E (Playwright)' ($codigo -eq 0) "reporte en artifacts/e2e-local/$($ultimo.Name) ($(Minutos $inicio) min)"
}

# 5. Sistema completo y 6. carga ------------------------------------------------------------------------------------
if (-not $SinCompose) {
    Paso 'Sistema completo con Docker Compose (perfil completo)'
    if (-not (Test-Path (Join-Path $repo '.env'))) {
        Registrar 'Docker Compose' $false 'no existe .env; ejecutar antes scripts/levantar-demo.ps1'
    } else {
        $inicio = Get-Date
        $codigo = Ejecutar '5-compose.log' { docker compose --profile completo up -d --build --wait }
        $segundos = [Math]::Round(((Get-Date) - $inicio).TotalSeconds)
        docker compose --profile completo ps *> (Join-Path $salida '5-compose-ps.txt')
        $puerto = Leer-Env 'BACKEND_PUERTO'; if (-not $puerto) { $puerto = '8080' }
        $base = "http://localhost:$puerto"
        $front = Estado-Http 'http://localhost:8081'
        $salud = Estado-Http "$base/actuator/health"
        Registrar 'Docker Compose' ($codigo -eq 0 -and $front -eq 200 -and $salud -eq 200) "servicios listos en $segundos s; frontend HTTP $front, backend HTTP $salud"

        $usuario = Leer-Env 'MIGAL_ADMIN_USERNAME'; $clave = Leer-Env 'MIGAL_ADMIN_CLAVE'
        $token = $null
        try {
            $cuerpo = @{ username = $usuario; clave = $clave } | ConvertTo-Json
            $token = (Invoke-RestMethod -Uri "$base/api/v1/sesiones" -Method Post -Body $cuerpo -ContentType 'application/json' -TimeoutSec 15).token
        } catch { }
        if ($token) {
            $h = @{ Authorization = "Bearer $token" }
            $disp = Estado-Http "$base/api/v1/inventario/disponibilidad" $h
            $m405 = Estado-Http "$base/api/v1/documentos/1/resultados" $h
            Registrar 'Comprobaciones HTTP' ($disp -eq 200 -and $m405 -eq 405) "inicio de sesión correcto; disponibilidad HTTP $disp; método no admitido HTTP $m405 (esperado 405)"
        } else {
            Registrar 'Comprobaciones HTTP' $false 'no se pudo iniciar sesión; revisar MIGAL_ADMIN_USERNAME y MIGAL_ADMIN_CLAVE en .env'
        }

        if (-not $SinCarga -and $token) {
            Paso 'Prueba de carga con k6 (2 min 45 s, hasta 100 usuarios virtuales)'
            # Las credenciales pasan por variables de entorno del proceso, no por la línea de comandos.
            $env:USUARIO = $usuario; $env:CLAVE = $clave
            $codigo = Ejecutar '6-carga.log' {
                docker run --rm --add-host=host.docker.internal:host-gateway -v "${repo}:/repo" -e USUARIO -e CLAVE `
                    -e BASE_URL="http://host.docker.internal:$puerto" grafana/k6:0.54.0 run `
                    --summary-export "/repo/artifacts/verificacion/$sello/6-carga-resumen.json" /repo/scripts/carga-k6.js
            }
            Remove-Item Env:USUARIO, Env:CLAVE -ErrorAction SilentlyContinue
            $json = Join-Path $salida '6-carga-resumen.json'
            $detalle = 'ver 6-carga.log'
            if (Test-Path $json) {
                $k = Get-Content $json -Raw | ConvertFrom-Json
                # El resumen de k6 incluye el token de sesión devuelto por setup(); se elimina antes de conservarlo.
                $k.PSObject.Properties.Remove('setup_data')
                $k | ConvertTo-Json -Depth 10 | Set-Content $json -Encoding UTF8
                $m = $k.metrics
                $detalle = "$($m.http_reqs.count) solicitudes ($([Math]::Round($m.http_reqs.rate, 1))/s), " +
                    "fallidas $([Math]::Round($m.http_req_failed.value * 100, 3)) %, p95 $([Math]::Round($m.http_req_duration.'p(95)')) ms"
                foreach ($e in 'disponibilidad', 'alertas', 'sesion') {
                    $n = "http_req_duration{endpoint:$e}"
                    if ($m.$n) { $detalle += "; $e p95 $([Math]::Round($m.$n.'p(95)')) ms" }
                }
            }
            Registrar 'Carga (k6, RNF-06)' ($codigo -eq 0) $detalle
        }
    }
}

# Resumen -----------------------------------------------------------------------------------------------------------
Anotar '| Suite | Resultado | Detalle |'
Anotar '| --- | --- | --- |'
foreach ($e in $estados) { Anotar "| $($e.Suite) | $($e.Resultado) | $($e.Detalle) |" }
$resumen | Set-Content (Join-Path $salida 'resumen.md') -Encoding UTF8
Write-Host "`nResultados en: $salida" -ForegroundColor Green
if (-not $SinCompose) {
    Write-Host 'El sistema queda levantado. Para detenerlo sin borrar datos: docker compose --profile completo down (sin -v).'
}
if ($estados | Where-Object Resultado -ne 'OK') { exit 1 }
