import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import * as matchers from 'vitest-axe/matchers';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderApp } from '@/test/renderApp';
import { ORDENES } from './fixtures';
import { REIMPRESIONES } from './ordenes/api';

expect.extend(matchers);

/** Deja una orden de prueba como ya impresa. */
const marcarImpresa = (id: string) => {
  ORDENES.find((o) => o.id === id)!.impresa = true;
};

/** Quita las órdenes creadas por cada prueba para que no afecten a las siguientes. */
afterEach(() => {
  window.sessionStorage.clear();
  const i = ORDENES.findIndex((o) => o.id === 'D-0032');
  if (i >= 0) ORDENES.splice(i, 1);
  ORDENES.forEach((o) => delete o.impresa);
  REIMPRESIONES.length = 0;
  vi.restoreAllMocks();
});

describe('Lista de despachos', () => {
  it('agrupa las órdenes por pestaña con su recuento', async () => {
    renderApp('/despachos', 'Almacenero');

    const pendientes = await screen.findByRole('tab', { name: /Pendientes de despacho/ });
    await waitFor(() => expect(within(pendientes).getByText('2')).toBeInTheDocument());
    expect(await screen.findByText('D-0030')).toBeInTheDocument();
    expect(screen.queryByText('D-0029')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: /Entregadas/ }));

    expect(await screen.findByText('D-0029')).toBeInTheDocument();
    expect(screen.queryByText('D-0030')).not.toBeInTheDocument();
  });

  it('avisa con texto cuando la reserva de una orden no cubre la cantidad', async () => {
    renderApp('/despachos', 'Almacenero');

    expect(await screen.findByText('Reserva incompleta')).toBeInTheDocument();
  });

  it('genera una orden Emitida desde una venta lista tras la confirmación', async () => {
    renderApp('/despachos', 'Almacenero');

    await userEvent.click(
      await screen.findByRole('button', { name: 'Generar orden de despacho para V-0041' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Generar la orden de despacho de la venta V-0041',
    });
    expect(within(dialog).getByLabelText(/Dirección de entrega/)).toHaveValue(
      'Av. Argentina 1870, Callao',
    );
    expect(dialog).toHaveTextContent('¿De dónde sale cada producto?');
    expect(
      await within(dialog).findByText('Cemento Sol tipo I, bolsa 42.5 kg'),
    ).toBeInTheDocument();

    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Generar orden de despacho' }),
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Orden de despacho D-0032' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Emitida')).toBeInTheDocument();
    expect(ORDENES.find((o) => o.id === 'D-0032')?.estado).toBe('Emitida');
  });

  it('exige el motivo para reimprimir la orden de una venta que ya la tiene', async () => {
    marcarImpresa('D-0031');
    renderApp('/despachos', 'Almacenero');

    await userEvent.click(
      await screen.findByRole('button', { name: 'Reimprimir la orden D-0031 de V-0038' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'La orden D-0031 ya se imprimió' });
    expect(dialog).toHaveTextContent('Reimprimir exige una validación adicional');

    await userEvent.click(within(dialog).getByRole('button', { name: 'Reimprimir orden' }));

    expect(await within(dialog).findByText('Indicar el motivo de la reimpresión.')).toBeVisible();
    expect(REIMPRESIONES).toHaveLength(0);

    await userEvent.type(
      within(dialog).getByRole('textbox', { name: 'Motivo de la reimpresión' }),
      'Impresión dañada',
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reimprimir orden' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Orden de despacho D-0031' }),
    ).toBeInTheDocument();
    expect(REIMPRESIONES).toEqual([{ ordenId: 'D-0031', motivo: 'Impresión dañada' }]);
  });

  it('ofrece imprimir sin motivo la orden que aún no se ha impreso', async () => {
    renderApp('/despachos', 'Almacenero');

    await userEvent.click(
      await screen.findByRole('button', { name: 'Imprimir la orden D-0031 de V-0038' }),
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Orden de despacho D-0031' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('permite al Vendedor generar órdenes solo para retiro en tienda', async () => {
    renderApp('/despachos', 'Vendedor');

    await userEvent.click(
      await screen.findByRole('button', { name: 'Generar orden de despacho para V-0041' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Generar la orden de despacho de la venta V-0041',
    });
    expect(within(dialog).getByRole('radio', { name: 'Envío a una dirección' })).toBeDisabled();
    expect(within(dialog).getByRole('radio', { name: /Retiro en tienda/ })).toBeChecked();
    expect(within(dialog).queryByLabelText(/Dirección de entrega/)).not.toBeInTheDocument();
  });

  it('no permite a un Reponedor acceder a los despachos', async () => {
    renderApp('/despachos', 'Reponedor');

    const titulo = await screen.findByRole('heading', { level: 1 });
    expect(titulo).not.toHaveTextContent('Despachos');
  });

  it('no tiene violaciones de accesibilidad', async () => {
    const { container } = renderApp('/despachos', 'Almacenero');

    await screen.findByText('D-0030');

    expect(
      await axe(container, { rules: { 'color-contrast': { enabled: false } } }),
    ).toHaveNoViolations();
  });
});

