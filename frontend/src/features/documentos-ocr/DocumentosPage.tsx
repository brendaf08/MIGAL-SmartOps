import { Button, Select } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { StatusBadge } from '@/components/domain/StatusBadge/StatusBadge';
import { STATUS } from '@/components/domain/StatusBadge/status';
import { PageHeader } from '@/components/layout/PageHeader/PageHeader';
import { type Column } from '@/components/ui/DataTable/DataTable';
import { Icon } from '@/components/ui/Icon/Icon';
import { QueryTable } from '@/components/ui/QueryTable/QueryTable';
import { Tabs } from '@/components/ui/Tabs/Tabs';
import { formatDate } from '@/lib/format';
import { listarDocumentos, type Documento, type EstadoDocumento } from './api';
import { ListToolbar } from '@/components/ui/ListToolbar/ListToolbar';
import { useRangoFechas } from '@/components/ui/ListToolbar/useRangoFechas';
import { SearchInput } from '@/components/ui/SearchInput/SearchInput';
import { ordenar, porFecha, porTexto, type Criterio, type Orden } from '@/lib/ordenar';

const ESTADOS: EstadoDocumento[] = ['Pendiente', 'Procesado_OCR', 'Validado'];

const CRITERIOS: Criterio<Documento>[] = [
  porFecha('fecha', (d) => d.fecha),
  porTexto('archivo', 'Documento', (d) => d.archivo),
];

/** CU-08: documentos procesados por OCR. Procesar un documento no genera ventas, reservas ni movimientos. */
export function DocumentosPage() {
  const navigate = useNavigate();
  const [estado, setEstado] = useState<EstadoDocumento>('Pendiente');
  const query = useQuery({ queryKey: ['documentos'], queryFn: listarDocumentos });
  const documentos = query.data ?? [];
  const [q, setQ] = useState('');
  const [tipo, setTipo] = useState('');
  const [orden, setOrden] = useState<Orden>({ key: 'fecha', dir: 'desc' });
  const rango = useRangoFechas();
  const tipos = [...new Set(documentos.map((d) => d.tipo))];

  const columns: Column<Documento>[] = [
    { key: 'archivo', header: 'Documento', primary: true, sortable: true },
    { key: 'tipo', header: 'Tipo', phone: false },
    { key: 'fecha', header: 'Fecha', sortable: true, render: (d) => formatDate(d.fecha) },
    {
      key: 'estado',
      header: 'Estado',
      render: (d) => <StatusBadge entity="documento" value={d.estado} />,
    },
    {
      key: 'revisar',
      header: 'Acción',
      render: (d) => (
        <Button
          variant="default"
          size="compact-md"
          aria-label={`Revisar ${d.archivo}`}
          leftSection={<Icon name="eye" size={16} />}
          onClick={() => void navigate(`/documentos/${d.id}/revision`)}
        >
          Revisar
        </Button>
      ),
    },
  ];

  const termino = q.trim().toLowerCase();
  const filtrados = ordenar(
    documentos.filter(
      (d) =>
        d.estado === estado &&
        (!tipo || d.tipo === tipo) &&
        rango.incluye(d.fecha) &&
        (!termino || d.archivo.toLowerCase().includes(termino)),
    ),
    orden,
    CRITERIOS,
  );

  return (
    <>
      <PageHeader
        title="Documentos OCR"
        description="Notas, pedidos y guías procesados para precargar datos; el usuario siempre los revisa antes de confirmar."
        actions={
          <Button
            leftSection={<Icon name="scan" />}
            onClick={() => void navigate('/documentos/procesar')}
          >
            Procesar documento
          </Button>
        }
      />
      <Tabs
        aria-label="Filtrar documentos por estado"
        value={estado}
        onChange={(valor) => setEstado(valor as EstadoDocumento)}
        items={ESTADOS.map((e) => ({
          value: e,
          label: STATUS.documento[e][1],
          count: documentos.filter((d) => d.estado === e).length,
        }))}
      />
      <div role="tabpanel" aria-label={STATUS.documento[estado][1]}>
        <ListToolbar
          fijos={
            <SearchInput
              label="Buscar"
              aria-label="Buscar por nombre de documento"
              placeholder="Nombre del archivo"
              value={q}
              onChange={setQ}
            />
          }
          campos={[
            <Select
              key="tipo"
              label="Tipo de documento"
              placeholder="Todos"
              clearable
              data={tipos}
              value={tipo || null}
              onChange={(v) => setTipo(v ?? '')}
            />,
            ...rango.campos,
          ]}
          activos={[
            ...(tipo ? [{ id: 'tipo', texto: `Tipo: ${tipo}`, quitar: () => setTipo('') }] : []),
            ...rango.activos,
          ]}
          onLimpiar={() => {
            setTipo('');
            rango.limpiar();
          }}
          resumen={`${filtrados.length} documentos con los filtros aplicados.`}
          criterios={CRITERIOS}
          orden={orden}
          onOrden={setOrden}
        />
        <QueryTable
          sort={orden}
          onSort={setOrden}
          query={{ data: filtrados, isLoading: query.isLoading, isError: query.isError }}
          errorTitle="No se pudieron cargar los documentos"
          caption="Documentos procesados"
          columns={columns}
          rowKey="id"
        />
      </div>
    </>
  );
}
