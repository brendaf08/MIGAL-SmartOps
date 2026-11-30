import { Button } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { useLocation, useNavigate } from 'react-router';
import type { ControlImpresion } from '@/components/domain/DocumentoImprimible/DocumentoImprimible';
import { Alert } from '@/components/ui/Alert/Alert';
import { Icon } from '@/components/ui/Icon/Icon';
import { usePermisos } from '@/features/seguridad/permisos';
import type { OrdenDespacho } from '../types';
import { registrarImpresion } from './api';
import { ReimpresionModal } from './ReimpresionModal';

/**
 * CU-06. Controla la impresión de una orden: la primera es libre y queda registrada; las siguientes exigen una
 * reimpresión con motivo. Cada registro autoriza una sola impresión: al cerrarse el diálogo del navegador, la hoja
 * vuelve a quedar bloqueada.
 */
export function useImpresionControlada(orden: OrdenDespacho | undefined) {
  const puede = usePermisos();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  // La reimpresión registrada desde el listado llega autorizada en el estado de la navegación.
  const llegaAutorizada = Boolean(
    (location.state as { reimpresionRegistrada?: boolean } | null)?.reimpresionRegistrada,
  );
  const [autorizada, setAutorizada] = useState(llegaAutorizada);
  const [pidiendoMotivo, setPidiendoMotivo] = useState(false);

  useEffect(() => {
    const terminar = () => {
      setAutorizada(false);
      if (llegaAutorizada) void navigate(location.pathname, { replace: true, state: null });
    };
    window.addEventListener('afterprint', terminar);
    return () => window.removeEventListener('afterprint', terminar);
  }, [llegaAutorizada, location.pathname, navigate]);

  const refrescar = () => {
    for (const clave of ['orden-imprimible', 'orden', 'ordenes', 'ventas-para-orden'])
      void queryClient.invalidateQueries({ queryKey: [clave] });
  };

  /** La hoja debe estar desbloqueada en el documento antes de abrir el diálogo de impresión. */
  const imprimir = () => {
    flushSync(() => setAutorizada(true));
    window.print();
  };

  const registrar = useMutation({
    mutationFn: () => registrarImpresion(orden!.id),
    onSuccess: () => {
      imprimir();
      refrescar();
    },
    onError: (e) => {
      // Otra sesión pudo imprimirla primero: la consulta actualizada ofrece la reimpresión.
      refrescar();
      notifications.show({
        color: 'danger',
        title: 'No se pudo imprimir la orden',
        message: e.message,
      });
    },
  });

  const opera =
    puede('operarDespacho') || (orden?.tipoEntrega === 'retiro_tienda' && puede('despacharRetiro'));
  const impresa = Boolean(orden?.impresa);

  const boton = (texto: string, alPulsar: () => void) => (
    <Button leftSection={<Icon name="print" />} loading={registrar.isPending} onClick={alPulsar}>
      {texto}
    </Button>
  );

  const accion = autorizada
    ? boton('Imprimir', imprimir)
    : !impresa && opera
      ? boton('Imprimir', () => registrar.mutate())
      : impresa && puede('operarDespacho')
        ? boton('Reimprimir', () => setPidiendoMotivo(true))
        : null;

  const aviso = autorizada ? undefined : impresa ? (
    <Alert tone="warning" title="La orden ya se imprimió">
      {puede('operarDespacho')
        ? 'Para imprimirla de nuevo, registrar el motivo de la reimpresión.'
        : 'La reimpresión la registra el Almacenero.'}
    </Alert>
  ) : opera ? undefined : (
    <Alert tone="info" title="Documento de consulta">
      La impresión la realiza el Almacenero.
    </Alert>
  );

  const control: ControlImpresion = { accion, aviso, bloqueada: !autorizada };

  const dialogo = (
    <ReimpresionModal
      ordenId={pidiendoMotivo && orden ? orden.id : null}
      onClose={() => setPidiendoMotivo(false)}
      onRegistrada={() => {
        setPidiendoMotivo(false);
        imprimir();
      }}
    />
  );

  return { control, dialogo };
}
