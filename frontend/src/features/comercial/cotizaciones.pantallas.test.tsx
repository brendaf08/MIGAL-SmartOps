import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'vitest-axe';
import * as matchers from 'vitest-axe/matchers';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { renderApp } from '@/test/renderApp';
import { CLIENTES } from './clientes/fixtures';
import { esquemaCotizacion } from './cotizaciones/esquema';
import { COTIZACIONES } from './fixtures';

expect.extend(matchers);

/** Copia del estado inicial de los datos de prueba, para restaurarlo tras cada prueba. */
let inicial: typeof COTIZACIONES;
let clientesIniciales: typeof CLIENTES;
beforeAll(() => {
  inicial = JSON.parse(JSON.stringify(COTIZACIONES)) as typeof COTIZACIONES;
  clientesIniciales = JSON.parse(JSON.stringify(CLIENTES)) as typeof CLIENTES;
});

afterEach(() => {
  window.sessionStorage.clear();
  COTIZACIONES.splice(0, COTIZACIONES.length, ...JSON.parse(JSON.stringify(inicial)));
  CLIENTES.splice(0, CLIENTES.length, ...JSON.parse(JSON.stringify(clientesIniciales)));
});

const CLIENTE_ANDES = /^Constructora Los Andes S\.A\.C\. \(20456789012\)$/;
const PRODUCTO_CEMENTO = /^CEM-001,/;

/** Elige un cliente del selector; la opción se busca por su nombre completo. */
async function elegirCliente(opcion: RegExp | string) {
  await userEvent.click(screen.getByRole('combobox', { name: 'Cliente' }));
  await userEvent.click(await screen.findByRole('option', { name: opcion, hidden: true }));
}

/** Agrega una línea del formulario con producto, cantidad y precio, en la posición indicada. */
async function agregarLinea(producto: RegExp, cantidad: string, precio: string, n = 1) {
  await userEvent.click(screen.getByRole('button', { name: 'Agregar producto' }));
  await userEvent.click(screen.getByRole('combobox', { name: `Producto de la línea ${n}` }));
  await userEvent.click(await screen.findByRole('option', { name: producto, hidden: true }));
  const campoCantidad = screen.getByLabelText(`Cantidad de la línea ${n}`);
  await userEvent.clear(campoCantidad);
  await userEvent.type(campoCantidad, cantidad);
  // El precio llega precargado con el de referencia: se reemplaza seleccionándolo entero.
  const campoPrecio = screen.getByLabelText(`Precio de la línea ${n}`) as HTMLInputElement;
  await userEvent.type(campoPrecio, precio, {
    initialSelectionStart: 0,
    initialSelectionEnd: campoPrecio.value.length,
  });
}

describe('Precio de referencia en la cotización', () => {
  it('precarga el precio de referencia del producto al elegirlo', async () => {
    renderApp('/cotizaciones/nueva', 'Vendedor');
    await screen.findByRole('heading', { level: 1, name: 'Nueva cotización' });

    await userEvent.click(screen.getByRole('button', { name: 'Agregar producto' }));
    await userEvent.click(screen.getByRole('combobox', { name: 'Producto de la línea 1' }));
    await userEvent.click(
      await screen.findByRole('option', { name: PRODUCTO_CEMENTO, hidden: true }),
    );

    expect(screen.getByLabelText('Precio de la línea 1')).not.toHaveValue('S/ 0.00');
  });
});

