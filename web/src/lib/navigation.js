export const ROLE_LABELS = { lead: 'Lead', member: 'Member' };

export const TEAM_SECTIONS = {
  board: { id: 'board', label: 'Tablero', segment: '' },
  sprints: { id: 'sprints', label: 'Sprints', segment: 'sprints' },
  members: { id: 'members', label: 'Miembros', segment: 'miembros' },
  categories: { id: 'categories', label: 'Categorías', segment: 'categorias' },
  requests: { id: 'requests', label: 'Solicitudes', segment: 'solicitudes' },
};

export function teamSections(role) {
  const ids = role === 'lead'
    ? ['board', 'sprints', 'members', 'categories', 'requests']
    : ['board', 'requests'];
  return ids.map((id) => TEAM_SECTIONS[id]);
}

export function sectionFromSegment(segment) {
  const found = Object.values(TEAM_SECTIONS).find((section) => section.segment === (segment ?? ''));
  return found ? found.id : null;
}

export function teamPath(teamId, sectionId = 'board') {
  const segment = TEAM_SECTIONS[sectionId]?.segment ?? '';
  return `/t/${encodeURIComponent(teamId)}${segment ? `/${segment}` : ''}`;
}

export const ADMIN_SECTIONS = [
  { id: 'equipos', label: 'Equipos', path: '/admin' },
  { id: 'cuentas', label: 'Cuentas', path: '/admin/cuentas' },
  { id: 'categorias', label: 'Categorías globales', path: '/admin/categorias' },
  { id: 'auditoria', label: 'Log de auditoría', path: '/admin/auditoria' },
  { id: 'emulacion', label: 'Emulación', path: '/admin/emulacion' },
];

export function adminSectionById(sectionId) {
  return ADMIN_SECTIONS.find((section) => section.id === sectionId) ?? null;
}

export function resolveInitialPath(me, rememberedTeamId = null) {
  if (!me) return '/login';
  const memberships = Array.isArray(me.memberships) ? me.memberships : [];
  if (memberships.length === 0) {
    return me.isAdmin ? '/admin' : '/sin-equipos';
  }
  const remembered = rememberedTeamId
    ? memberships.find((membership) => membership.teamId === rememberedTeamId)
    : null;
  const team = remembered ?? memberships[0];
  return teamPath(team.teamId, 'board');
}

export function rememberTeam(teamId) {
  try {
    window.localStorage.setItem('tablero.teamId', teamId);
  } catch {
    // localStorage puede no estar disponible; se ignora.
  }
}

export function readRememberedTeam() {
  try {
    return window.localStorage.getItem('tablero.teamId');
  } catch {
    return null;
  }
}
