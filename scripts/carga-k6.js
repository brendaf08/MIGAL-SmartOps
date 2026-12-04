// Prueba de carga de MIGAL SmartOps contra el RNF-06: las consultas habituales deben responder en 3 segundos o menos.
// La ejecuta scripts/verificar-calidad.ps1. Uso directo:
//   k6 run -e BASE_URL=http://localhost:8080 -e USUARIO=<usuario> -e CLAVE=<clave> scripts/carga-k6.js
// La carga sube por etapas hasta 100 usuarios virtuales (2 min 45 s en total).
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = __ENV.BASE_URL || 'http://localhost:8080';
const TERMINOS = ['cemento', 'fierro', 'ladrillo', 'tubo', 'cable', 'pintura', 'arena', 'clavo'];

export const options = {
  scenarios: {
    consultas: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: 10 },
        { duration: '60s', target: 50 },
        { duration: '30s', target: 100 },
        { duration: '30s', target: 100 },
        { duration: '15s', target: 0 },
      ],
      gracefulRampDown: '10s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{endpoint:disponibilidad}': ['p(95)<3000'],
    'http_req_duration{endpoint:alertas}': ['p(95)<3000'],
    'http_req_duration{endpoint:sesion}': ['p(95)<3000'],
    checks: ['rate>0.99'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
};

// Un único inicio de sesión para toda la prueba: el backend bloquea la cuenta tras varios intentos seguidos.
export function setup() {
  const res = http.post(
    `${BASE}/api/v1/sesiones`,
    JSON.stringify({ username: __ENV.USUARIO, clave: __ENV.CLAVE }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  if (res.status !== 200) {
    throw new Error(`No se pudo iniciar sesión (HTTP ${res.status}).`);
  }
  return { token: res.json('token') };
}

export default function (datos) {
  const params = (endpoint) => ({
    headers: { Authorization: `Bearer ${datos.token}` },
    tags: { endpoint },
  });
  const termino = TERMINOS[Math.floor(Math.random() * TERMINOS.length)];

  const disponibilidad = http.get(
    `${BASE}/api/v1/inventario/disponibilidad?q=${termino}&page=1&pageSize=20`,
    params('disponibilidad'),
  );
  check(disponibilidad, { 'disponibilidad 200': (r) => r.status === 200 });

  const alertas = http.get(`${BASE}/api/v1/inventario/alertas`, params('alertas'));
  check(alertas, { 'alertas 200': (r) => r.status === 200 });

  const sesion = http.get(`${BASE}/api/v1/sesiones/actual`, params('sesion'));
  check(sesion, { 'sesion 200': (r) => r.status === 200 });

  sleep(1);
}