describe('Orden de despacho imprimible', () => {
  it('muestra los datos de la venta y los tres espacios de firma', async () => {
    renderApp('/despachos/D-0031/imprimir', 'Almacenero');

    const documento = await screen.findByRole('article');
    expect(
      within(documento).getByRole('heading', { level: 1, name: 'Orden de despacho D-0031' }),
    ).toBeInTheDocument();
    expect(documento).toHaveTextContent('V-0038');
    expect(documento).toHaveTextContent('Constructora Los Andes S.A.C.');
    expect(documento).toHaveTextContent('Av. Javier Prado Este 4200, San Borja, Lima');
    for (const firma of ['Despachó', 'Chofer', 'Recibió']) {
      expect(within(documento).getByText(firma)).toBeInTheDocument();
    }
  });

  it('registra la primera impresión sin motivo y después exige la reimpresión', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    renderApp('/despachos/D-0031/imprimir', 'Almacenero');

    await userEvent.click(await screen.findByRole('button', { name: 'Imprimir' }));

    await waitFor(() => expect(print).toHaveBeenCalledTimes(1));
    expect(ORDENES.find((o) => o.id === 'D-0031')?.impresa).toBe(true);
    act(() => {
      window.dispatchEvent(new Event('afterprint'));
    });

    await userEvent.click(await screen.findByRole('button', { name: 'Reimprimir' }));
    const dialogo = await screen.findByRole('dialog', { name: 'La orden D-0031 ya se imprimió' });
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Reimprimir orden' }));
    expect(await within(dialogo).findByText('Indicar el motivo de la reimpresión.')).toBeVisible();
    expect(print).toHaveBeenCalledTimes(1);

    await userEvent.type(
      within(dialogo).getByRole('textbox', { name: 'Motivo de la reimpresión' }),
      'Documento dañado',
    );
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Reimprimir orden' }));

    await waitFor(() => expect(print).toHaveBeenCalledTimes(2));
    expect(REIMPRESIONES).toEqual([{ ordenId: 'D-0031', motivo: 'Documento dañado' }]);
  });

  it('permite una impresión al llegar con la reimpresión ya registrada desde el listado', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    marcarImpresa('D-0031');
    renderApp('/despachos', 'Almacenero');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Reimprimir la orden D-0031 de V-0038' }),
    );
    const dialogo = await screen.findByRole('dialog');
    await userEvent.type(
      within(dialogo).getByRole('textbox', { name: 'Motivo de la reimpresión' }),
      'Impresión dañada',
    );
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Reimprimir orden' }));

    await userEvent.click(await screen.findByRole('button', { name: 'Imprimir' }));
    expect(print).toHaveBeenCalledTimes(1);
    act(() => {
      window.dispatchEvent(new Event('afterprint'));
    });

    expect(await screen.findByRole('button', { name: 'Reimprimir' })).toBeInTheDocument();
    expect(REIMPRESIONES).toHaveLength(1);
  });

  it('no ofrece al Vendedor reimprimir una orden ya impresa', async () => {
    const orden = ORDENES.find((o) => o.id === 'D-0031')!;
    orden.tipoEntrega = 'retiro_tienda';
    orden.impresa = true;
    renderApp('/despachos/D-0031/imprimir', 'Vendedor');

    expect(
      await screen.findByText('La reimpresión la registra el Almacenero.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /imprimir/i })).not.toBeInTheDocument();
    delete orden.tipoEntrega;
  });

  it('muestra al Administrador el documento sin permitir imprimirlo', async () => {
    renderApp('/despachos/D-0031/imprimir', 'Administrador');

    expect(await screen.findByText('Documento de consulta')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /imprimir/i })).not.toBeInTheDocument();
  });

  it('no tiene violaciones de accesibilidad', async () => {
    const { container } = renderApp('/despachos/D-0031/imprimir', 'Almacenero');

    await screen.findByRole('article');

    expect(
      await axe(container, { rules: { 'color-contrast': { enabled: false } } }),
    ).toHaveNoViolations();
  });
});

describe('Ruta de despachos imprimibles', () => {
  it('se conserva la ficha de la orden en su ruta', async () => {
    renderApp('/despachos/D-0031', 'Almacenero');

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { level: 1, name: 'Orden de despacho D-0031' }),
      ).toBeInTheDocument(),
    );
  });
});
