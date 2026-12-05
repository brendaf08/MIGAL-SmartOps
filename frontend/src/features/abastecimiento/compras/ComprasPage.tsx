import { Button, Progress } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { StatusBadge } from '@/components/domain/StatusBadge/StatusBadge';
import { tieneRol } from '@/features/seguridad/roles';
import { useSession } from '@/features/seguridad/session';
import { PageHeader } from '@/components/layout/PageHeader/PageHeader';
import { type Column } from '@/components/ui/DataTable/DataTable';
import { Icon } from '@/components/ui/Icon/Icon';
import { QueryTable } from '@/components/ui/QueryTable/QueryTable';
import { SearchInput } from '@/components/ui/SearchInput/SearchInput';
import { Tabs } from '@/components/ui/Tabs/Tabs';
import { formatCurrency, formatDate, formatNumber } from '@/lib/format';
import { listarOrdenesCompra, type FilaOrdenCompra } from './api';
import { hoyIso } from '@/features/comercial/calculos';
import { listarFaltantesVentas } from '@/features/inventario/api';
import { agruparPorVenta } from './faltantes';
import { FaltantesVentasPanel } from './FaltantesVentasPanel';
import classes from './Compras.module.css';
import { ListToolbar } from '@/components/ui/ListToolbar/ListToolbar';
import { useRangoFechas } from '@/components/ui/ListToolbar/useRangoFechas';
import { ordenar, porCifra, porFecha, porTexto, type Criterio, type Orden } from '@/lib/ordenar';

type Filtro = 'Todas' | FilaOrdenCompra['estado'] | 'Faltantes';

const FILTROS: { value: Filtro; label: string }[] = [
  { value: 'Todas', label: 'Todas' },
  { value: 'Pendiente', label: 'Pendientes' },
  { value: 'Parcial', label: 'Recepción parcial' },
  { value: 'Completada', label: 'Completadas' },
  { value: 'Faltantes', label: 'Faltantes de ventas' },
];

const CRITERIOS: Criterio<FilaOrdenCompra>[] = [
  porFecha('fecha', (o) => o.fecha),
  porTexto('proveedor', 'Proveedor', (o) => o.proveedor),
  porCifra('total', 'Total', (o) => o.total),
];

const columns: Column<FilaOrdenCompra>[] = [
  { key: 'id', header: 'Orden', mono: true, primary: true },
  { key: 'proveedor', header: 'Proveedor', sortable: true },
  {
    key: 'fecha',
    header: 'Fecha',
    sortable: true,
    phone: false,
    render: (o) => formatDate(o.fecha),
  },
  {
    key: 'productos',
    header: 'Productos',
    numeric: true,
    phone: false,
    render: (o) => formatNumber(o.productos),
  },
  {
    key: 'avance',
    header: 'Avance de recepción',
    block: true,
    render: (o) => (
      <div className={classes.avance}>
        <span>
          {formatNumber(o.recibidas)} de {formatNumber(o.pedidas)} unidades
        </span>
        <Progress
          value={o.pedidas ? (o.recibidas / o.pedidas) * 100 : 0}
          size="sm"
          aria-hidden="true"
        />
      </div>
    ),
  },
  {
    key: 'total',
    header: 'Total',
    sortable: true,
    numeric: true,
    render: (o) => formatCurrency(o.total),
  },
  {
    key: 'estado',
    header: 'Estado',
    render: (o) => <StatusBadge entity="compra" value={o.estado} />,
  },
];

/** P25: órdenes de compra con su estado y avance de recepción, búsqueda y pestañas por estado (CU-12). */
export function ComprasPage() {
  const { user } = useSession();
  const navigate = useNavigate();
  const query = useQuery({ queryKey: ['ordenes-compra'], queryFn: listarOrdenesCompra });
  const [filtro, setFiltro] = useState<Filtro>('Todas');
  const [busqueda, setBusqueda] = useState('');
  const [orden, setOrden] = useState<Orden>({ key: 'fecha', dir: 'desc' });
  const rango = useRangoFechas();
  const faltantes = useQuery({ queryKey: ['faltantes-ventas'], queryFn: listarFaltantesVentas });
  const ventasConFaltantes = agruparPorVenta(faltantes.data ?? [], 'todas', hoyIso()).length;

  const todas = query.data ?? [];
  const termino = busqueda.trim().toLocaleLowerCase('es-PE');
  const filtradas = todas.filter(
    (o) =>
      (filtro === 'Todas' || o.estado === filtro) &&
      rango.incluye(o.fecha) &&
      (!termino ||
        o.id.toLocaleLowerCase('es-PE').includes(termino) ||
        o.proveedor.toLocaleLowerCase('es-PE').includes(termino)),
  );
  const visibles = ordenar(filtradas, orden, CRITERIOS);
  const conteo = (estado: Filtro) =>
    estado === 'Faltantes'
      ? ventasConFaltantes
      : estado === 'Todas'
        ? todas.length
        : todas.filter((o) => o.estado === estado).length;

  return (
    <>
      <PageHeader
        title="Órdenes de compra"
        description="Órdenes emitidas a proveedores y su avance de recepción."
        actions={
          tieneRol(user?.role, ['Reponedor']) && (
            <Button
              leftSection={<Icon name="plus" />}
              onClick={() => void navigate('/compras/nueva')}
            >
              Nueva orden de compra
            </Button>
          )
        }
      />
      <Tabs
        aria-label="Filtrar órdenes por estado"
        value={filtro}
        onChange={(v) => setFiltro(v as Filtro)}
        items={FILTROS.map((f) => ({ value: f.value, label: f.label, count: conteo(f.value) }))}
      />
      {filtro === 'Faltantes' ? (
        <FaltantesVentasPanel />
      ) : (
        <>
          <ListToolbar
            fijos={
              <SearchInput
                label="Buscar"
                aria-label="Buscar orden o proveedor"
                placeholder="Orden o proveedor"
                value={busqueda}
                onChange={setBusqueda}
              />
            }
            campos={rango.campos}
            activos={rango.activos}
            onLimpiar={rango.limpiar}
            resumen={`${visibles.length} órdenes con los filtros aplicados.`}
            criterios={CRITERIOS}
            orden={orden}
            onOrden={setOrden}
          />
          <QueryTable
            query={{ ...query, data: visibles }}
            errorTitle="No se pudieron cargar las órdenes de compra"
            caption="Órdenes de compra"
            columns={columns}
            rowKey="id"
            sort={orden}
            onSort={setOrden}
            empty={<p>No hay órdenes que coincidan con el filtro.</p>}
            onRowClick={(o) => void navigate(`/compras/${o.id}`)}
          />
        </>
      )}
    </>
  );
}
