import { Box, Button, Text, TextInput } from '@mantine/core';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { zod4Resolver } from 'mantine-form-zod-resolver';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { StatusBadge } from '@/components/domain/StatusBadge/StatusBadge';
import { PageHeader } from '@/components/layout/PageHeader/PageHeader';
import { Card } from '@/components/ui/Card/Card';
import { type Column } from '@/components/ui/DataTable/DataTable';
import { Icon } from '@/components/ui/Icon/Icon';
import { Modal } from '@/components/ui/Modal/Modal';
import { QueryTable } from '@/components/ui/QueryTable/QueryTable';
import { SearchInput } from '@/components/ui/SearchInput/SearchInput';
import { Tabs } from '@/components/ui/Tabs/Tabs';
import { formatDate } from '@/lib/format';
import { listarOrdenes, reservaCompleta } from './api';
import { GenerarOrdenModal } from './ordenes/GenerarOrdenModal';
import {
  generarOrden,
  reimprimirOrden,
  ventasParaOrden,
  type DatosEmision,
  type VentaParaOrden,
} from './ordenes/api';
import { usePermisos } from '@/features/seguridad/permisos';
import type { EstadoGuia, OrdenDespacho } from './types';
import { ListToolbar } from '@/components/ui/ListToolbar/ListToolbar';
import { useRangoFechas } from '@/components/ui/ListToolbar/useRangoFechas';
import { ordenar, porFecha, porTexto, type Criterio, type Orden } from '@/lib/ordenar';

/**
 * Pestañas del listado: cada una agrupa las órdenes de un estado de la guía. El estado `Preparacion` pertenece al modelo
 * de datos, pero ninguna operación lo asigna, por lo que no tiene pestaña.
 */
const PESTANAS: { value: string; label: string; estado: EstadoGuia }[] = [
  { value: 'pendientes', label: 'Pendientes de despacho', estado: 'Emitida' },
  { value: 'confirmada', label: 'Salida confirmada', estado: 'SalidaConfirmada' },
  { value: 'entregadas', label: 'Entregadas', estado: 'Entregada' },
];

const schemaMotivo = z.object({
  motivo: z.string().trim().min(1, 'Indicar el motivo de la reimpresión.'),
});

const FORMULARIO_REIMPRESION = 'formulario-reimpresion';

const CRITERIOS_ORDENES: Criterio<OrdenDespacho>[] = [
  porFecha('fecha', (o) => o.fecha ?? ''),
  porTexto('cliente', 'Cliente', (o) => o.cliente),
  porTexto('id', 'Orden', (o) => o.id),
];

const CRITERIOS_VENTAS: Criterio<VentaParaOrden>[] = [
  porFecha('fecha', (v) => v.venta.fecha),
  porTexto('cliente', 'Cliente', (v) => v.cliente),
];

const columnsOrdenes: Column<OrdenDespacho>[] = [
  { key: 'id', header: 'Orden', mono: true, primary: true, sortable: true },
  {
    key: 'fecha',
    header: 'Fecha',
    sortable: true,
    render: (o) => (o.fecha ? formatDate(o.fecha) : '—'),
  },
  { key: 'venta', header: 'Venta', mono: true },
  { key: 'cliente', header: 'Cliente', sortable: true },
  { key: 'entrega', header: 'Entrega', phone: false },
  {
    key: 'productos',
    header: 'Productos',
    numeric: true,
    render: (o) => (
      <>
        <span>{o.lineas.length === 1 ? '1 línea' : `${o.lineas.length} líneas`}</span>
        {!reservaCompleta(o.lineas) && (
          <Text component="span" display="block" size="sm" fw={600} c="warning">
            <Icon name="alert-triangle" size={16} /> Reserva incompleta
          </Text>
        )}
      </>
    ),
  },
  {
    key: 'estado',
    header: 'Estado',
    render: (o) => <StatusBadge entity="guia" value={o.estado} />,
  },
];