describe('Lista de cotizaciones', () => {
  it('filtra por estado y marca las cotizaciones que vencen en tres días o menos', async () => {
    renderApp('/cotizaciones', 'Vendedor');

    expect(await screen.findByText('COT-0231')).toBeInTheDocument();
    expect(screen.getByText(/vence en 3 días/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: /Aceptadas/ }));
    expect(screen.getByText('COT-0230')).toBeInTheDocument();
    expect(screen.queryByText('COT-0231')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: /Vencidas/ }));
    expect(screen.getByText('COT-0229')).toBeInTheDocument();
    expect(screen.queryByText('COT-0230')).not.toBeInTheDocument();
  });

  it('busca por número o nombre de cliente', async () => {
    renderApp('/cotizaciones', 'Vendedor');
    await screen.findByText('COT-0231');

    await userEvent.type(screen.getByLabelText('Buscar por número o cliente'), 'Ferrocentro');

    expect(screen.getByText('COT-0230')).toBeInTheDocument();
    expect(screen.queryByText('COT-0231')).not.toBeInTheDocument();
  });

  it('ofrece quitar los filtros cuando ninguna cotización coincide', async () => {
    renderApp('/cotizaciones', 'Vendedor');
    await screen.findByText('COT-0231');

    await userEvent.type(screen.getByLabelText('Buscar por número o cliente'), 'no existe');
    expect(
      screen.getByRole('heading', { name: 'Ninguna cotización coincide' }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Quitar filtros' }));

    expect(screen.getByText('COT-0231')).toBeInTheDocument();
  });

  it('ofrece registrar la primera cotización cuando el módulo está vacío', async () => {
    COTIZACIONES.splice(0, COTIZACIONES.length);
    renderApp('/cotizaciones', 'Administrador');

    await userEvent.click(
      await screen.findByRole('button', { name: 'Registrar la primera cotización' }),
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Nueva cotización' }),
    ).toBeInTheDocument();
  });

  it.each(['Vendedor', 'Administrador'] as const)(
    'ofrece la acción Nueva cotización al rol %s',
    async (rol) => {
      renderApp('/cotizaciones', rol);

      expect(await screen.findByRole('button', { name: 'Nueva cotización' })).toBeInTheDocument();
    },
  );

  it('abre el formulario de nueva cotización desde la acción de la página', async () => {
    renderApp('/cotizaciones', 'Vendedor');

    await userEvent.click(await screen.findByRole('button', { name: 'Nueva cotización' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Nueva cotización' }),
    ).toBeInTheDocument();
  });

  it('cumple la verificación de accesibilidad', async () => {
    const { container } = renderApp('/cotizaciones', 'Vendedor');
    await screen.findByText('COT-0231');

    expect(
      await axe(container, { rules: { 'color-contrast': { enabled: false } } }),
    ).toHaveNoViolations();
  });
});

describe('Emisión de cotizaciones', () => {
  it('emite una cotización con cliente y una línea, con el total correcto', async () => {
    renderApp('/cotizaciones/nueva', 'Vendedor');
    await screen.findByRole('heading', { level: 1, name: 'Nueva cotización' });

    await elegirCliente(CLIENTE_ANDES);
    await agregarLinea(PRODUCTO_CEMENTO, '2', '10');
    await userEvent.click(screen.getByRole('button', { name: 'Emitir cotización' }));

    const dialogo = await screen.findByRole('dialog');
    expect(within(dialogo).getByText(/Se emitirá con vencimiento el/)).toBeInTheDocument();
    expect(within(dialogo).getByText('La emisión no modifica el stock.')).toBeInTheDocument();
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Emitir cotización' }));

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Cotización COT-0232' }),
    ).toBeInTheDocument();
    const tabla = await screen.findByRole('table', { name: 'Líneas de la cotización' });
    expect(within(tabla).getByText('Total').closest('tr')).toHaveTextContent('20.00');
    expect(COTIZACIONES[0]!.id).toBe('COT-0232');
  }, 15000);

  it('exige un cliente registrado y no ofrece emitir sin cliente', async () => {
    renderApp('/cotizaciones/nueva', 'Vendedor');
    await screen.findByRole('heading', { level: 1, name: 'Nueva cotización' });
    await agregarLinea(PRODUCTO_CEMENTO, '1', '5');

    expect(screen.getByRole('button', { name: 'Emitir cotización' })).toBeDisabled();
    expect(
      screen.getByText('Elegir o registrar un cliente para emitir la cotización.'),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('combobox', { name: 'Cliente' }));
    await screen.findByRole('option', { name: CLIENTE_ANDES, hidden: true });
    expect(
      screen.queryByRole('option', { name: 'Continuar sin cliente', hidden: true }),
    ).not.toBeInTheDocument();
  });

  it('registra un cliente nuevo sin enviar la cotización y lo deja seleccionado', async () => {
    renderApp('/cotizaciones/nueva', 'Vendedor');
    await screen.findByRole('heading', { level: 1, name: 'Nueva cotización' });
    // Con la cotización completa, un envío propagado desde el diálogo abriría la confirmación de emisión.
    await elegirCliente(CLIENTE_ANDES);
    await agregarLinea(PRODUCTO_CEMENTO, '1', '5');

    await userEvent.click(screen.getByRole('button', { name: 'Registrar cliente nuevo' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Registrar cliente' });
    await userEvent.type(within(dialogo).getByRole('textbox', { name: /^Documento/ }), '45871236');
    await userEvent.type(
      within(dialogo).getByRole('textbox', { name: /Nombre o razón social/ }),
      'Cliente de mostrador',
    );
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Registrar cliente' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), {
      timeout: 5000,
    });
    expect(screen.getByRole('combobox', { name: 'Cliente' })).toHaveValue(
      'Cliente de mostrador (45871236)',
    );
  }, 20000);

  it('no permite elegir un cliente inactivo y lo indica', async () => {
    renderApp('/cotizaciones/nueva', 'Vendedor');
    await screen.findByRole('heading', { level: 1, name: 'Nueva cotización' });

    await userEvent.click(screen.getByRole('combobox', { name: 'Cliente' }));
    const inactivo = await screen.findByRole('option', {
      name: /Constructora Misti .*inactivo: no se puede seleccionar/,
      hidden: true,
    });

    expect(inactivo).toHaveAttribute('aria-disabled', 'true');
  });

  it('deshabilita la emisión con un motivo visible cuando no hay líneas', async () => {
    renderApp('/cotizaciones/nueva', 'Vendedor');
    await screen.findByRole('heading', { level: 1, name: 'Nueva cotización' });

    await elegirCliente(CLIENTE_ANDES);

    expect(screen.getByRole('button', { name: 'Emitir cotización' })).toBeDisabled();
    expect(
      screen.getByText('Agregar al menos un producto para emitir la cotización.'),
    ).toBeInTheDocument();
  });

  it('permite al Administrador emitir una cotización', async () => {
    renderApp('/cotizaciones/nueva', 'Administrador');
    await screen.findByRole('heading', { level: 1, name: 'Nueva cotización' });

    await elegirCliente(CLIENTE_ANDES);
    await agregarLinea(PRODUCTO_CEMENTO, '3', '10');
    await userEvent.click(screen.getByRole('button', { name: 'Emitir cotización' }));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Emitir cotización' }),
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Cotización COT-0232' }),
    ).toBeInTheDocument();
  }, 20000);

  it('valida el precio y la validez antes de emitir', async () => {
    renderApp('/cotizaciones/nueva', 'Vendedor');
    await screen.findByRole('heading', { level: 1, name: 'Nueva cotización' });

    await elegirCliente(CLIENTE_ANDES);
    await agregarLinea(PRODUCTO_CEMENTO, '2', '10');

    await userEvent.clear(screen.getByLabelText('Precio de la línea 1'));
    await userEvent.clear(screen.getByLabelText('Validez en días'));
    await userEvent.type(screen.getByLabelText('Validez en días'), '0');
    await userEvent.click(screen.getByRole('button', { name: 'Emitir cotización' }));

    expect(await screen.findByText('El precio debe ser mayor que 0.')).toBeInTheDocument();
    expect(screen.getByText('La validez debe estar entre 1 y 60 días.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('impide que el descuento supere el subtotal', async () => {
    renderApp('/cotizaciones/nueva', 'Vendedor');
    await screen.findByRole('heading', { level: 1, name: 'Nueva cotización' });

    await agregarLinea(PRODUCTO_CEMENTO, '2', '10');
    const descuento = screen.getByLabelText('Descuento en soles');
    await userEvent.clear(descuento);
    await userEvent.type(descuento, '999');
    await userEvent.tab();

    expect(descuento).toHaveValue('S/ 20.00');
  });

  it('rechaza en el esquema un descuento mayor que el subtotal y una cantidad no entera', () => {
    const base = {
      clienteId: 'CLI-001',
      lineas: [{ id: 1, sku: 'CEM-001', cantidad: 2, precio: 10 }],
      descuento: 25,
      validezDias: 7,
      formaPago: 'Contado',
      observaciones: '',
    };

    const conDescuento = esquemaCotizacion.safeParse(base);
    expect(conDescuento.success).toBe(false);
    expect(conDescuento.error?.issues[0]?.path).toEqual(['descuento']);

    const conCantidad = esquemaCotizacion.safeParse({
      ...base,
      descuento: 0,
      lineas: [{ id: 1, sku: 'CEM-001', cantidad: 1.5, precio: 10 }],
    });
    expect(conCantidad.success).toBe(false);
  });

  it('rechaza en el esquema una cotización sin cliente', () => {
    const resultado = esquemaCotizacion.safeParse({
      clienteId: '',
      lineas: [{ id: 1, sku: 'CEM-001', cantidad: 1, precio: 10 }],
      descuento: 0,
      validezDias: 1,
      formaPago: 'Contado',
      observaciones: '',
    });
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues[0]?.path).toEqual(['clienteId']);
  });

  it('cumple la verificación de accesibilidad', async () => {
    const { container } = renderApp('/cotizaciones/nueva', 'Vendedor');
    await screen.findByRole('heading', { level: 1, name: 'Nueva cotización' });

    expect(
      await axe(container, { rules: { 'color-contrast': { enabled: false } } }),
    ).toHaveNoViolations();
  });
});

describe('Modificación de cotizaciones', () => {
  it('modifica una cotización emitida', async () => {
    renderApp('/cotizaciones/COT-0231/editar', 'Vendedor');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Editar cotización' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Cantidad de la línea 1')).toHaveValue('200');

    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByText('Cotización modificada')).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Cotización COT-0231' }),
    ).toBeInTheDocument();
  });

  it('muestra una cotización vencida como solo lectura', async () => {
    renderApp('/cotizaciones/COT-0229/editar', 'Vendedor');

    expect(await screen.findByText('Cotización de solo lectura')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled();
    expect(
      screen.getByText('La cotización no se puede modificar en su estado actual.'),
    ).toBeInTheDocument();
  });

  it('cancela una cotización aceptada con motivo desde el detalle', async () => {
    renderApp('/cotizaciones/COT-0230', 'Vendedor');

    await userEvent.click(
      await screen.findByRole('button', { name: 'Cancelar cotización' }, { timeout: 5000 }),
    );
    await userEvent.type(
      screen.getByLabelText(/Motivo de la cancelación/),
      'El cliente desistió de la compra',
    );
    const dialogo = await screen.findByRole('dialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar cotización' }));

    expect(
      await screen.findByText('Cotización cancelada', undefined, { timeout: 4000 }),
    ).toBeInTheDocument();
  });

  it('modifica una cotización aceptada solo con un motivo y avisa que vuelve a emitida', async () => {
    renderApp('/cotizaciones/COT-0230/editar', 'Vendedor');

    expect(
      await screen.findByText('Al guardar, la cotización vuelve a Emitida'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(
      await screen.findByText('Indicar el motivo del cambio (mínimo 10 caracteres).'),
    ).toBeInTheDocument();

    await userEvent.type(
      screen.getByRole('textbox', { name: /Motivo del cambio/ }),
      'El cliente pidió ajustar cantidades',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByText('Cotización modificada')).toBeInTheDocument();
  });

  it('no está disponible para un rol sin acceso al módulo', async () => {
    renderApp('/cotizaciones/nueva', 'Almacenero');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Disponibilidad' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { level: 1, name: 'Nueva cotización' }),
    ).not.toBeInTheDocument();
  });
});

