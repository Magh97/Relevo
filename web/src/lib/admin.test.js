import { describe, expect, it } from 'vitest';
import {
  LEAD_PRIMARY_HELP,
  AUDIT_ENTITY_OPTIONS,
  auditActionLabel,
  auditEntityLabel,
  auditRange,
  buildAuditQuery,
  deactivateUserConfirmText,
  emulateTargetOptions,
  isBoardReadOnly,
  leadCandidateOptions,
  leadSummary,
  leadTeamActions,
  passwordResetConfirmText,
  prettyJson,
  promoteSuccessorConfirmText,
  reactivateUserConfirmText,
  retireSuccessorConfirmText,
  timezoneOptions,
  validatePassword,
} from './admin.js';

describe('acciones de lead por estado principal/sucesor', () => {
  const principal = { userId: 'p1', email: 'p@test', role: 'lead', leadKind: 'principal', isActive: true };
  const successor = { userId: 's1', email: 's@test', role: 'lead', leadKind: 'sucesor', isActive: true };
  const member = { userId: 'm1', email: 'm@test', role: 'member', leadKind: null, isActive: true };

  it('sin principal: sólo asignar principal', () => {
    const actions = leadTeamActions([member]);
    expect(leadSummary([member])).toEqual({ principal: null, successor: null });
    expect(actions).toMatchObject({
      canAssignPrincipal: true,
      canDesignateSuccessor: false,
      canPromoteSuccessor: false,
      canRetireSuccessor: false,
      showRetirePrincipalDisabled: false,
    });
  });

  it('con principal y sin sucesor: designar sucesor y retirar principal deshabilitado con ayuda', () => {
    const actions = leadTeamActions([principal, member]);
    expect(actions).toMatchObject({
      canAssignPrincipal: false,
      canDesignateSuccessor: true,
      canPromoteSuccessor: false,
      canRetireSuccessor: false,
      showRetirePrincipalDisabled: true,
      retirePrincipalHelp: LEAD_PRIMARY_HELP,
      successorExcludedUserId: 'p1',
    });
  });

  it('con principal y sucesor: promover y retirar sucesor', () => {
    const actions = leadTeamActions([principal, successor, member]);
    expect(leadSummary([principal, successor]).successor.userId).toBe('s1');
    expect(actions).toMatchObject({
      canAssignPrincipal: false,
      canDesignateSuccessor: false,
      canPromoteSuccessor: true,
      canRetireSuccessor: true,
      showRetirePrincipalDisabled: false,
      successorExcludedUserId: 'p1',
    });
  });

  it('combobox de candidatos excluye admin, principal indicado e inactivas quedan deshabilitadas', () => {
    const users = [
      { id: 'a1', email: 'admin@test', isAdmin: true, isActive: true },
      { id: 'p1', email: 'p@test', isAdmin: false, isActive: true },
      { id: 'm1', email: 'm@test', isAdmin: false, isActive: true },
      { id: 'i1', email: 'i@test', isAdmin: false, isActive: false },
    ];
    const options = leadCandidateOptions(users, { excludeUserId: 'p1' });
    expect(options.map((o) => o.value)).toEqual(['m1', 'i1']);
    expect(options[1].disabled).toBe(true);
    expect(emulateTargetOptions(users).map((u) => u.id)).toEqual(['p1', 'm1', 'i1']);
  });

  it('zona horaria: opciones con allowCustomValue y lista IANA razonable', () => {
    const options = timezoneOptions();
    expect(options.some((o) => o.value === 'America/Mexico_City')).toBe(true);
    expect(options.every((o) => o.value === o.label)).toBe(true);
  });
});