/** CU-06: órdenes de despacho por estado y ventas listas para generar su orden. */
export function DespachosPage() {
  const puede = usePermisos();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [pestana, setPestana] = useState(PESTANAS[0]!.value);
  const [busqueda, setBusqueda] = useState('');
  const [orden, setOrden] = useState<Orden>({ key: 'fecha', dir: 'desc' });
  const rango = useRangoFechas();
  const [busquedaVenta, setBusquedaVenta] = useState('');
  const [ordenVentas, setOrdenVentas] = useState<Orden>({ key: 'fecha', dir: 'desc' });
  const rangoVentas = useRangoFechas();
  /** Venta elegida para generar su orden o reimprimir la existente. */
  const [seleccion, setSeleccion] = useState<VentaParaOrden | null>(null);

  const ordenes = useQuery({ queryKey: ['ordenes'], queryFn: listarOrdenes });
  const ventas = useQuery({ queryKey: ['ventas-para-orden'], queryFn: ventasParaOrden });
  const formMotivo = useForm({
    initialValues: { motivo: '' },
    validate: zod4Resolver(schemaMotivo),
  });

  const todas = ordenes.data ?? [];
  const pestanaActiva = PESTANAS.find((p) => p.value === pestana) ?? PESTANAS[0]!;
  const termino = busqueda.trim().toLowerCase();
  const filtradas = todas.filter(
    (o) =>
      o.estado === pestanaActiva.estado &&
      rango.incluye(o.fecha) &&
      (!termino || [o.id, o.venta, o.cliente].some((t) => t.toLowerCase().includes(termino))),
  );
  const visibles = ordenar(filtradas, orden, CRITERIOS_ORDENES);

  const terminoVenta = busquedaVenta.trim().toLowerCase();
  // El servidor entrega primero la venta más antigua; se invierte para partir de lo más reciente.
  const ventasVisibles = ordenar(
    [...(ventas.data ?? [])]
      .reverse()
      .filter(
        (v) =>
          rangoVentas.incluye(v.venta.fecha) &&
          (!terminoVenta ||
            [v.venta.id, v.cliente].some((t) => t.toLowerCase().includes(terminoVenta))),
      ),
    ordenVentas,
    CRITERIOS_VENTAS,
  );

  const cerrarSeleccion = () => {
    setSeleccion(null);
    formMotivo.reset();
  };

  const invalidar = () => {
    void queryClient.invalidateQueries({ queryKey: ['ordenes'] });
    void queryClient.invalidateQueries({ queryKey: ['ventas-para-orden'] });
  };

  const generar = useMutation({
    mutationFn: ({ ventaId, datos }: { ventaId: string; datos: DatosEmision }) =>
      generarOrden(ventaId, datos),
    onSuccess: (orden) => {
      cerrarSeleccion();
      invalidar();
      void navigate(`/despachos/${orden.id}`);
    },
    onError: (e) => {
      cerrarSeleccion();
      notifications.show({
        color: 'danger',
        title: 'No se pudo generar la orden',
        message: e.message,
      });
    },
  });

  const reimprimir = useMutation({
    mutationFn: (motivo: string) => reimprimirOrden(seleccion!.orden!.id, motivo),
    onSuccess: (orden) => {
      cerrarSeleccion();
      void navigate(`/despachos/${orden.id}/imprimir`);
    },
    onError: (e) => {
      notifications.show({
        color: 'danger',
        title: 'No se pudo reimprimir la orden',
        message: e.message,
      });
    },
  });

  const columnsVentas: Column<VentaParaOrden>[] = [
    { key: 'venta', header: 'Venta', mono: true, primary: true, render: (v) => v.venta.id },
    { key: 'cliente', header: 'Cliente', sortable: true, render: (v) => v.cliente },
    {
      key: 'fecha',
      header: 'Fecha',
      sortable: true,
      phone: false,
      render: (v) => formatDate(v.venta.fecha),
    },
    {
      key: 'orden',
      header: 'Orden',
      render: (v) => (v.orden ? `Con orden ${v.orden.id}` : 'Sin orden'),
    },
    // Generar la orden es del Almacenero; el Vendedor la genera solo para retiros en tienda; el Administrador consulta.
    ...(puede('operarDespacho') || puede('despacharRetiro')
      ? [
          {
            key: 'accion',
            header: 'Acción',
            render: (v: VentaParaOrden) => (
              <Button
                size="sm"
                variant="default"
                leftSection={<Icon name="despacho" size={16} />}
                aria-label={`Generar orden de despacho para ${v.venta.id}`}
                onClick={() => setSeleccion(v)}
              >
                Generar orden de despacho
              </Button>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <PageHeader
        title="Despachos"
        description="Órdenes de despacho por estado y ventas listas para despachar."
      />
      <Tabs
        aria-label="Estado de los despachos"
        value={pestana}
        onChange={setPestana}
        items={PESTANAS.map((p) => ({
          value: p.value,
          label: p.label,
          count: todas.filter((o) => o.estado === p.estado).length,
        }))}
      />
      <div role="tabpanel" aria-label={pestanaActiva.label}>
        <ListToolbar
          fijos={
            <SearchInput
              label="Buscar"
              aria-label="Buscar por orden, venta o cliente"
              placeholder="Número o cliente"
              value={busqueda}
              onChange={setBusqueda}
            />
          }
          campos={rango.campos}
          activos={rango.activos}
          onLimpiar={rango.limpiar}
          resumen={`${visibles.length} órdenes con los filtros aplicados.`}
          criterios={CRITERIOS_ORDENES}
          orden={orden}
          onOrden={setOrden}
        />
        <QueryTable
          query={{ data: visibles, isLoading: ordenes.isLoading, isError: ordenes.isError }}
          errorTitle="No se pudieron cargar las órdenes"
          caption={`Órdenes de despacho: ${pestanaActiva.label.toLowerCase()}`}
          columns={columnsOrdenes}
          rowKey="id"
          sort={orden}
          onSort={setOrden}
          onRowClick={(o) => void navigate(`/despachos/${o.id}`)}
        />
      </div>

      <Box mt="lg">
        <Card title="Ventas listas para generar orden" padded={false}>
          <Box px="md">
            <ListToolbar
              fijos={
                <SearchInput
                  label="Buscar"
                  aria-label="Buscar venta por número o cliente"
                  placeholder="Venta o cliente"
                  value={busquedaVenta}
                  onChange={setBusquedaVenta}
                />
              }
              campos={rangoVentas.campos}
              activos={rangoVentas.activos}
              onLimpiar={rangoVentas.limpiar}
              resumen={`${ventasVisibles.length} ventas con los filtros aplicados.`}
              criterios={CRITERIOS_VENTAS}
              orden={ordenVentas}
              onOrden={setOrdenVentas}
            />
          </Box>
          <QueryTable
            query={{ data: ventasVisibles, isLoading: ventas.isLoading, isError: ventas.isError }}
            sort={ordenVentas}
            onSort={setOrdenVentas}
            errorTitle="No se pudieron cargar las ventas"
            caption="Ventas listas para generar orden de despacho"
            columns={columnsVentas}
            rowKey={(v) => v.venta.id}
          />
        </Card>
      </Box>

      <GenerarOrdenModal
        venta={seleccion && !seleccion.orden ? seleccion : null}
        soloRetiro={!puede('operarDespacho')}
        loading={generar.isPending}
        onClose={cerrarSeleccion}
        onSubmit={(datos) => seleccion && generar.mutate({ ventaId: seleccion.venta.id, datos })}
      />

      <Modal
        open={!!seleccion?.orden}
        title={`La venta ya tiene la orden ${seleccion?.orden?.id ?? ''}`}
        size="sm"
        onClose={cerrarSeleccion}
        persistent={reimprimir.isPending}
        footer={
          <>
            <Button variant="default" onClick={cerrarSeleccion} disabled={reimprimir.isPending}>
              Cancelar
            </Button>
            <Button type="submit" form={FORMULARIO_REIMPRESION} loading={reimprimir.isPending}>
              Reimprimir orden
            </Button>
          </>
        }
      >
        <form
          id={FORMULARIO_REIMPRESION}
          noValidate
          onSubmit={formMotivo.onSubmit((v) => reimprimir.mutate(v.motivo))}
        >
          <Text mb="md">Reimprimir exige una validación adicional: indicar el motivo.</Text>
          <TextInput
            label="Motivo de la reimpresión"
            required
            autoComplete="off"
            {...formMotivo.getInputProps('motivo')}
          />
        </form>
      </Modal>
    </>
  );
}
