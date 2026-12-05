import { Button, Stack, Text } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { StatusBadge } from '@/components/domain/StatusBadge/StatusBadge';
import { PageHeader } from '@/components/layout/PageHeader/PageHeader';
import { type Column } from '@/components/ui/DataTable/DataTable';
import { EmptyState } from '@/components/ui/EmptyState/EmptyState';
import { Icon } from '@/components/ui/Icon/Icon';
import { QueryTable } from '@/components/ui/QueryTable/QueryTable';
import { SearchInput } from '@/components/ui/SearchInput/SearchInput';
import { Tabs } from '@/components/ui/Tabs/Tabs';
import { formatCurrency, formatDate } from '@/lib/format';
import { listarCotizaciones } from './api';
import { diasEntre, hoyIso, totales } from './calculos';
import type { Cotizacion, EstadoCotizacion } from './types';
import { usePermisos } from '@/features/seguridad/permisos';
import { ListToolbar } from '@/components/ui/ListToolbar/ListToolbar';
import { useRangoFechas } from '@/components/ui/ListToolbar/useRangoFechas';
import { ordenar, porCifra, porFecha, porTexto, type Criterio, type Orden } from '@/lib/ordenar';

type Filtro = 'todas' | EstadoCotizacion;

/** Una cotización próxima a vencer (tres días o menos) se destaca con ícono y texto, no solo con color. */
function Vencimiento({ cotizacion }: { cotizacion: Cotizacion }) {
  const dias = diasEntre(hoyIso(), cotizacion.vencimiento);
  const pronto = cotizacion.estado === 'Emitida' && dias >= 0 && dias <= 3;
  if (!pronto) return <>{formatDate(cotizacion.vencimiento)}</>;

  const cuando = dias === 0 ? 'hoy' : dias === 1 ? 'en 1 día' : `en ${dias} días`;
  return (
    <Text component="span" size="sm" fw={600} c="warning">
      <Icon name="alert-triangle" size={16} />
      {formatDate(cotizacion.vencimiento)}, vence {cuando}
    </Text>
  );
}

const nombreCliente = (c: Cotizacion) => c.cliente?.nombre ?? 'Sin cliente';

const CRITERIOS: Criterio<Cotizacion>[] = [
  porFecha('emision', (c) => c.emision),
  {
    key: 'vencimiento',
    asc: 'Vencimiento: el más próximo',
    desc: 'Vencimiento: el más lejano',
    valor: (c) => c.vencimiento,
  },
  porTexto('cliente', 'Cliente', nombreCliente),
  porCifra('total', 'Total', (c) => totales(c).total),
];

const columns: Column<Cotizacion>[] = [
  { key: 'id', header: 'Número', mono: true, primary: true },
  { key: 'cliente', header: 'Cliente', sortable: true, render: nombreCliente },
  {
    key: 'emision',
    header: 'Fecha',
    sortable: true,
    phone: false,
    render: (c) => formatDate(c.emision),
  },
  {
    key: 'vencimiento',
    header: 'Vence',
    sortable: true,
    render: (c) => <Vencimiento cotizacion={c} />,
  },
  {
    key: 'total',
    header: 'Total',
    sortable: true,
    numeric: true,
    render: (c) => formatCurrency(totales(c).total),
  },
  {
    key: 'estado',
    header: 'Estado',
    render: (c) => <StatusBadge entity="cotizacion" value={c.estado} />,
  },
];

const FILTROS: { value: Filtro; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'Emitida', label: 'Emitidas' },
  { value: 'AceptadaCliente', label: 'Aceptadas' },
  { value: 'Rechazada', label: 'Rechazadas' },
  { value: 'Cancelada', label: 'Canceladas' },
  { value: 'Vencida', label: 'Vencidas' },
];

/** CU-09: listado de cotizaciones por estado; cada fila abre su detalle. */
export function CotizacionesPage() {
  const puede = usePermisos();
  const navigate = useNavigate();
  const query = useQuery({ queryKey: ['cotizaciones'], queryFn: listarCotizaciones });
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [busqueda, setBusqueda] = useState('');
  const [orden, setOrden] = useState<Orden>({ key: 'emision', dir: 'desc' });
  const rango = useRangoFechas();

  const todas = query.data ?? [];
  const texto = busqueda.trim().toLowerCase();
  const filtradas = todas.filter(
    (c) =>
      (filtro === 'todas' || c.estado === filtro) &&
      rango.incluye(c.emision) &&
      (!texto ||
        c.id.toLowerCase().includes(texto) ||
        nombreCliente(c).toLowerCase().includes(texto)),
  );
  const visibles = ordenar(filtradas, orden, CRITERIOS);

  const registra = puede('registrarCotizacion');
  const nuevaCotizacion = () => void navigate('/cotizaciones/nueva');

  // Distingue un módulo sin cotizaciones de un filtro o una búsqueda sin coincidencias.
  const vacio =
    todas.length === 0 ? (
      <EmptyState
        icon="cotizacion"
        title="Todavía no hay cotizaciones"
        description={
          registra
            ? 'Registrar la primera con el cliente, los productos y las condiciones.'
            : 'Las cotizaciones emitidas aparecen en este listado.'
        }
        action={
          registra && (
            <Button variant="default" onClick={nuevaCotizacion}>
              Registrar la primera cotización
            </Button>
          )
        }
      />
    ) : (
      <EmptyState
        title="Ninguna cotización coincide"
        description="Cambiar la pestaña de estado o la búsqueda."
        action={
          <Button
            variant="default"
            onClick={() => {
              setFiltro('todas');
              setBusqueda('');
              rango.limpiar();
            }}
          >
            Quitar filtros
          </Button>
        }
      />
    );

  return (
    <>
      <PageHeader
        title="Cotizaciones"
        description="Cotizaciones emitidas a clientes y su estado."
        actions={
          registra && (
            <Button leftSection={<Icon name="plus" />} onClick={nuevaCotizacion}>
              Nueva cotización
            </Button>
          )
        }
      />
      <Stack gap={0}>
        <Tabs
          aria-label="Filtrar cotizaciones por estado"
          value={filtro}
          onChange={(v) => setFiltro(v as Filtro)}
          items={FILTROS.map(({ value, label }) => ({
            value,
            label,
            count:
              value === 'todas' ? todas.length : todas.filter((c) => c.estado === value).length,
          }))}
        />
        <ListToolbar
          fijos={
            <SearchInput
              label="Buscar"
              aria-label="Buscar por número o cliente"
              placeholder="Número o cliente"
              value={busqueda}
              onChange={setBusqueda}
            />
          }
          campos={rango.campos}
          activos={rango.activos}
          onLimpiar={rango.limpiar}
          resumen={`${visibles.length} cotizaciones con los filtros aplicados.`}
          criterios={CRITERIOS}
          orden={orden}
          onOrden={setOrden}
        />
        <div role="tabpanel">
          <QueryTable
            query={{ data: visibles, isLoading: query.isLoading, isError: query.isError }}
            errorTitle="No se pudieron cargar las cotizaciones"
            caption="Cotizaciones"
            columns={columns}
            rowKey="id"
            empty={vacio}
            sort={orden}
            onSort={setOrden}
            onRowClick={(c) => void navigate(`/cotizaciones/${c.id}`)}
          />
        </div>
      </Stack>
    </>
  );
}
