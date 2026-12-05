import { Button } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { StatusBadge } from '@/components/domain/StatusBadge/StatusBadge';
import { PageHeader } from '@/components/layout/PageHeader/PageHeader';
import { type Column } from '@/components/ui/DataTable/DataTable';
import { QueryTable } from '@/components/ui/QueryTable/QueryTable';
import { Icon } from '@/components/ui/Icon/Icon';
import { formatDate } from '@/lib/format';
import { listarRecepciones } from './api';
import type { RecepcionListada } from './types';
import { usePermisos } from '@/features/seguridad/permisos';
import { ListToolbar } from '@/components/ui/ListToolbar/ListToolbar';
import { useRangoFechas } from '@/components/ui/ListToolbar/useRangoFechas';
import { SearchInput } from '@/components/ui/SearchInput/SearchInput';
import { Tabs } from '@/components/ui/Tabs/Tabs';
import { ordenar, porFecha, porTexto, type Criterio, type Orden } from '@/lib/ordenar';

const CRITERIOS: Criterio<RecepcionListada>[] = [
  porFecha('fecha', (r) => r.fecha),
  porTexto('proveedor', 'Proveedor', (r) => r.proveedor),
  porTexto('id', 'Recepción', (r) => r.id),
];

const PESTANAS: { value: 'todas' | RecepcionListada['estado']; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'Pendiente', label: 'Pendientes de validación' },
  { value: 'Validada', label: 'Validadas' },
];

const columns: Column<RecepcionListada>[] = [
  { key: 'id', header: 'Recepción', mono: true, primary: true, sortable: true },
  { key: 'orden', header: 'Orden de compra', mono: true },
  { key: 'proveedor', header: 'Proveedor', sortable: true },
  { key: 'almacen', header: 'Almacén', phone: false },
  { key: 'fecha', header: 'Fecha', sortable: true, render: (r) => formatDate(r.fecha) },
  {
    key: 'estado',
    header: 'Estado',
    render: (r) => <StatusBadge entity="recepcion" value={r.estado} />,
  },
  {
    key: 'estadoOrden',
    header: 'Estado de la orden',
    phone: false,
    render: (r) => <StatusBadge entity="compra" value={r.estadoOrden} />,
  },
];

/** CU-13: historial de recepciones y acceso a una nueva recepción con documento. */
export function RecepcionesPage() {
  const puede = usePermisos();
  const navigate = useNavigate();
  const query = useQuery({ queryKey: ['recepciones'], queryFn: listarRecepciones });
  const [estado, setEstado] = useState<(typeof PESTANAS)[number]['value']>('todas');
  const [q, setQ] = useState('');
  const [orden, setOrden] = useState<Orden>({ key: 'fecha', dir: 'desc' });
  const rango = useRangoFechas();

  const todas = query.data ?? [];
  const porEstado = (valor: string) => todas.filter((r) => valor === 'todas' || r.estado === valor);
  const termino = q.trim().toLowerCase();
  const visibles = ordenar(
    porEstado(estado).filter(
      (r) =>
        rango.incluye(r.fecha) &&
        (!termino || [r.id, r.orden, r.proveedor].some((t) => t.toLowerCase().includes(termino))),
    ),
    orden,
    CRITERIOS,
  );

  return (
    <>
      <PageHeader
        title="Recepciones"
        description="Mercadería recibida de proveedores."
        actions={
          puede('registrarRecepcion') && (
            <Button
              leftSection={<Icon name="scan" />}
              onClick={() => void navigate('/recepciones/nueva')}
            >
              Nueva recepción
            </Button>
          )
        }
      />
      <Tabs
        aria-label="Filtrar recepciones por estado"
        value={estado}
        onChange={(v) => setEstado(v as typeof estado)}
        items={PESTANAS.map((p) => ({ ...p, count: porEstado(p.value).length }))}
      />
      <ListToolbar
        fijos={
          <SearchInput
            label="Buscar"
            aria-label="Buscar por recepción, orden o proveedor"
            placeholder="Recepción, orden o proveedor"
            value={q}
            onChange={setQ}
          />
        }
        campos={rango.campos}
        activos={rango.activos}
        onLimpiar={rango.limpiar}
        resumen={`${visibles.length} recepciones con los filtros aplicados.`}
        criterios={CRITERIOS}
        orden={orden}
        onOrden={setOrden}
      />
      <QueryTable
        query={{ ...query, data: visibles }}
        sort={orden}
        onSort={setOrden}
        errorTitle="No se pudieron cargar las recepciones"
        caption="Recepciones"
        columns={columns}
        rowKey="id"
      />
    </>
  );
}
