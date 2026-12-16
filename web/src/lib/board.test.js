import { describe, expect, it } from 'vitest';
import {
  activeMembers,
  allowedCardActions,
  availableCategories,
  cardsByColumn,
  columnLabel,
  formatDateOnly,
  formatDateTime,
  formatSprintEnd,
  formatUpdatedAgo,
  memberOptions,
  moveTargets,
} from './board.js';
import { ApiError, describeError } from './api.js';

describe('moveTargets', () => {
  it('aplica la tabla de transiciones por columna', () => {
    expect(moveTargets({ column: 'todo' })).toEqual(['in_progress', 'blocked', 'completed']);
    expect(moveTargets({ column: 'in_progress' })).toEqual(['todo', 'blocked', 'completed']);
    expect(moveTargets({ column: 'completed' })).toEqual(['todo', 'in_progress']);
    expect(moveTargets({ column: 'completed' })).not.toContain('blocked');
  });

  it('blocked sólo puede ir a su previousColumn', () => {
    expect(moveTargets({ column: 'blocked', previousColumn: 'todo' })).toEqual(['todo']);
    expect(moveTargets({ column: 'blocked', previousColumn: 'in_progress' })).toEqual(['in_progress']);
    expect(moveTargets({ column: 'blocked', previousColumn: null })).toEqual([]);
    expect(moveTargets({ column: 'blocked', previousColumn: 'todo' })).not.toContain('completed');
  });

  it('sin tarjeta o columna desconocida no ofrece destinos', () => {
    expect(moveTargets(null)).toEqual([]);
    expect(moveTargets({ column: 'nope' })).toEqual([]);
  });
});

describe('allowedCardActions', () => {
  it('permite bloquear desde todo e in_progress', () => {
    for (const column of ['todo', 'in_progress']) {
      const actions = allowedCardActions({ column });
      expect(actions.canBlock).toBe(true);
      expect(actions.canUnblock).toBe(false);
      expect(actions.canMove).toBe(true);
      expect(actions.moveTargets).toContain('blocked');
    }
  });

  it('no ofrece bloquear en completed ni permite mover a blocked', () => {
    const actions = allowedCardActions({ column: 'completed' });
    expect(actions.canBlock).toBe(false);
    expect(actions.canUnblock).toBe(false);
    expect(actions.moveTargets).toEqual(['todo', 'in_progress']);
    expect(actions.moveTargets).not.toContain('blocked');
  });

  it('en blocked sólo ofrece desbloquear a previousColumn y no bloquear', () => {
    const todo = allowedCardActions({ column: 'blocked', previousColumn: 'todo' });
    expect(todo.canBlock).toBe(false);
    expect(todo.canUnblock).toBe(true);
    expect(todo.moveTargets).toEqual(['todo']);
    expect(todo.moveTargets).not.toContain('blocked');

    const progress = allowedCardActions({ column: 'blocked', previousColumn: 'in_progress' });
    expect(progress.canBlock).toBe(false);
    expect(progress.canUnblock).toBe(true);
    expect(progress.moveTargets).toEqual(['in_progress']);

    const orphan = allowedCardActions({ column: 'blocked', previousColumn: null });
    expect(orphan.canBlock).toBe(false);
    expect(orphan.canUnblock).toBe(false);
    expect(orphan.canMove).toBe(false);
  });
});

describe('fechas de sprint sin corrimiento de zona', () => {
  it('formatea endOn YYYY-MM-DD como DD/MM/YYYY sin usar la zona del navegador', () => {
    expect(formatDateOnly('2027-01-15')).toBe('15/01/2027');
    expect(formatDateOnly('2026-12-31')).toBe('31/12/2026');
    expect(formatDateOnly('2027-03-01')).toBe('01/03/2027');
  });

  it('endOn null o vacío se muestra como «sin fecha de fin»', () => {
    expect(formatSprintEnd(null)).toBe('sin fecha de fin');
    expect(formatSprintEnd(undefined)).toBe('sin fecha de fin');
    expect(formatSprintEnd('')).toBe('sin fecha de fin');
    expect(formatSprintEnd('2027-01-15')).toBe('15/01/2027');
  });

  it('formatea timestamps con offset y tolera valores inválidos', () => {
    expect(formatDateTime(null)).toBe('—');
    expect(formatDateTime('no-es-fecha')).toBe('no-es-fecha');
    expect(typeof formatDateTime('2026-12-16T10:00:00Z')).toBe('string');
    expect(formatDateTime('2026-12-16T10:00:00Z')).not.toBe('—');
  });
});

