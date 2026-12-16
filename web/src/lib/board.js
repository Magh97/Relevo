export const COLUMNS = [
  { key: 'todo', label: 'To-do' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'blocked', label: 'Blocked' },
  { key: 'completed', label: 'Completed' },
];

export const COLUMN_LABELS = Object.fromEntries(COLUMNS.map((column) => [column.key, column.label]));

export function columnLabel(key) {
  return COLUMN_LABELS[key] ?? key ?? '';
}

/**
 * Destinos válidos de "Mover a…" según la tabla de transiciones (§5):
 * - blocked sólo sale a previousColumn (desbloquear)
 * - completed nunca puede ir a blocked
 * - no se ofrece la columna actual (reordenar no es mover)
 */
export function moveTargets(card) {
  if (!card) return [];
  if (card.column === 'blocked') {
    return card.previousColumn ? [card.previousColumn] : [];
  }
  if (card.column === 'completed') {
    return ['todo', 'in_progress'];
  }
  if (card.column === 'todo') {
    return ['in_progress', 'blocked', 'completed'];
  }
  if (card.column === 'in_progress') {
    return ['todo', 'blocked', 'completed'];
  }
  return [];
}

/**
 * Acciones ofrecidas en el detalle según la columna actual:
 * - Bloquear sólo desde todo o in_progress (completed nunca va a blocked, §5).
 * - Desbloquear sólo desde blocked y con previousColumn.
 */
export function allowedCardActions(card) {
  if (!card) {
    return { canBlock: false, canUnblock: false, canMove: false, canEdit: false, canReassign: false, moveTargets: [] };
  }
  const targets = moveTargets(card);
  return {
    canBlock: card.column === 'todo' || card.column === 'in_progress',
    canUnblock: card.column === 'blocked' && Boolean(card.previousColumn),
    canMove: targets.length > 0,
    canEdit: true,
    canReassign: true,
    moveTargets: targets,
  };
}

export function cardsByColumn(cards, columnKey) {
  return (Array.isArray(cards) ? cards : [])
    .filter((card) => card.column === columnKey)
    .slice()
    .sort((a, b) => (a.position - b.position) || String(a.id).localeCompare(String(b.id)));
}

/** Fecha calendario YYYY-MM-DD → DD/MM/YYYY sin usar Date (sin corrimientos de zona). */
export function formatDateOnly(value) {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  if (!match) return String(value);
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}

export function formatSprintEnd(endOn) {
  if (endOn === null || endOn === undefined || endOn === '') return 'sin fecha de fin';
  return formatDateOnly(endOn);
}

export function formatUpdatedAgo(seconds) {
  const value = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `Actualizado hace ${value} s`;
}

export function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat('es-MX', { dateStyle: 'short', timeStyle: 'short' }).format(date);
}

export function activeMembers(members) {
  return (Array.isArray(members) ? members : []).filter((member) => member.isActive === true);
}

export function availableCategories(categories) {
  return (Array.isArray(categories) ? categories : []).filter((category) => category.available === true);
}

export function memberOptions(members) {
  return [
    { value: '', label: 'Sin responsable' },
    ...activeMembers(members).map((member) => ({ value: member.userId, label: member.email })),
  ];
}

export function categoryOptions(categories) {
  return [
    { value: '', label: 'Sin categoría' },
    ...availableCategories(categories).map((category) => ({ value: category.id, label: category.name })),
  ];
}
