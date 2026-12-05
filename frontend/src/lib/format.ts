/** Formatos de presentación con la configuración regional es-PE (ver reglas de formatos del frontend). */
const LOCALE = 'es-PE';

export const formatNumber = (n: number, digits = 0) =>
  new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(n);

/**
 * Día `aaaa-mm-dd` de una marca de tiempo en la zona horaria del negocio, la misma con la que el servidor fija las
 * fechas. Tomar los primeros diez caracteres de una marca en UTC adelanta un día lo registrado desde las 19:00.
 */
export const diaDelNegocio = (marca: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date(marca));

/** Hora `hh:mm` (24 horas) de una marca de tiempo en la zona horaria del negocio. */
export const horaDelNegocio = (marca: string) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Lima',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(marca));

/** Importe en soles: `S/ 1,250.00`. */
export const formatCurrency = (n: number) => `S/\u00A0${formatNumber(n, 2)}`;

/** Fecha `dd/mm/aaaa`. Una fecha `aaaa-mm-dd` se interpreta en hora local para no retroceder un día. */
export const formatDate = (d: Date | string | number) =>
  new Intl.DateTimeFormat(LOCALE, { day: '2-digit', month: '2-digit', year: 'numeric' }).format(
    new Date(typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T00:00:00` : d),
  );