describe('estado de refresco', () => {
  it('produce el texto «Actualizado hace N s»', () => {
    expect(formatUpdatedAgo(0)).toBe('Actualizado hace 0 s');
    expect(formatUpdatedAgo(12)).toBe('Actualizado hace 12 s');
    expect(formatUpdatedAgo(90.9)).toBe('Actualizado hace 90 s');
    expect(formatUpdatedAgo(-5)).toBe('Actualizado hace 0 s');
    expect(formatUpdatedAgo(Number.NaN)).toBe('Actualizado hace 0 s');
  });
});

describe('catálogos del tablero', () => {
  it('filtra miembros activos y arma opciones con Sin responsable', () => {
    const members = [
      { userId: 'u1', email: 'a@test', isActive: true },
      { userId: 'u2', email: 'b@test', isActive: false },
      { userId: 'u3', email: 'c@test', isActive: true },
    ];
    expect(activeMembers(members).map((m) => m.userId)).toEqual(['u1', 'u3']);
    expect(memberOptions(members)).toEqual([
      { value: '', label: 'Sin responsable' },
      { value: 'u1', label: 'a@test' },
      { value: 'u3', label: 'c@test' },
    ]);
  });

  it('filtra categorías disponibles y las ordena por columna/posición', () => {
    const categories = [
      { id: 'c1', name: 'Ventas', available: true },
      { id: 'c2', name: 'Inactiva', available: false },
    ];
    expect(availableCategories(categories).map((c) => c.id)).toEqual(['c1']);
    const cards = [
      { id: 'b', column: 'todo', position: 2000 },
      { id: 'a', column: 'todo', position: 1000 },
      { id: 'c', column: 'completed', position: 1000 },
    ];
    expect(cardsByColumn(cards, 'todo').map((c) => c.id)).toEqual(['a', 'b']);
    expect(cardsByColumn(cards, 'blocked')).toEqual([]);
  });

  it('traduce etiquetas de columna', () => {
    expect(columnLabel('todo')).toBe('To-do');
    expect(columnLabel('in_progress')).toBe('In Progress');
    expect(columnLabel('blocked')).toBe('Blocked');
    expect(columnLabel('completed')).toBe('Completed');
  });
});

describe('errores de tablero', () => {
  it('mapea SPRINT_CLOSED y NO_ACTIVE_SPRINT a mensajes formales', () => {
    const closed = describeError(new ApiError({ status: 409, code: 'SPRINT_CLOSED', contentType: 'application/problem+json' }));
    expect(closed.title).toBe('El sprint está cerrado.');
    expect(closed.detail).toContain('409');
    expect(closed.detail).toContain('SPRINT_CLOSED');

    const noSprint = describeError(new ApiError({ status: 409, code: 'NO_ACTIVE_SPRINT' }));
    expect(noSprint.title).toBe('No hay un sprint activo.');
    expect(noSprint.text).toContain('sprint');
  });

  it('mapea bloqueo y categoría', () => {
    expect(describeError(new ApiError({ status: 422, code: 'BLOCKED_REASON_REQUIRED' })).title).toContain('motivo');
    expect(describeError(new ApiError({ status: 409, code: 'CATEGORY_NAME_DUPLICATE' })).title).toContain('Ya existe una categoría');
    expect(describeError(new ApiError({ status: 422, code: 'CATEGORY_NOT_AVAILABLE' })).title).toContain('no está disponible');
  });
});
