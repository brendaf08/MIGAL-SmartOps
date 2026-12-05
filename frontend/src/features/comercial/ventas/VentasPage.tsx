import { Button, Stack, Text } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { STATUS } from '@/components/domain/StatusBadge/status';
import { StatusBadge } from '@/components/domain/StatusBadge/StatusBadge';
import { PageHeader } from '@/components/layout/PageHeader/PageHeader';
import { type Column } from '@/components/ui/DataTable/DataTable';
import { Icon } from '@/components/ui/Icon/Icon';
import { QueryTable } from '@/components/ui/QueryTable/QueryTable';
import { SearchInput } from '@/components/ui/SearchInput/SearchInput';
import { Tabs, type TabItem } from '@/components/ui/Tabs/Tabs';
import { formatCurrency, formatDate, formatNumber } from '@/lib/format';
import { CLIENTES } from '@/features/comercial/clientes/fixtures';
import { listarVentas, tienePendientes, totalesVenta, unidadesPendientes } from './api';
import type { EstadoVenta, Venta } from './tipos';
import classes from './Ventas.module.css';
import { usePermisos } from '@/features/seguridad/permisos';
import { ListToolbar } from '@/components/ui/ListToolbar/ListToolbar';
import { useRangoFechas } from '@/components/ui/ListToolbar/useRangoFechas';
import { ordenar, porCifra, porFecha, porTexto, type Criterio, type Orden } from '@/lib/ordenar';

/** Estados que aparecen como pestañas, en el orden del flujo de la venta. */
const ESTADOS: EstadoVenta[] = [
  'PendienteAbastecimiento',
  'PendienteDespacho',
  'ListaDespacho',
  'Despachada',
  'Cancelada',
];

const nombreCliente = (venta: Venta) =>
  venta.clienteNombre ?? CLIENTES.find((c) => c.id === venta.clienteId)?.nombre ?? 'Sin cliente';

const CRITERIOS: Criterio<Venta>[] = [
  porFecha('fecha', (v) => v.fecha),
  {
    key: 'entregaRequerida',
    asc: 'Entrega requerida: la más próxima',
    desc: 'Entrega requerida: la más lejana',
    // Sin fecha de entrega, la venta queda después de las que sí la tienen.
    valor: (v) => v.entregaRequerida ?? '9999-12-31',
  },
  porTexto('cliente', 'Cliente', nombreCliente),
  porCifra('total', 'Total', (v) => totalesVenta(v).total),
];

const columns: Column<Venta>[] = [
  { key: 'id', header: 'Venta', mono: true, primary: true },
  {
    key: 'fecha',
    header: 'Fecha',
    sortable: true,
    phone: false,
    render: (v) => formatDate(v.fecha),
  },
  {
    key: 'entregaRequerida',
    header: 'Entrega requerida',
    sortable: true,
    phone: false,
    render: (v) => (v.entregaRequerida ? formatDate(v.entregaRequerida) : 'Sin fecha'),
  },
  { key: 'cliente', header: 'Cliente', sortable: true, render: nombreCliente },
  {
    key: 'entrega',
    header: 'Entrega',
    render: (v) => (
      <Stack gap={0}>
        <Text size="sm">{v.entrega}</Text>
        {tienePendientes(v) && (
          <span className={classes.pendiente}>
            <Icon name="alert-triangle" size={16} />
            Pendiente: {formatNumber(unidadesPendientes(v))} unidades
          </span>
        )}
      </Stack>
    ),
  },
  {
    key: 'total',
    header: 'Total',
    sortable: true,
    numeric: true,
    render: (v) => formatCurrency(totalesVenta(v).total),
  },
  {
    key: 'estado',
    header: 'Estado',
    render: (v) => <StatusBadge entity="venta" value={v.estado} />,
  },
];

/** CU-10: lista de ventas por estado, con búsqueda por número o cliente. Clic abre el detalle. */
export function VentasPage() {
  const puede = usePermisos();
  const navigate = useNavigate();
  const [tab, setTab] = useState('todas');
  const [q, setQ] = useState('');
  const [orden, setOrden] = useState<Orden>({ key: 'fecha', dir: 'desc' });
  const rango = useRangoFechas();
  const query = useQuery({ queryKey: ['ventas'], queryFn: listarVentas });
  const ventas = query.data ?? [];

  const tabs: TabItem[] = [
    { value: 'todas', label: 'Todas', count: ventas.length },
    ...ESTADOS.map((estado) => ({
      value: estado,
      label: STATUS.venta[estado][1],
      count: ventas.filter((v) => v.estado === estado).length,
    })),
  ];

  const termino = q.trim().toLowerCase();
  const filtradas = ventas.filter(
    (v) =>
      (tab === 'todas' || v.estado === tab) &&
      rango.incluye(v.fecha) &&
      (termino === '' ||
        v.id.toLowerCase().includes(termino) ||
        nombreCliente(v).toLowerCase().includes(termino)),
  );
  const visibles = ordenar(filtradas, orden, CRITERIOS);

  return (
    <>
      <PageHeader
        title="Ventas"
        description="Ventas por estado, con sus cantidades pendientes de atención."
        actions={
          puede('registrarVenta') && (
            <Button
              leftSection={<Icon name="plus" />}
              onClick={() => void navigate('/ventas/nueva')}
            >
              Registrar venta
            </Button>
          )
        }
      />
      <Tabs items={tabs} value={tab} onChange={setTab} aria-label="Filtrar ventas por estado" />
      <ListToolbar
        fijos={
          <SearchInput
            label="Buscar"
            aria-label="Buscar por número o cliente"
            placeholder="Número o cliente"
            value={q}
            onChange={setQ}
          />
        }
        campos={rango.campos}
        activos={rango.activos}
        onLimpiar={rango.limpiar}
        resumen={`${visibles.length} ventas con los filtros aplicados.`}
        criterios={CRITERIOS}
        orden={orden}
        onOrden={setOrden}
      />
      <QueryTable
        query={{ ...query, data: visibles }}
        errorTitle="No se pudieron cargar las ventas"
        caption="Ventas"
        columns={columns}
        rowKey="id"
        sort={orden}
        onSort={setOrden}
        onRowClick={(v) => void navigate(`/ventas/${v.id}`)}
      />
    </>
  );
}
