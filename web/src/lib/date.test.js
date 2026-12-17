import { describe, expect, it } from 'vitest';
import { formatNativeDateTime, nativeTimeZone } from './date.js';

describe('formatNativeDateTime', () => {
  it('formatea ISO en hora nativa sin etiqueta UTC', () => {
    const value = '2026-12-16T10:00:00Z';
    const formatted = formatNativeDateTime(value, { locale: 'es-MX' });
    expect(typeof formatted).toBe('string');
    expect(formatted.length).toBeGreaterThan(0);
    expect(formatted).not.toContain('UTC');
    expect(formatted).toBe(new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)));
  });

  it('usa el locale del navegador por defecto', () => {
    const value = '2026-12-16T10:00:00Z';
    expect(formatNativeDateTime(value)).toBe(
      new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)),
    );
  });

  it('devuelve vacío para null/undefined y el valor original si no es fecha', () => {
    expect(formatNativeDateTime(null)).toBe('');
    expect(formatNativeDateTime(undefined)).toBe('');
    expect(formatNativeDateTime('')).toBe('');
    expect(formatNativeDateTime('no-es-fecha')).toBe('no-es-fecha');
  });

  it('expone una zona nativa no vacía', () => {
    expect(typeof nativeTimeZone()).toBe('string');
    expect(nativeTimeZone().length).toBeGreaterThan(0);
  });
});
