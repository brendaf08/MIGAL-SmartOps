import { CotizacionImprimiblePage } from '@/features/comercial/CotizacionImprimiblePage';
import { CotizacionPage } from '@/features/comercial/CotizacionPage';
import { CotizacionesPage } from '@/features/comercial/CotizacionesPage';
import { CotizacionFormPage } from '@/features/comercial/cotizaciones/CotizacionFormPage';
import { PERMISOS } from '@/features/seguridad/permisos';
import type { RutaModulo } from './tipos';

/** Rutas del módulo `cotizaciones`; la rama dueña del módulo agrega aquí sus pantallas. */
export const RUTAS: RutaModulo[] = [
  { path: '', element: <CotizacionesPage /> },
  {
    path: 'nueva',
    element: <CotizacionFormPage />,
    roles: [...PERMISOS.registrarCotizacion],
  },
  { path: ':id', element: <CotizacionPage /> },
  { path: ':id/imprimir', element: <CotizacionImprimiblePage /> },
  {
    path: ':id/editar',
    element: <CotizacionFormPage />,
    roles: [...PERMISOS.registrarCotizacion],
  },
];