describe('Aceptación y rechazo desde el detalle', () => {
  it('registra el rechazo tras confirmar y cambia el estado', async () => {
    renderApp('/cotizaciones/COT-0231', 'Vendedor');

    await userEvent.click(await screen.findByRole('button', { name: 'Registrar rechazo' }));
    const dialogo = await screen.findByRole('dialog');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Registrar rechazo' }));

    expect(await screen.findByText('Rechazo registrado')).toBeInTheDocument();
    await waitFor(() => expect(COTIZACIONES[0]!.estado).toBe('Rechazada'));
  });

  it('registra la aceptación y cambia el estado', async () => {
    renderApp('/cotizaciones/COT-0231', 'Vendedor');

    await userEvent.click(await screen.findByRole('button', { name: 'Registrar aceptación' }));
    const dialogoAceptar = await screen.findByRole('dialog', {
      name: /Registrar la aceptación de la cotización/,
    });
    await userEvent.click(
      within(dialogoAceptar).getByRole('button', { name: 'Registrar aceptación' }),
    );

    expect(await screen.findByText('Aceptación registrada')).toBeInTheDocument();
    await waitFor(() => expect(COTIZACIONES[0]!.estado).toBe('AceptadaCliente'));
  });

  it('ofrece convertir en venta una cotización aceptada', async () => {
    renderApp('/cotizaciones/COT-0230', 'Vendedor');

    const enlace = await screen.findByRole('link', { name: 'Convertir en venta' });
    expect(enlace).toHaveAttribute('href', '/ventas/nueva?cotizacion=COT-0230');
    expect(screen.queryByRole('button', { name: 'Validar viabilidad' })).not.toBeInTheDocument();
  });

  it('muestra al Administrador solo las acciones que el contrato le permite', async () => {
    renderApp('/cotizaciones/COT-0231', 'Administrador');

    expect(await screen.findByRole('button', { name: 'Registrar rechazo' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Modificar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Registrar aceptación' })).not.toBeInTheDocument();
  });

  it('permite al Administrador duplicar una cotización vencida', async () => {
    renderApp('/cotizaciones/COT-0229', 'Administrador');

    expect(await screen.findByRole('button', { name: 'Duplicar cotización' })).toBeInTheDocument();
  });

  it('ofrece validar la viabilidad al Administrador y no convertir en venta', async () => {
    renderApp('/cotizaciones/COT-0230', 'Administrador');

    expect(await screen.findByRole('button', { name: 'Validar viabilidad' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Convertir en venta' })).not.toBeInTheDocument();
  });
});
