/**
 * Formatea un instante ISO en la hora nativa del navegador/usuario (sin sufijo «UTC»).
 * El locale por defecto es el del navegador cuando locale es undefined.
 */
export function formatNativeDateTime(value, { locale = undefined, dateStyle = 'medium', timeStyle = 'short' } = {}) {
  if (value === null || value === undefined || value === '') return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat(locale, { dateStyle, timeStyle }).format(date);
}

export function nativeTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}