describe('textos de confirmación y contraseña', () => {
  it('promover y retirar sucesor usan los textos exactos', () => {
    expect(promoteSuccessorConfirmText('s@test', 'p@test')).toBe(
      's@test pasará a ser Lead principal. p@test saldrá del equipo. Esta acción no se puede deshacer.',
    );
    expect(retireSuccessorConfirmText('s@test')).toBe(
      's@test saldrá del equipo y dejará de ser lead en preparación. Su cuenta sigue existiendo. Esta acción no se puede deshacer.',
    );
  });

  it('desactivar, reactivar y resetear contraseña describen la consecuencia', () => {
    expect(deactivateUserConfirmText('a@test')).toContain('no podrá iniciar sesión y se cerrarán todas sus sesiones');
    expect(deactivateUserConfirmText('a@test')).toContain('sucesor pasará a ser Lead principal');
    expect(deactivateUserConfirmText('a@test')).toContain('Su cuenta y su trabajo se conservan');
    expect(deactivateUserConfirmText('a@test')).toContain('Esta acción no se puede deshacer.');
    expect(reactivateUserConfirmText('a@test')).toContain('podrá iniciar sesión nuevamente');
    expect(passwordResetConfirmText('a@test')).toBe(
      'Se fijará una nueva contraseña para a@test y se cerrarán todas las sesiones en curso.',
    );
  });

  it('valida contraseña de al menos 12 caracteres', () => {
    expect(validatePassword('')).toContain('obligatoria');
    expect(validatePassword('corta')).toContain('12');
    expect(validatePassword('doce-caracteres')).toBeNull();
  });
});

describe('auditoría: filtros, paginación y etiquetas', () => {
  it('construye la query con from/to del día en ISO Z y sólo filtros no vacíos', () => {
    const query = buildAuditQuery({
      entity: 'card',
      entityId: '  abc  ',
      teamId: 't1',
      actorId: '',
      from: '2026-12-01',
      to: '2026-12-16',
      page: 2,
      pageSize: 25,
    });
    const params = new URLSearchParams(query.slice(1));
    expect(params.get('entity')).toBe('card');
    expect(params.get('entityId')).toBe('abc');
    expect(params.get('teamId')).toBe('t1');
    expect(params.has('actorId')).toBe(false);
    expect(params.get('from')).toBe('2026-12-01T00:00:00Z');
    expect(params.get('to')).toBe('2026-12-16T23:59:59.999Z');
    expect(params.get('page')).toBe('2');
    expect(params.get('pageSize')).toBe('25');
    expect(buildAuditQuery({ pageSize: 50 })).toBe('?page=1&pageSize=50');
  });

  it('mapea entidades del contrato y acciones', () => {
    const values = AUDIT_ENTITY_OPTIONS.filter((o) => o.value).map((o) => o.value);
    expect(values).toEqual([
      'user', 'team', 'membership', 'invitation', 'sprint', 'card',
      'category', 'team_category_activation', 'category_request', 'emulation_session',
    ]);
    expect(auditEntityLabel('card')).toBe('Tarjeta');
    expect(auditEntityLabel('desconocido')).toBe('desconocido');
    expect(auditActionLabel('create')).toBe('Crear');
    expect(auditActionLabel('update')).toBe('Actualizar');
    expect(auditActionLabel('delete')).toBe('Eliminar');
  });

  it('calcula rango de paginación y formatea before/after', () => {
    expect(auditRange(1, 50, 134, 9)).toEqual({ start: 1, end: 9, pages: 3, hasPrev: false, hasNext: true });
    expect(auditRange(3, 50, 134, 34)).toEqual({ start: 101, end: 134, pages: 3, hasPrev: true, hasNext: false });
    expect(auditRange(1, 50, 0, 0)).toMatchObject({ start: 0, end: 0, hasPrev: false, hasNext: false });
    expect(prettyJson(null)).toBe('—');
    expect(prettyJson(undefined)).toBe('—');
    expect(prettyJson({ leadKind: 'sucesor' })).toBe('{\n  "leadKind": "sucesor"\n}');
    expect(prettyJson({})).toBe('{}');
  });
});

describe('modo solo lectura por emulación', () => {
  it('activa readonly si board.emulation o me.emulation existen', () => {
    expect(isBoardReadOnly({ me: { emulation: { id: 'e1' } }, board: null })).toBe(true);
    expect(isBoardReadOnly({ me: { emulation: null }, board: { emulation: { id: 'e1' } } })).toBe(true);
    expect(isBoardReadOnly({ me: { emulation: null }, board: { emulation: null } })).toBe(false);
    expect(isBoardReadOnly({})).toBe(false);
  });
});
