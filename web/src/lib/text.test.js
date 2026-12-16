import { describe, expect, it } from 'vitest';
import { filterOptions, moveActiveIndex, normalizeText } from './text.js';

describe('normalizeText', () => {
  it('quita diacríticos, minúsculas y espacios extremos', () => {
    expect(normalizeText('  Diseño  ')).toBe('diseno');
    expect(normalizeText('SOPORTE · Lead')).toBe('soporte · lead');
    expect(normalizeText(null)).toBe('');
  });
});

describe('filterOptions', () => {
  const options = [
    { value: 'a', label: 'Ventas · Lead' },
    { value: 'b', label: 'Soporte · Member' },
    { value: 'c', label: 'Diseño · Member' },
    { value: 'd', label: 'Operaciones · Lead', subtitle: 'Logística' },
  ];

  it('filtra por contains sin distinguir mayúsculas ni acentos', () => {
    expect(filterOptions(options, 'diseno').map((o) => o.value)).toEqual(['c']);
    expect(filterOptions(options, 'DISEÑO').map((o) => o.value)).toEqual(['c']);
    expect(filterOptions(options, 'soporte').map((o) => o.value)).toEqual(['b']);
    expect(filterOptions(options, ' lead ').map((o) => o.value)).toEqual(['a', 'd']);
  });

  it('devuelve todas las opciones con consulta vacía y ninguna si no hay coincidencias', () => {
    expect(filterOptions(options, '')).toHaveLength(4);
    expect(filterOptions(options, '   ')).toHaveLength(4);
    expect(filterOptions(options, 'inexistente')).toEqual([]);
  });

  it('busca también en el subtítulo', () => {
    expect(filterOptions(options, 'logistica').map((o) => o.value)).toEqual(['d']);
  });
});

describe('moveActiveIndex', () => {
  it('mueve con wrap en listas y soporta Home/End', () => {
    expect(moveActiveIndex(-1, 'ArrowDown', 3)).toBe(0);
    expect(moveActiveIndex(2, 'ArrowDown', 3)).toBe(0);
    expect(moveActiveIndex(-1, 'ArrowUp', 3)).toBe(2);
    expect(moveActiveIndex(0, 'ArrowUp', 3)).toBe(2);
    expect(moveActiveIndex(1, 'ArrowDown', 3)).toBe(2);
    expect(moveActiveIndex(1, 'Home', 3)).toBe(0);
    expect(moveActiveIndex(0, 'End', 3)).toBe(2);
    expect(moveActiveIndex(0, 'ArrowDown', 0)).toBe(-1);
  });
});
