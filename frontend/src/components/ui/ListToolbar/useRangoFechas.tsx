import { TextInput } from '@mantine/core';
import { useState } from 'react';
import { enRango } from '@/lib/ordenar';
import { formatDate } from '@/lib/format';
import type { FiltroActivo } from './ListToolbar';

/** Filtro por rango de fechas: campos, etiquetas de lo aplicado y comprobación de cada día. */
export function useRangoFechas() {
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');

  const campos = [
    <TextInput
      key="desde"
      type="date"
      label="Desde"
      max={hasta || undefined}
      value={desde}
      onChange={(e) => setDesde(e.currentTarget.value)}
    />,
    <TextInput
      key="hasta"
      type="date"
      label="Hasta"
      min={desde || undefined}
      value={hasta}
      onChange={(e) => setHasta(e.currentTarget.value)}
    />,
  ];

  const activos: FiltroActivo[] = [];
  if (desde) {
    activos.push({ id: 'desde', texto: `Desde ${formatDate(desde)}`, quitar: () => setDesde('') });
  }
  if (hasta) {
    activos.push({ id: 'hasta', texto: `Hasta ${formatDate(hasta)}`, quitar: () => setHasta('') });
  }

  return {
    desde,
    hasta,
    campos,
    activos,
    incluye: (dia: string | undefined) => enRango(dia, desde, hasta),
    limpiar: () => {
      setDesde('');
      setHasta('');
    },
  };
}
