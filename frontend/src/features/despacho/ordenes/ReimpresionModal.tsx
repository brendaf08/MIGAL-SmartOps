import { Button, Text, TextInput } from '@mantine/core';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useMutation } from '@tanstack/react-query';
import { zod4Resolver } from 'mantine-form-zod-resolver';
import { z } from 'zod';
import { Modal } from '@/components/ui/Modal/Modal';
import { reimprimirOrden } from './api';

const schemaMotivo = z.object({
  motivo: z.string().trim().min(1, 'Indicar el motivo de la reimpresión.'),
});

const FORMULARIO = 'formulario-reimpresion';

interface ReimpresionModalProps {
  /** Orden por reimprimir; `null` mantiene el diálogo cerrado. */
  ordenId: string | null;
  onClose: () => void;
  /** Se invoca después de registrar la reimpresión. */
  onRegistrada: (ordenId: string) => void;
}

/**
 * CU-06, flujo alternativo 1. Advierte que la orden ya se imprimió y exige un motivo antes de imprimirla de nuevo,
 * para evitar despachos físicos duplicados. El formulario se desmonta al cerrar el diálogo y se reinicia.
 */
export function ReimpresionModal({ ordenId, onClose, onRegistrada }: ReimpresionModalProps) {
  return ordenId === null ? null : (
    <Dialogo ordenId={ordenId} onClose={onClose} onRegistrada={onRegistrada} />
  );
}

function Dialogo({ ordenId, onClose, onRegistrada }: ReimpresionModalProps & { ordenId: string }) {
  const form = useForm({ initialValues: { motivo: '' }, validate: zod4Resolver(schemaMotivo) });
  const reimprimir = useMutation({
    mutationFn: (motivo: string) => reimprimirOrden(ordenId, motivo),
    onSuccess: () => onRegistrada(ordenId),
    onError: (e) => {
      notifications.show({
        color: 'danger',
        title: 'No se pudo reimprimir la orden',
        message: e.message,
      });
    },
  });

  return (
    <Modal
      open
      title={`La orden ${ordenId} ya se imprimió`}
      size="sm"
      onClose={onClose}
      persistent={reimprimir.isPending}
      footer={
        <>
          <Button variant="default" onClick={onClose} disabled={reimprimir.isPending}>
            Cancelar
          </Button>
          <Button type="submit" form={FORMULARIO} loading={reimprimir.isPending}>
            Reimprimir orden
          </Button>
        </>
      }
    >
      <form id={FORMULARIO} noValidate onSubmit={form.onSubmit((v) => reimprimir.mutate(v.motivo))}>
        <Text mb="md">
          Reimprimir exige una validación adicional: indicar el motivo. Antes de entregar la nueva
          copia, comprobar que la mercadería no se haya despachado con la anterior.
        </Text>
        <TextInput
          label="Motivo de la reimpresión"
          required
          autoComplete="off"
          {...form.getInputProps('motivo')}
        />
      </form>
    </Modal>
  );
}
