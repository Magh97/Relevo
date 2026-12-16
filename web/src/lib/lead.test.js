import { describe, expect, it } from 'vitest';
import {
  canUseLeadSection,
  closeSprintConfirmText,
  closeSprintSuccessText,
  groupCategories,
  groupSprints,
  invitationStatusMeta,
  isValidDateOnly,
  memberRemovalConfirmText,
  memberRoleMeta,
  requestStatusMeta,
  sprintActions,
  sprintDateRange,
  sprintStatusMeta,
  validateCategoryNameInput,
  validateSprintDates,
} from './lead.js';
import { ApiError, describeError } from './api.js';

describe('etiquetas de estado', () => {
  it('invitaciones: pending/accepted/revoked/expired con etiqueta e icono', () => {
    expect(invitationStatusMeta('pending')).toMatchObject({ label: 'Pendiente', icon: 'clock' });
    expect(invitationStatusMeta('accepted')).toMatchObject({ label: 'Aceptada', icon: 'check' });
    expect(invitationStatusMeta('revoked')).toMatchObject({ label: 'Revocada', icon: 'x' });
    expect(invitationStatusMeta('expired')).toMatchObject({ label: 'Vencida', icon: 'clock' });
    expect(invitationStatusMeta('otro').label).toBe('otro');
  });

  it('solicitudes: pending/approved/rejected con etiqueta e icono', () => {
    expect(requestStatusMeta('pending')).toMatchObject({ label: 'Pendiente', icon: 'clock' });
    expect(requestStatusMeta('approved')).toMatchObject({ label: 'Aprobada', icon: 'check' });
    expect(requestStatusMeta('rejected')).toMatchObject({ label: 'Rechazada', icon: 'x' });
  });

  it('sprints y roles de miembro', () => {
    expect(sprintStatusMeta({ state: 'active' }).label).toBe('Activo');
    expect(sprintStatusMeta({ state: 'scheduled' }).label).toBe('Programado');
    expect(sprintStatusMeta({ state: 'closed' }).label).toBe('Cerrado');
    expect(memberRoleMeta({ role: 'lead', leadKind: 'principal' }).label).toBe('Lead principal');
    expect(memberRoleMeta({ role: 'lead', leadKind: 'sucesor' }).label).toBe('Lead en preparación');
    expect(memberRoleMeta({ role: 'member', leadKind: null }).label).toBe('Member');
  });
});

describe('fechas y validación de sprint', () => {
  it('valida fechas YYYY-MM-DD reales sin corrimiento de zona', () => {
    expect(isValidDateOnly('2027-01-15')).toBe(true);
    expect(isValidDateOnly('2028-02-29')).toBe(true);
    expect(isValidDateOnly('2027-02-29')).toBe(false);
    expect(isValidDateOnly('2027-13-01')).toBe(false);
    expect(isValidDateOnly('15/01/2027')).toBe(false);
  });

  it('exige ambas fechas y endOn >= startOn', () => {
    expect(validateSprintDates('', '')).toMatchObject({ startOn: expect.any(String), endOn: expect.any(String) });
    expect(validateSprintDates('2027-01-10', '2027-01-09')).toEqual({
      endOn: 'La fecha de fin debe ser mayor o igual que la fecha de inicio.',
    });
    expect(validateSprintDates('2027-01-10', '2027-01-10')).toEqual({});
    expect(validateSprintDates('2027-01-10', '2027-01-20')).toEqual({});
    expect(validateSprintDates('2027-01-10', '2027-02-30')).toHaveProperty('endOn');
  });

  it('formatea rango y fechas sin new Date de zona', () => {
    expect(sprintDateRange({ startOn: '2027-01-10', endOn: '2027-01-20' })).toBe('10/01/2027 → 20/01/2027');
    expect(sprintDateRange({ startOn: '2027-01-10', endOn: null })).toBe('10/01/2027 → sin fecha de fin');
  });
});

