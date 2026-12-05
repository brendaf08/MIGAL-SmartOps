import { Button, Group, Select, Stack, Text, useMatches } from '@mantine/core';
import { useState, type ReactNode } from 'react';
import type { Criterio, Orden } from '@/lib/ordenar';
import { Icon } from '../Icon/Icon';
import { Modal } from '../Modal/Modal';
import classes from './ListToolbar.module.css';

/** Filtro aplicado: rótulo de su etiqueta y acción que lo retira. */
export interface FiltroActivo {
  id: string;
  texto: string;
  quitar: () => void;
}

export interface ListToolbarProps<T> {
  /** Búsqueda u otros controles visibles en todos los anchos. */
  fijos?: ReactNode;
  /** Campos de filtro, con `key`: en escritorio acompañan a los controles fijos y en teléfono van en una hoja. */
  campos?: ReactNode[];
  activos?: FiltroActivo[];
  onLimpiar?: () => void;
  /** Texto de la hoja de filtros con la cantidad de resultados. */
  resumen?: string;
  criterios: Criterio<T>[];
  orden: Orden;
  onOrden: (orden: Orden) => void;
}

const opcionesDe = <T,>(criterios: Criterio<T>[]) =>
  criterios.flatMap((c) =>
    (c.primero === 'desc' ? (['desc', 'asc'] as const) : (['asc', 'desc'] as const)).map((dir) => ({
      value: `${c.key}:${dir}`,
      label: c[dir],
    })),
  );

/** Barra común de los listados: búsqueda, filtros con sus etiquetas y criterio de ordenamiento. */
export function ListToolbar<T>({
  fijos,
  campos = [],
  activos = [],
  onLimpiar,
  resumen,
  criterios,
  orden,
  onOrden,
}: ListToolbarProps<T>) {
  const enHoja = useMatches({ base: true, sm: false });
  const [hojaAbierta, setHojaAbierta] = useState(false);

  const selectorDeOrden = (
    <Select
      className={classes.orden}
      label="Ordenar por"
      data={opcionesDe(criterios)}
      value={`${orden.key}:${orden.dir}`}
      onChange={(valor) => {
        if (!valor) return;
        const [key, dir] = valor.split(':') as [string, Orden['dir']];
        onOrden({ key, dir });
      }}
    />
  );

  return (
    <div className={classes.barra}>
      {enHoja ? (
        <Stack gap="sm">
          {fijos}
          <Group gap="sm" align="flex-end" wrap="nowrap">
            {campos.length > 0 && (
              <Button
                variant="default"
                leftSection={<Icon name="filter" />}
                onClick={() => setHojaAbierta(true)}
              >
                {activos.length > 0 ? `Filtros (${activos.length})` : 'Filtros'}
              </Button>
            )}
            {selectorDeOrden}
          </Group>
        </Stack>
      ) : (
        <div className={classes.campos}>
          {fijos}
          {campos}
          {selectorDeOrden}
        </div>
      )}
      {activos.length > 0 && (
        <Group gap="xs" wrap="wrap" role="group" aria-label="Filtros aplicados">
          {activos.map(({ id, texto, quitar }) => (
            <Button
              key={id}
              variant="light"
              size="compact-sm"
              aria-label={`Quitar filtro ${texto}`}
              rightSection={<Icon name="close" size={16} />}
              onClick={quitar}
            >
              {texto}
            </Button>
          ))}
          <Button variant="subtle" size="compact-sm" onClick={onLimpiar}>
            Limpiar filtros
          </Button>
        </Group>
      )}
      <Modal
        open={enHoja && hojaAbierta}
        title="Filtros"
        onClose={() => setHojaAbierta(false)}
        footer={
          <>
            <Button variant="default" onClick={onLimpiar}>
              Limpiar filtros
            </Button>
            <Button onClick={() => setHojaAbierta(false)}>Ver resultados</Button>
          </>
        }
      >
        <Stack gap="md">
          {campos}
          {resumen && (
            <Text size="sm" c="dimmed">
              {resumen}
            </Text>
          )}
        </Stack>
      </Modal>
    </div>
  );
}
