import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/renderApp';
import { VENTAS } from '@/features/comercial/ventas/fixtures';

/** Primera celda de cada fila de datos, en el orden en que se muestran. */
const primeraColumna = (tabla: HTMLElement) =>
  within(tabla)
    .getAllByRole('row')
    .slice(1)
    .map((fila) => within(fila).getAllByRole('cell')[0]!.textContent);

async function ordenarPor(opcion: string) {
  await userEvent.click(screen.getByRole('combobox', { name: 'Ordenar por' }));
  await userEvent.click(await screen.findByRole('option', { name: opcion, hidden: true }));
}

/* Sin `matchMedia` el viewport se toma como teléfono: los campos de filtro van en la hoja. */
describe('Orden y filtros de los listados', { timeout: 30000 }, () => {
  it('muestra primero las ventas más recientes y permite invertir el orden', async () => {
    renderApp('/ventas', 'Vendedor');
    const tabla = await screen.findByRole('table', { name: 'Ventas' });
    await within(tabla).findByText('V-0040');

    const porFecha = [...VENTAS].sort((a, b) => b.fecha.localeCompare(a.fecha));
    expect(primeraColumna(tabla)[0]).toBe(porFecha[0]!.id);
    expect(primeraColumna(tabla).at(-1)).toBe(porFecha.at(-1)!.id);

    await ordenarPor('Más antiguos primero');
    await waitFor(() => expect(primeraColumna(tabla)[0]).toBe(porFecha.at(-1)!.id));
  });

  it('filtra por fechas desde la hoja y retira el filtro con su etiqueta', async () => {
    renderApp('/ventas', 'Vendedor');
    const tabla = await screen.findByRole('table', { name: 'Ventas' });
    await within(tabla).findByText('V-0040');

    await userEvent.click(screen.getByRole('button', { name: /^Filtros/ }));
    const hoja = await screen.findByRole('dialog', { name: 'Filtros' });
    await userEvent.type(within(hoja).getByLabelText('Desde'), '2026-11-07');
    await userEvent.click(within(hoja).getByRole('button', { name: 'Ver resultados' }));

    const desde = VENTAS.filter((v) => v.fecha >= '2026-11-07');
    await waitFor(() => expect(primeraColumna(tabla)).toHaveLength(desde.length));
    expect(screen.getByRole('button', { name: 'Filtros (1)' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Quitar filtro Desde 07/11/2026' }));
    await waitFor(() => expect(primeraColumna(tabla)).toHaveLength(VENTAS.length));
  });

  it('ordena el Kardex del más antiguo al más reciente cuando se pide', async () => {
    renderApp('/kardex', 'Almacenero');
    const tabla = await screen.findByRole('table', { name: 'Movimientos de Kardex' });
    await within(tabla).findByText('−200');
    const recientes = primeraColumna(tabla);

    await ordenarPor('Más antiguos primero');

    await waitFor(() => expect(primeraColumna(tabla)[0]).toBe(recientes.at(-1)));
  });

  it('no ofrece la pestaña de un estado de despacho que ninguna operación asigna', async () => {
    renderApp('/despachos', 'Almacenero');

    expect(await screen.findByRole('tab', { name: /Pendientes de despacho/ })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /En preparación/ })).not.toBeInTheDocument();
  });
});
