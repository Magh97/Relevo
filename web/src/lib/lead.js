import { formatDateOnly, formatSprintEnd } from './board.js';

export const INVITATION_STATUS = {
  pending: { label: 'Pendiente', tag: 'tag--warn', icon: 'clock' },
  accepted: { label: 'Aceptada', tag: 'tag--ok', icon: 'check' },
  revoked: { label: 'Revocada', tag: 'tag--muted', icon: 'x' },
  expired: { label: 'Vencida', tag: 'tag--err', icon: 'clock' },
};

export const REQUEST_STATUS = {
  pending: { label: 'Pendiente', tag: 'tag--warn', icon: 'clock' },
  approved: { label: 'Aprobada', tag: 'tag--ok', icon: 'check' },
  rejected: { label: 'Rechazada', tag: 'tag--err', icon: 'x' },
};

export function invitationStatusMeta(status) {
  return INVITATION_STATUS[status] ?? { label: status ?? 'Desconocido', tag: 'tag--muted', icon: 'clock' };
}

export function requestStatusMeta(status) {
  return REQUEST_STATUS[status] ?? { label: status ?? 'Desconocido', tag: 'tag--muted', icon: 'clock' };
}

export function sprintStatusMeta(sprint) {
  if (!sprint) return { label: 'Sin sprint', tag: 'tag--muted' };
  if (sprint.state === 'active') return { label: 'Activo', tag: 'tag--ok' };
  if (sprint.state === 'scheduled') return { label: 'Programado', tag: 'tag--info' };
  if (sprint.state === 'closed') return { label: 'Cerrado', tag: 'tag--muted' };
  return { label: sprint.state, tag: 'tag--muted' };
}

export function isValidDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** Validación local de fechas para crear/editar un sprint con fechas. */
export function validateSprintDates(startOn, endOn) {
  const errors = {};
  if (!startOn) errors.startOn = 'La fecha de inicio es obligatoria.';
  else if (!isValidDateOnly(startOn)) errors.startOn = 'Indique una fecha válida (AAAA-MM-DD).';
  if (!endOn) errors.endOn = 'La fecha de fin es obligatoria.';
  else if (!isValidDateOnly(endOn)) errors.endOn = 'Indique una fecha válida (AAAA-MM-DD).';
  if (!errors.startOn && !errors.endOn && endOn < startOn) {
    errors.endOn = 'La fecha de fin debe ser mayor o igual que la fecha de inicio.';
  }
  return errors;
}

export function sprintDateRange(sprint) {
  if (!sprint) return '';
  const start = formatDateOnly(sprint.startOn) ?? '—';
  return `${start} → ${sprint.endOn ? formatSprintEnd(sprint.endOn) : 'sin fecha de fin'}`;
}

export function groupSprints(sprints) {
  const list = Array.isArray(sprints) ? sprints : [];
  const active = list.find((sprint) => sprint.state === 'active') ?? null;
  const nextSprint = list.find((sprint) => sprint.state === 'scheduled') ?? null;
  const closed = list
    .filter((sprint) => sprint.state === 'closed')
    .slice()
    .sort((a, b) => (b.number - a.number) || String(b.id).localeCompare(String(a.id)));
  return { active, nextSprint, closed };
}

export function sprintActions(sprint) {
  if (!sprint) {
    return { canClose: false, canEditDates: false, isTemporal: false, isClosed: false };
  }
  const isActive = sprint.state === 'active';
  const isClosed = sprint.state === 'closed';
  const isTemporal = isActive && sprint.origin === 'system';
  return {
    canClose: isActive,
    canEditDates: isActive || sprint.state === 'scheduled',
    isTemporal,
    isClosed,
  };
}

export function closeSprintConfirmText(active, nextSprint) {
  if (!active) return '';
  const closedPart = `Se cerrará el Sprint ${active.number}. Lo completado quedará en el sprint cerrado y lo no completado pasará `;
  if (nextSprint) {
    return `${closedPart}al Sprint ${nextSprint.number} (programado), que se activará ahora. Esta acción no se puede deshacer.`;
  }
  return `${closedPart}a un sprint temporal sin fecha de fin. Esta acción no se puede deshacer.`;
}

export function closeSprintSuccessText(result) {
  if (!result) return '';
  const moved = Number(result.movedCards ?? 0);
  if (moved === 0) return 'No había tarjetas sin completar para mover.';
  return moved === 1 ? 'Se movió 1 tarjeta al sprint siguiente.' : `Se movieron ${moved} tarjetas al sprint siguiente.`;
}

export function memberRemovalConfirmText(member) {
  return `${member.email} saldrá del equipo y dejará de ver el tablero. Su cuenta sigue existiendo. Esta acción no se puede deshacer.`;
}

export function memberRoleMeta(member) {
  if (!member) return { label: '', tag: 'tag--muted', icon: 'users' };
  if (member.role === 'lead') {
    if (member.leadKind === 'sucesor') return { label: 'Lead en preparación', tag: 'tag--info', icon: 'shield' };
    return { label: 'Lead principal', tag: 'tag--info', icon: 'shield' };
  }
  return { label: 'Member', tag: 'tag--muted', icon: 'users' };
}

export function groupCategories(categories) {
  const list = Array.isArray(categories) ? categories : [];
  return {
    own: list.filter((category) => category.scope === 'team'),
    globals: list.filter((category) => category.scope === 'global'),
  };
}

export function canUseLeadSection(role, sectionId) {
  if (['board', 'requests'].includes(sectionId)) return role === 'member' || role === 'lead';
  if (['sprints', 'members', 'categories'].includes(sectionId)) return role === 'lead';
  return false;
}

export function validateCategoryNameInput(raw) {
  const value = String(raw ?? '').trim();
  if (!value) return { value, error: 'El nombre es obligatorio.' };
  if (value.length > 80) return { value, error: 'El nombre no puede superar 80 caracteres.' };
  return { value, error: null };
}
