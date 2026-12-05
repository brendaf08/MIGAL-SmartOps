import { Button, Select } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { StatusBadge } from '@/components/domain/StatusBadge/StatusBadge';
import { PageHeader } from '@/components/layout/PageHeader/PageHeader';
import { type Column } from '@/components/ui/DataTable/DataTable';
import { Icon } from '@/components/ui/Icon/Icon';
import { Pagination } from '@/components/ui/Pagination/Pagination';
import { QueryTable } from '@/components/ui/QueryTable/QueryTable';
import { SearchInput } from '@/components/ui/SearchInput/SearchInput';
import { formatNumber } from '@/lib/format';
import {
  buscarCatalogo,
  CRITERIOS_CATALOGO,
  listarCategorias,
  ORDEN_CATALOGO,
  type EstadoProducto,
  type ProductoCatalogo,
} from './api';
import classes from './Catalogo.module.css';
import { ListToolbar } from '@/components/ui/ListToolbar/ListToolbar';

const PAGE_SIZE = 20;

/** Opción "Todos" del filtro de estado; el valor vacío se reserva para el `Select` sin selección. */
const TODOS = 'Todos';
const ESTADOS = [TODOS, 'Activo', 'Inactivo'];

const columns: Column<ProductoCatalogo>[] = [
  { key: 'sku', header: 'SKU', mono: true, sortable: true },
  {
    key: 'nombreOficial',
    header: 'Producto',
    sortable: true,
    primary: true,
    render: (p) => (
      <>
        <div>{p.nombre}</div>
        <small className={classes.categoria}>{p.categoria}</small>
      </>
    ),
  },
  { key: 'unidad', header: 'Unidad', phone: false },
  {
    key: 'minimo',
    header: 'Stock mínimo',
    numeric: true,
    render: (p) => formatNumber(p.minimo),
  },
  {
    key: 'estado',
    header: 'Estado',
    render: (p) => <StatusBadge entity="registro" value={p.estado} />,
  },
];

/** CU-03: catálogo maestro de productos, con búsqueda, filtros, paginación y acceso a la ficha. */
export function CatalogoPage() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [debouncedQ] = useDebouncedValue(q, 300);
  const [categoria, setCategoria] = useState('');
  const [estado, setEstado] = useState<EstadoProducto | ''>('');
  const [page, setPage] = useState(1);
  const [orden, setOrden] = useState(ORDEN_CATALOGO);

  const categorias = useQuery({ queryKey: ['catalogo-categorias'], queryFn: listarCategorias });
  const query = useQuery({
    queryKey: ['catalogo', debouncedQ, categoria, estado, page, orden],
    queryFn: () =>
      buscarCatalogo({ q: debouncedQ, categoria, estado, page, pageSize: PAGE_SIZE, orden }),
    placeholderData: keepPreviousData,
  });

  /** Cambiar un filtro vuelve a la primera página de resultados. */
  const conFiltro =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setPage(1);
    };

  return (
    <>
      <PageHeader
        title="Catálogo"
        description="Productos del catálogo maestro con su unidad y stock mínimo."
        actions={
          <Button component={Link} to="/catalogo/nuevo" leftSection={<Icon name="plus" />}>
            Registrar producto
          </Button>
        }
      />
      <ListToolbar
        fijos={
          <SearchInput
            label="Buscar"
            aria-label="Buscar producto"
            placeholder="Nombre o SKU"
            value={q}
            onChange={conFiltro(setQ)}
          />
        }
        campos={[
          <Select
            key="categoria"
            label="Categoría"
            aria-label="Filtrar por categoría"
            placeholder="Todas las categorías"
            clearable
            data={categorias.data ?? []}
            value={categoria || null}
            onChange={(value) => conFiltro(setCategoria)(value ?? '')}
          />,
          <Select
            key="estado"
            label="Estado"
            aria-label="Filtrar por estado"
            allowDeselect={false}
            data={ESTADOS}
            value={estado || TODOS}
            onChange={(value) =>
              conFiltro(setEstado)(value === TODOS || !value ? '' : (value as EstadoProducto))
            }
          />,
        ]}
        activos={[
          ...(categoria
            ? [
                {
                  id: 'categoria',
                  texto: `Categoría: ${categoria}`,
                  quitar: () => conFiltro(setCategoria)(''),
                },
              ]
            : []),
          ...(estado
            ? [{ id: 'estado', texto: `Estado: ${estado}`, quitar: () => conFiltro(setEstado)('') }]
            : []),
        ]}
        onLimpiar={() => {
          conFiltro(setCategoria)('');
          setEstado('');
        }}
        resumen={`${query.data?.total ?? 0} productos con los filtros aplicados.`}
        criterios={CRITERIOS_CATALOGO}
        orden={orden}
        onOrden={conFiltro(setOrden)}
      />
      <QueryTable
        query={{
          data: query.data?.items,
          isLoading: query.isLoading,
          isError: query.isError,
        }}
        errorTitle="No se pudo cargar el catálogo"
        caption="Catálogo de productos"
        columns={columns}
        rowKey="sku"
        sort={orden}
        onSort={conFiltro(setOrden)}
        onRowClick={(p) => void navigate(`/catalogo/${p.sku}`)}
      />
      {query.data && query.data.total > 0 && (
        <Pagination page={page} total={query.data.total} pageSize={PAGE_SIZE} onChange={setPage} />
      )}
    </>
  );
}