describe('agrupación y acciones de sprints', () => {
  const sprints = [
    { id: 's3', number: 3, state: 'closed', origin: 'lead' },
    { id: 's1', number: 1, state: 'active', origin: 'lead' },
    { id: 's2', number: 2, state: 'scheduled', origin: 'lead' },
    { id: 's0', number: 0, state: 'closed', origin: 'lead' },
  ];

  it('separa activo, programado e histórico cerrado descendente', () => {
    const grouped = groupSprints(sprints);
    expect(grouped.active.id).toBe('s1');
    expect(grouped.nextSprint.id).toBe('s2');
    expect(grouped.closed.map((s) => s.id)).toEqual(['s3', 's0']);
  });

  it('acciones por estado: activo cierra; temporal fija fecha; cerrado solo lectura', () => {
    expect(sprintActions({ state: 'active', origin: 'lead' })).toMatchObject({ canClose: true, canEditDates: true, isTemporal: false, isClosed: false });
    expect(sprintActions({ state: 'active', origin: 'system', endOn: null })).toMatchObject({ canClose: true, canEditDates: true, isTemporal: true, isClosed: false });
    expect(sprintActions({ state: 'scheduled', origin: 'lead' })).toMatchObject({ canClose: false, canEditDates: true, isTemporal: false, isClosed: false });
    expect(sprintActions({ state: 'closed', origin: 'lead' })).toMatchObject({ canClose: false, canEditDates: false, isTemporal: false, isClosed: true });
  });

  it('textos de confirmación de cierre con y sin programado', () => {
    const active = { number: 4 };
    const next = { number: 5 };
    expect(closeSprintConfirmText(active, next)).toBe(
      'Se cerrará el Sprint 4. Lo completado quedará en el sprint cerrado y lo no completado pasará al Sprint 5 (programado), que se activará ahora. Esta acción no se puede deshacer.',
    );
    expect(closeSprintConfirmText(active, null)).toBe(
      'Se cerrará el Sprint 4. Lo completado quedará en el sprint cerrado y lo no completado pasará a un sprint temporal sin fecha de fin. Esta acción no se puede deshacer.',
    );
    expect(closeSprintSuccessText({ movedCards: 0 })).toContain('No había tarjetas');
    expect(closeSprintSuccessText({ movedCards: 1 })).toContain('1 tarjeta');
    expect(closeSprintSuccessText({ movedCards: 3 })).toContain('3 tarjetas');
  });
});

describe('roles y categorías', () => {
  it('disponibilidad de secciones por rol', () => {
    expect(canUseLeadSection('lead', 'sprints')).toBe(true);
    expect(canUseLeadSection('lead', 'members')).toBe(true);
    expect(canUseLeadSection('lead', 'categories')).toBe(true);
    expect(canUseLeadSection('member', 'sprints')).toBe(false);
    expect(canUseLeadSection('member', 'members')).toBe(false);
    expect(canUseLeadSection('member', 'categories')).toBe(false);
    expect(canUseLeadSection('member', 'requests')).toBe(true);
    expect(canUseLeadSection('lead', 'board')).toBe(true);
  });

  it('agrupa categorías propias y globales conservando activada/disponible', () => {
    const categories = [
      { id: 'c1', scope: 'team', teamId: 't', name: 'Ventas', isActive: true, activated: false, available: true },
      { id: 'c2', scope: 'global', teamId: null, name: 'Global A', isActive: true, activated: true, available: true },
      { id: 'c3', scope: 'global', teamId: null, name: 'Global B', isActive: false, activated: true, available: false },
      { id: 'c4', scope: 'team', teamId: 't', name: 'Soporte', isActive: false, activated: false, available: false },
    ];
    const grouped = groupCategories(categories);
    expect(grouped.own.map((c) => c.id)).toEqual(['c1', 'c4']);
    expect(grouped.globals.map((c) => c.id)).toEqual(['c2', 'c3']);
    expect(grouped.globals[0]).toMatchObject({ activated: true, available: true });
    expect(grouped.globals[1]).toMatchObject({ isActive: false, activated: true, available: false });
  });

  it('valida nombre de categoría 1..80 y texto de baja de miembro', () => {
    expect(validateCategoryNameInput('  Ventas  ')).toEqual({ value: 'Ventas', error: null });
    expect(validateCategoryNameInput('').error).toContain('obligatorio');
    expect(validateCategoryNameInput('x'.repeat(81)).error).toContain('80');
    expect(memberRemovalConfirmText({ email: 'a@test' })).toBe(
      'a@test saldrá del equipo y dejará de ver el tablero. Su cuenta sigue existiendo. Esta acción no se puede deshacer.',
    );
  });
});

describe('errores de lead', () => {
  it('mapea códigos de sprint, invitación y solicitud', () => {
    expect(describeError(new ApiError({ status: 422, code: 'SPRINT_END_IN_PAST' })).title).toContain('futura');
    expect(describeError(new ApiError({ status: 409, code: 'SPRINT_ALREADY_SCHEDULED' })).title).toContain('programado');
    expect(describeError(new ApiError({ status: 409, code: 'SPRINT_NOT_ACTIVE' })).title).toContain('no es el activo');
    expect(describeError(new ApiError({ status: 409, code: 'INVITATION_PENDING' })).title).toContain('invitación pendiente');
    expect(describeError(new ApiError({ status: 409, code: 'REQUEST_NOT_PENDING' })).title).toContain('resuelta');
  });
});
