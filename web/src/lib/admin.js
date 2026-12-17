/** Lógica pura de la consola admin (P-16). */

export const LEAD_PRIMARY_HELP =
  'Un equipo necesita un lead principal. Designe un sucesor para poder cambiar de lead.';

export const MIN_PASSWORD_LENGTH = 12;

export const TIMEZONES = [
  'America/Argentina/Buenos_Aires',
  'America/Montevideo',
  'America/Santiago',
  'America/Bogota',
  'America/Lima',
  'America/Mexico_City',
  'America/Caracas',
  'America/Guayaquil',
  'America/La_Paz',
  'America/Asuncion',
  'America/Panama',
  'America/Santo_Domingo',
  'America/Sao_Paulo',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/Madrid',
  'Europe/Lisbon',
  'Europe/London',
  'Europe/Paris',
  'UTC',
];

export function timezoneOptions() {
  return TIMEZONES.map((value) => ({ value, label: value, searchText: value }));
}

export function leadSummary(members) {
  const list = Array.isArray(members) ? members : [];
  const principal = list.find((member) => member.role === 'lead' && member.leadKind === 'principal') ?? null;
  const successor = list.find((member) => member.role === 'lead' && member.leadKind === 'sucesor') ?? null;
  return { principal, successor };
}

/** Acciones disponibles por estado principal/sucesor del equipo. */
export function leadTeamActions(members) {
  const { principal, successor } = leadSummary(members);
  const hasPrincipal = Boolean(principal);
  const hasSuccessor = Boolean(successor);
  return {
    principal,
    successor,
    canAssignPrincipal: !hasPrincipal,
    canDesignateSuccessor: hasPrincipal && !hasSuccessor,
    canPromoteSuccessor: hasPrincipal && hasSuccessor,
    canRetireSuccessor: hasPrincipal && hasSuccessor,
    showRetirePrincipalDisabled: hasPrincipal && !hasSuccessor,
    retirePrincipalHelp: LEAD_PRIMARY_HELP,
    successorExcludedUserId: principal?.userId ?? null,
  };
}

/** Opciones de cuentas no-admin; inactivas quedan deshabilitadas. */
export function leadCandidateOptions(users, { excludeUserId = null } = {}) {
  const list = Array.isArray(users) ? users : [];
  return list
    .filter((user) => !user.isAdmin && user.id !== excludeUserId)
    .map((user) => ({
      value: user.id,
      label: user.isActive ? user.email : `${user.email} (cuenta inactiva)`,
      disabled: !user.isActive,
      searchText: user.email,
    }));
}

export function emulateTargetOptions(users) {
  const list = Array.isArray(users) ? users : [];
  return list.filter((user) => !user.isAdmin);
}

export function promoteSuccessorConfirmText(successorEmail, principalEmail) {
  return `${successorEmail} pasará a ser Lead principal. ${principalEmail} saldrá del equipo. Esta acción no se puede deshacer.`;
}

export function retireSuccessorConfirmText(successorEmail) {
  return `${successorEmail} saldrá del equipo y dejará de ser lead en preparación. Su cuenta sigue existiendo. Esta acción no se puede deshacer.`;
}

export function deactivateUserConfirmText(email) {
  return `${email} no podrá iniciar sesión y se cerrarán todas sus sesiones. Si es Lead principal con sucesor designado, el sucesor pasará a ser Lead principal; si no tiene sucesor, la cuenta no se podrá desactivar. Su cuenta y su trabajo se conservan. Esta acción no se puede deshacer.`;
}

export function reactivateUserConfirmText(email) {
  return `${email} podrá iniciar sesión nuevamente. Su cuenta y su trabajo se conservan.`;
}

export function passwordResetConfirmText(email) {
  return `Se fijará una nueva contraseña para ${email} y se cerrarán todas las sesiones en curso.`;
}

export function validatePassword(password, { label = 'La contraseña' } = {}) {
  if (!password) return `${label} es obligatoria.`;
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `${label} debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  }
  return null;
}

export const AUDIT_ENTITY_OPTIONS = [
  { value: '', label: 'Todas las entidades' },
  { value: 'user', label: 'Cuenta' },
  { value: 'team', label: 'Equipo' },
  { value: 'membership', label: 'Membresía' },
  { value: 'invitation', label: 'Invitación' },
  { value: 'sprint', label: 'Sprint' },
  { value: 'card', label: 'Tarjeta' },
  { value: 'category', label: 'Categoría' },
  { value: 'team_category_activation', label: 'Activación de categoría' },
  { value: 'category_request', label: 'Solicitud de categoría' },
  { value: 'emulation_session', label: 'Emulación' },
];

const ENTITY_LABELS = Object.fromEntries(
  AUDIT_ENTITY_OPTIONS.filter((option) => option.value).map((option) => [option.value, option.label]),
);

export const AUDIT_ACTION_LABELS = {
  create: 'Crear',
  update: 'Actualizar',
  delete: 'Eliminar',
};

export function auditEntityLabel(entity) {
  return ENTITY_LABELS[entity] ?? entity ?? '—';
}

export function auditActionLabel(action) {
  return AUDIT_ACTION_LABELS[action] ?? action ?? '—';
}

/** Construye la query de GET /api/audit; fechas YYYY-MM-DD → instantes ISO Z del día. */
export function buildAuditQuery(filters = {}) {
  const {
    entity,
    entityId,
    teamId,
    actorId,
    from,
    to,
    page = 1,
    pageSize = 50,
  } = filters;
  const params = new URLSearchParams();
  if (entity) params.set('entity', entity);
  if (entityId && entityId.trim()) params.set('entityId', entityId.trim());
  if (teamId) params.set('teamId', teamId);
  if (actorId) params.set('actorId', actorId);
  if (from) params.set('from', `${from}T00:00:00Z`);
  if (to) params.set('to', `${to}T23:59:59.999Z`);
  params.set('page', String(page));
  params.set('pageSize', String(pageSize));
  return `?${params.toString()}`;
}

export function auditRange(page, pageSize, total, count) {
  const safeTotal = Number(total) || 0;
  if (safeTotal <= 0 || !count) {
    return { start: 0, end: 0, pages: 0, hasPrev: false, hasNext: false };
  }
  const pages = Math.max(1, Math.ceil(safeTotal / pageSize));
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(safeTotal, start + count - 1);
  return {
    start,
    end,
    pages,
    hasPrev: page > 1,
    hasNext: page < pages,
  };
}

/** JSON formateado para before/after; null/undefined → «—». */
export function prettyJson(value) {
  if (value === null || value === undefined) return '—';
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

/** El tablero se renderiza en solo lectura cuando existe una emulación abierta. */
export function isBoardReadOnly({ me, board } = {}) {
  return Boolean(me?.emulation || board?.emulation);
}
