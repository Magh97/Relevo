// P-17 · Matriz de autorización v1: 15 acciones × 3 roles = 45 celdas (21 permitidas / 24 denegadas).
// Oráculo: docs/ACLARACIONES.md §2 + docs/ARQUITECTURA.md §5 + docs/openapi.yaml.
// Datos 100% propios (sufijo único): equipos A/B/C/D desechables, usuarios nuevos, sin tocar demo.
// Uso: node tests/authz/run-authz.mjs      (exit code != 0 si alguna celda o extra falla)

import {
  ApiClient,
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  makeRunId,
  localDate,
  shiftDate,
  expectStatus,
  expect,
} from '../lib/api.mjs';

const runId = makeRunId('authz');
const TZ = 'America/Mexico_City';
const today = localDate(TZ);
const yesterday = shiftDate(today, -1);
const future = shiftDate(today, 10);
const PW = 'P17Passw0rd!';

const results = [];
const extras = [];
let admin;
let emuOpen = null;

function code(res) {
  return res.code || '(sin code)';
}

function expectCode(res, status, expectedCode, label) {
  expectStatus(res, status, label);
  if (expectedCode && res.code !== expectedCode) {
    throw new Error(`${label}: code=${code(res)} (esperado ${expectedCode}) body=${res.text.slice(0, 240)}`);
  }
}

function expectDenied(res, label, allowedStatuses = [403, 404, 409], expectedCode = null) {
  expectStatus(res, allowedStatuses, `${label} [debía ser denegada]`);
  if (expectedCode && res.code !== expectedCode) {
    throw new Error(`${label}: code=${code(res)} (esperado ${expectedCode})`);
  }
}

async function setup() {
  admin = new ApiClient();
  const adminMe = await admin.login(ADMIN_EMAIL, ADMIN_PASSWORD);

  const mkTeam = async (key) => {
    const r = await admin.post('/api/admin/teams', { name: `P17 Authz ${key} ${runId}`, timezone: TZ });
    expectStatus(r, 201, `crear equipo ${key}`);
    return r.json.id;
  };
  const teamA = await mkTeam('A');
  const teamB = await mkTeam('B');
  const teamC = await mkTeam('C');

  const users = {};
  const emails = {
    leadA: `p17.authz.leada.${runId}@example.com`,
    memberA: `p17.authz.membera.${runId}@example.com`,
    mixed: `p17.authz.mixed.${runId}@example.com`,
    leadB: `p17.authz.leadb.${runId}@example.com`,
    memberB: `p17.authz.memberb.${runId}@example.com`,
    extraMemberA: `p17.authz.extraa.${runId}@example.com`,
    leadC: `p17.authz.leadc.${runId}@example.com`,
    memberC: `p17.authz.memberc.${runId}@example.com`,
    dLead: `p17.authz.dlead.${runId}@example.com`,
    dSucc: `p17.authz.dsucc.${runId}@example.com`,
  };
  for (const [key, email] of Object.entries(emails)) {
    const r = await admin.post('/api/admin/users', { email, password: PW });
    expectStatus(r, 201, `crear usuario ${key}`);
    users[key] = { id: r.json.id, email, client: new ApiClient() };
    await users[key].client.login(email, PW);
  }
  const adminId = adminMe.id;

  // Leads principales: leadA en A, leadB en B, leadC en C.
  for (const [team, user] of [
    [teamA, 'leadA'],
    [teamB, 'leadB'],
    [teamC, 'leadC'],
  ]) {
    const r = await admin.post(`/api/admin/teams/${team}/leads`, { userId: users[user].id, kind: 'principal' });
    expectStatus(r, 200, `asignar ${user} principal`);
    expect(r.json.leadKind === 'principal' && r.json.role === 'lead', `leadKind inesperado para ${user}`);
  }

  // Invitar y aceptar memberships (cuentas ya existen → accept con sesión propia).
  const addMember = async (teamKey, teamId, leadKey, targetKey) => {
    const inv = await users[leadKey].client.post(`/api/teams/${teamId}/invitations`, {
      email: users[targetKey].email,
    });
    expectStatus(inv, 201, `invitar ${targetKey} a ${teamKey}`);
    const token = inv.json.inviteUrl.split('/').pop();
    const acc = await users[targetKey].client.post(`/api/invitations/${token}/accept`, {});
    expectStatus(acc, 200, `${targetKey} acepta invitación a ${teamKey}`);
  };

  await addMember('A', teamA, 'leadA', 'memberA');
  await addMember('A', teamA, 'leadA', 'mixed');
  await addMember('A', teamA, 'leadA', 'extraMemberA');
  await addMember('B', teamB, 'leadB', 'memberB');
  await addMember('B', teamB, 'leadB', 'mixed');
  await addMember('C', teamC, 'leadC', 'memberC');

  // Usuario mixto: member en A, lead (sucesor) en B.
  const succ = await admin.post(`/api/admin/teams/${teamB}/leads`, { userId: users.mixed.id, kind: 'sucesor' });
  expectStatus(succ, 200, 'mixed como lead sucesor en B');
  expect(succ.json.role === 'lead' && succ.json.leadKind === 'sucesor', 'mixed no quedó lead sucesor en B');

  // Sprints activos en A y B (C queda vacío para el ciclo completo de la acción 7).
  const mkSprint = async (teamId, label) => {
    const r = await users[teamId === teamA ? 'leadA' : 'leadB'].client.post(`/api/teams/${teamId}/sprints`, {
      startOn: shiftDate(today, -2),
      endOn: future,
    });
    expectStatus(r, 201, `crear sprint activo ${label}`);
    expect(r.json.state === 'active', `sprint ${label} no quedó activo`);
    return r.json;
  };
  const sprintA = await mkSprint(teamA, 'A');
  const sprintB = await mkSprint(teamB, 'B');
  expectStatus(
    await users.leadA.client.post(`/api/teams/${teamB}/sprints`, { startOn: today, endOn: future }),
    404,
    'sanity: leadA no puede crear sprint en B',
  );
  void sprintB;

  // Tarjetas base en A y B.
  const mkCard = async (userKey, teamId, body, label) => {
    const r = await users[userKey].client.post(`/api/teams/${teamId}/cards`, body);
    expectStatus(r, 201, `crear tarjeta ${label}`);
    return r.json;
  };
  const cardA_member = await mkCard('memberA', teamA, { title: `A memberA propia ${runId}` }, 'A memberA');
  const cardA_mixed = await mkCard('mixed', teamA, { title: `A mixed propia ${runId}` }, 'A mixed');
  const cardA_unassigned = await mkCard('leadA', teamA, { title: `A lead sin asignar ${runId}` }, 'A sin asignar');
  const cardB_member = await mkCard('memberB', teamB, { title: `B memberB propia ${runId}` }, 'B memberB');
  const cardB_byMixed = await mkCard(
    'mixed',
    teamB,
    { title: `B lead mixed ${runId}`, assigneeId: users.memberB.id },
    'B por mixed lead',
  );

  // Categoría global para activar (acción 12 lead) y una solicitud pendiente para aprobar.
  const globalCat = await admin.post('/api/admin/categories', { name: `P17GlobalAct-${runId}` });
  expectStatus(globalCat, 201, 'crear categoría global para activación');

  const pendingReq = await users.memberA.client.post(`/api/teams/${teamA}/category-requests`, {
    name: `P17ReqPendiente-${runId}`,
    reason: 'solicitud previa para que el lead la apruebe',
  });
  expectStatus(pendingReq, 201, 'crear solicitud pendiente de setup');

  return {
    adminId,
    teamA,
    teamB,
    teamC,
    users,
    sprintA,
    cardA_member,
    cardA_mixed,
    cardA_unassigned,
    cardB_member,
    cardB_byMixed,
    globalCatId: globalCat.json.id,
    pendingReqId: pendingReq.json.id,
  };
}

async function main() {
  const ctx = await setup();
  const {
    adminId,
    teamA,
    teamB,
    teamC,
    users: U,
    sprintA,
    cardA_member,
    cardA_mixed,
    cardA_unassigned,
    cardB_member,
    cardB_byMixed,
    globalCatId,
    pendingReqId,
  } = ctx;

  // Cada celda: { id, action, role, expected, run: async () => void (lanza si falla) }
  const cells = [];
  const cell = (id, action, role, expected, run) => cells.push({ id, action, role, expected, run });

  // ---------- 1 · Ver tablero ----------
  cell(1, 'Ver tablero', 'member', 'permitida', async () => {
    const r = await U.memberA.client.get(`/api/teams/${teamA}/board`);
    expectStatus(r, 200, 'A1 member board');
    expect(r.json.role === 'member', `rol efectivo ${r.json.role}`);
    expect(r.json.cards.every((c) => c.assigneeId === U.memberA.id), 'member vio tarjetas ajenas en el board');
    expect(r.json.cards.some((c) => c.id === cardA_member.id), 'member no ve su propia tarjeta');
    expect(
      !r.json.cards.some((c) => c.id === cardA_mixed.id || c.id === cardA_unassigned.id),
      'member ve tarjetas de otros',
    );
  });
  cell(1, 'Ver tablero', 'lead', 'permitida', async () => {
    const r = await U.leadA.client.get(`/api/teams/${teamA}/board`);
    expectStatus(r, 200, 'A1 lead board');
    expect(r.json.role === 'lead', `rol efectivo ${r.json.role}`);
    for (const id of [cardA_member.id, cardA_mixed.id, cardA_unassigned.id]) {
      expect(r.json.cards.some((c) => c.id === id), `lead no ve tarjeta ${id}`);
    }
    // Chequeo por equipo: lead de otro equipo → 404.
    const other = await U.leadB.client.get(`/api/teams/${teamA}/board`);
    expectDenied(other, 'A1 lead B en board de A', [404], 'NOT_FOUND');
  });
  cell(1, 'Ver tablero', 'admin', 'denegada', async () => {
    const r = await admin.get(`/api/teams/${teamA}/board`);
    expectDenied(r, 'A1 admin board', [403], 'FORBIDDEN');
  });

  // ---------- 2 · Crear tarjeta ----------
  cell(2, 'Crear tarjeta', 'member', 'permitida', async () => {
    const r = await U.memberA.client.post(`/api/teams/${teamA}/cards`, { title: `A2 member ${runId}` });
    expectStatus(r, 201, 'A2 member crear tarjeta');
    expect(r.json.assigneeId === U.memberA.id, 'member: tarjeta no asignada a sí mismo');
    // No puede asignar a otro.
    const bad = await U.memberA.client.post(`/api/teams/${teamA}/cards`, {
      title: `A2 member asignar ajeno ${runId}`,
      assigneeId: U.mixed.id,
    });
    expectDenied(bad, 'A2 member asigna a otro', [403], 'FORBIDDEN');
  });
  cell(2, 'Crear tarjeta', 'lead', 'permitida', async () => {
    const r = await U.leadA.client.post(`/api/teams/${teamA}/cards`, {
      title: `A2 lead ${runId}`,
      assigneeId: U.mixed.id,
    });
    expectStatus(r, 201, 'A2 lead crear tarjeta');
    expect(r.json.assigneeId === U.mixed.id, 'lead: assigneeId no respetado');
    // Lead de otro equipo en A → 404.
    const other = await U.leadB.client.post(`/api/teams/${teamA}/cards`, { title: `A2 cross ${runId}` });
    expectDenied(other, 'A2 lead B crea en A', [404], 'NOT_FOUND');
  });
  cell(2, 'Crear tarjeta', 'admin', 'denegada', async () => {
    const r = await admin.post(`/api/teams/${teamA}/cards`, { title: `A2 admin ${runId}` });
    expectDenied(r, 'A2 admin crear tarjeta', [403, 404]);
  });

  // ---------- 3 · Editar contenido ----------
  cell(3, 'Editar contenido', 'member', 'permitida', async () => {
    const r = await U.memberA.client.patch(`/api/cards/${cardA_member.id}`, {
      title: `A3 editada por member ${runId}`,
      description: 'edición propia',
    });
    expectStatus(r, 200, 'A3 member editar propia');
    expect(r.json.title === `A3 editada por member ${runId}`, 'título no actualizado');
    // Tarjeta ajena (de mixed, mismo equipo): fuera de alcance → 404.
    const foreign = await U.memberA.client.patch(`/api/cards/${cardA_mixed.id}`, { title: 'ajena' });
    expectDenied(foreign, 'A3 member edita ajena', [404], 'NOT_FOUND');
  });
  cell(3, 'Editar contenido', 'lead', 'permitida', async () => {
    const r = await U.leadA.client.patch(`/api/cards/${cardA_mixed.id}`, {
      description: `editada por lead ${runId}`,
    });
    expectStatus(r, 200, 'A3 lead editar tarjeta del equipo');
    expect(r.json.description === `editada por lead ${runId}`, 'descripción no actualizada por lead');
    const other = await U.leadB.client.patch(`/api/cards/${cardA_member.id}`, { title: 'cross' });
    expectDenied(other, 'A3 lead B edita card de A', [404], 'NOT_FOUND');
  });
  cell(3, 'Editar contenido', 'admin', 'denegada', async () => {
    const r = await admin.patch(`/api/cards/${cardA_member.id}`, { title: `A3 admin ${runId}` });
    expectDenied(r, 'A3 admin editar', [404], 'NOT_FOUND');
  });

  // ---------- 4 · Mover entre columnas ----------
  cell(4, 'Mover entre columnas', 'member', 'permitida', async () => {
    const c = await U.memberA.client.post(`/api/teams/${teamA}/cards`, { title: `A4 member ${runId}` });
    expectStatus(c, 201, 'A4 member crea tarjeta para mover');
    const r = await U.memberA.client.post(`/api/cards/${c.json.id}/move`, { column: 'in_progress' });
    expectStatus(r, 200, 'A4 member mover propia');
    expect(r.json.column === 'in_progress', `columna ${r.json.column}`);
    const foreign = await U.memberA.client.post(`/api/cards/${cardA_mixed.id}/move`, { column: 'in_progress' });
    expectDenied(foreign, 'A4 member mueve ajena', [404], 'NOT_FOUND');
  });
  cell(4, 'Mover entre columnas', 'lead', 'permitida', async () => {
    const c = await U.leadA.client.post(`/api/teams/${teamA}/cards`, { title: `A4 lead ${runId}` });
    expectStatus(c, 201, 'A4 lead crea tarjeta para mover');
    const r = await U.leadA.client.post(`/api/cards/${c.json.id}/move`, { column: 'in_progress' });
    expectStatus(r, 200, 'A4 lead mover tarjeta del equipo');
    expect(r.json.column === 'in_progress', `columna ${r.json.column}`);
    const other = await U.leadB.client.post(`/api/cards/${cardA_unassigned.id}/move`, { column: 'in_progress' });
    expectDenied(other, 'A4 lead B mueve card de A', [404], 'NOT_FOUND');
  });
  cell(4, 'Mover entre columnas', 'admin', 'denegada', async () => {
    const r = await admin.post(`/api/cards/${cardA_unassigned.id}/move`, { column: 'in_progress' });
    expectDenied(r, 'A4 admin mover', [404], 'NOT_FOUND');
  });

  // ---------- 5 · Reasignar responsable ----------
  cell(5, 'Reasignar responsable', 'member', 'denegada', async () => {
    const r = await U.memberA.client.patch(`/api/cards/${cardA_member.id}`, { assigneeId: U.mixed.id });
    expectDenied(r, 'A5 member reasigna', [403], 'FORBIDDEN');
  });
  cell(5, 'Reasignar responsable', 'lead', 'permitida', async () => {
    const c = await U.leadA.client.post(`/api/teams/${teamA}/cards`, { title: `A5 lead ${runId}` });
    expectStatus(c, 201, 'A5 lead crea tarjeta');
    const r = await U.leadA.client.patch(`/api/cards/${c.json.id}`, { assigneeId: U.mixed.id });
    expectStatus(r, 200, 'A5 lead reasignar');
    expect(r.json.assigneeId === U.mixed.id, `assigneeId ${r.json.assigneeId} (esperado mixed)`);
    const other = await U.leadB.client.patch(`/api/cards/${c.json.id}`, { assigneeId: U.memberA.id });
    expectDenied(other, 'A5 lead B reasigna card de A', [404], 'NOT_FOUND');
  });
  cell(5, 'Reasignar responsable', 'admin', 'denegada', async () => {
    const r = await admin.patch(`/api/cards/${cardA_member.id}`, { assigneeId: U.mixed.id });
    expectDenied(r, 'A5 admin reasigna', [404], 'NOT_FOUND');
  });

  // ---------- 6 · Bloquear / desbloquear ----------
  cell(6, 'Bloquear / desbloquear', 'member', 'permitida', async () => {
    const c = await U.memberA.client.post(`/api/teams/${teamA}/cards`, { title: `A6 member ${runId}` });
    expectStatus(c, 201, 'A6 member crea tarjeta');
    const blocked = await U.memberA.client.post(`/api/cards/${c.json.id}/move`, {
      column: 'blocked',
      reason: 'esperando proveedor',
    });
    expectStatus(blocked, 200, 'A6 member bloquea propia');
    expect(
      blocked.json.column === 'blocked' &&
        blocked.json.blockedReason === 'esperando proveedor' &&
        blocked.json.previousColumn === 'todo',
      'estado de bloqueo inesperado',
    );
    const unblocked = await U.memberA.client.post(`/api/cards/${c.json.id}/move`, { column: 'todo' });
    expectStatus(unblocked, 200, 'A6 member desbloquea propia');
    expect(
      unblocked.json.column === 'todo' && unblocked.json.blockedReason === null && unblocked.json.previousColumn === null,
      'estado tras desbloquear inesperado',
    );
    const foreign = await U.memberA.client.post(`/api/cards/${cardA_mixed.id}/move`, {
      column: 'blocked',
      reason: 'ajena',
    });
    expectDenied(foreign, 'A6 member bloquea ajena', [404], 'NOT_FOUND');
  });
  cell(6, 'Bloquear / desbloquear', 'lead', 'permitida', async () => {
    const c = await U.memberA.client.post(`/api/teams/${teamA}/cards`, { title: `A6 lead sobre member ${runId}` });
    expectStatus(c, 201, 'A6 crea tarjeta de member');
    const blocked = await U.leadA.client.post(`/api/cards/${c.json.id}/move`, {
      column: 'blocked',
      reason: 'bloqueada por el lead',
    });
    expectStatus(blocked, 200, 'A6 lead bloquea tarjeta del equipo');
    expect(blocked.json.column === 'blocked' && blocked.json.previousColumn === 'todo', 'bloqueo del lead inesperado');
    const unblocked = await U.leadA.client.post(`/api/cards/${c.json.id}/move`, { column: 'todo' });
    expectStatus(unblocked, 200, 'A6 lead desbloquea');
    expect(unblocked.json.column === 'todo' && unblocked.json.blockedReason === null, 'desbloqueo del lead inesperado');
    const other = await U.leadB.client.post(`/api/cards/${cardA_unassigned.id}/move`, {
      column: 'blocked',
      reason: 'cross',
    });
    expectDenied(other, 'A6 lead B bloquea card de A', [404], 'NOT_FOUND');
  });
  cell(6, 'Bloquear / desbloquear', 'admin', 'denegada', async () => {
    const r = await admin.post(`/api/cards/${cardA_unassigned.id}/move`, { column: 'blocked', reason: 'admin' });
    expectDenied(r, 'A6 admin bloquea', [404], 'NOT_FOUND');
  });

  // ---------- 7 · Gestionar sprints ----------
  cell(7, 'Gestionar sprints', 'member', 'denegada', async () => {
    const r1 = await U.memberA.client.post(`/api/teams/${teamA}/sprints`, {
      startOn: shiftDate(today, 11),
      endOn: shiftDate(today, 20),
    });
    expectDenied(r1, 'A7 member crea sprint', [403], 'FORBIDDEN');
    const r2 = await U.memberA.client.get(`/api/teams/${teamA}/sprints`);
    expectDenied(r2, 'A7 member lista sprints', [403], 'FORBIDDEN');
    const r3 = await U.memberA.client.patch(`/api/teams/${teamA}/sprints/${sprintA.id}`, {
      endOn: shiftDate(today, 12),
    });
    expectDenied(r3, 'A7 member edita sprint', [403], 'FORBIDDEN');
    const r4 = await U.memberA.client.post(`/api/teams/${teamA}/sprints/${sprintA.id}/close`, {});
    expectDenied(r4, 'A7 member cierra sprint', [403], 'FORBIDDEN');
  });
  cell(7, 'Gestionar sprints', 'lead', 'permitida', async () => {
    // Ciclo completo en el equipo C (propio, desechable): crear activo, programar, editar fechas y cerrar antes.
    const created = await U.leadC.client.post(`/api/teams/${teamC}/sprints`, {
      startOn: today,
      endOn: shiftDate(today, 10),
    });
    expectStatus(created, 201, 'A7 lead crea sprint activo');
    expect(created.json.state === 'active' && created.json.origin === 'lead', 'sprint C no quedó activo/lead');
    const scheduled = await U.leadC.client.post(`/api/teams/${teamC}/sprints`, {
      startOn: shiftDate(today, 11),
      endOn: shiftDate(today, 20),
    });
    expectStatus(scheduled, 201, 'A7 lead programa siguiente sprint');
    expect(scheduled.json.state === 'scheduled', 'segundo sprint C no quedó scheduled');
    const patched = await U.leadC.client.patch(`/api/teams/${teamC}/sprints/${scheduled.json.id}`, {
      endOn: shiftDate(today, 21),
    });
    expectStatus(patched, 200, 'A7 lead edita fechas del programado');
    expect(patched.json.endOn === shiftDate(today, 21), 'endOn no actualizado en programado');
    const list = await U.leadC.client.get(`/api/teams/${teamC}/sprints`);
    expectStatus(list, 200, 'A7 lead lista sprints');
    expect(Array.isArray(list.json) && list.json.length === 2, 'lista de sprints C inesperada');
    const closed = await U.leadC.client.post(`/api/teams/${teamC}/sprints/${created.json.id}/close`, {});
    expectStatus(closed, 200, 'A7 lead cierra sprint antes de fecha');
    expect(
      closed.json.closed.state === 'closed' &&
        closed.json.active.id === scheduled.json.id &&
        closed.json.active.state === 'active' &&
        closed.json.movedCards === 0,
      'resultado de cierre manual C inesperado',
    );
    // Lead de otro equipo en A → 404.
    const other = await U.leadB.client.post(`/api/teams/${teamA}/sprints`, {
      startOn: shiftDate(today, 11),
      endOn: shiftDate(today, 20),
    });
    expectDenied(other, 'A7 lead B crea sprint en A', [404], 'NOT_FOUND');
  });
  cell(7, 'Gestionar sprints', 'admin', 'denegada', async () => {
    const r1 = await admin.post(`/api/teams/${teamA}/sprints`, { startOn: tomorrowGuard(), endOn: future });
    expectDenied(r1, 'A7 admin crea sprint', [403, 404]);
    const r2 = await admin.get(`/api/teams/${teamA}/sprints`);
    expectDenied(r2, 'A7 admin lista sprints', [403, 404]);
  });

  // ---------- 8 · Invitar miembro ----------
  cell(8, 'Invitar miembro', 'member', 'denegada', async () => {
    const r = await U.memberA.client.post(`/api/teams/${teamA}/invitations`, {
      email: `p17.noauth.inv.${runId}@example.com`,
    });
    expectDenied(r, 'A8 member invita', [403], 'FORBIDDEN');
    const r2 = await U.memberA.client.get(`/api/teams/${teamA}/invitations`);
    expectDenied(r2, 'A8 member lista invitaciones', [403], 'FORBIDDEN');
  });
  cell(8, 'Invitar miembro', 'lead', 'permitida', async () => {
    const email = `p17.inv.c.${runId}@example.com`;
    const r = await U.leadC.client.post(`/api/teams/${teamC}/invitations`, { email });
    expectStatus(r, 201, 'A8 lead invita');
    expect(typeof r.json.inviteUrl === 'string' && r.json.invitation.email === email, 'respuesta de invitación inesperada');
    const list = await U.leadC.client.get(`/api/teams/${teamC}/invitations`);
    expectStatus(list, 200, 'A8 lead lista invitaciones');
    expect(list.json.some((i) => i.id === r.json.invitation.id), 'invitación no aparece en el listado');
    const rev = await U.leadC.client.del(`/api/teams/${teamC}/invitations/${r.json.invitation.id}`);
    expectStatus(rev, 204, 'A8 lead revoca invitación');
    // Lead de otro equipo en A → 404.
    const other = await U.leadB.client.post(`/api/teams/${teamA}/invitations`, {
      email: `p17.inv.cross.${runId}@example.com`,
    });
    expectDenied(other, 'A8 lead B invita en A', [404], 'NOT_FOUND');
  });
  cell(8, 'Invitar miembro', 'admin', 'denegada', async () => {
    const r = await admin.post(`/api/teams/${teamA}/invitations`, { email: `p17.inv.admin.${runId}@example.com` });
    expectDenied(r, 'A8 admin invita', [403, 404]);
  });

  // ---------- 9 · Dar de baja a un miembro de su equipo ----------
  cell(9, 'Dar de baja a un miembro', 'member', 'denegada', async () => {
    const r = await U.memberA.client.del(`/api/teams/${teamA}/members/${U.extraMemberA.id}`);
    expectDenied(r, 'A9 member da de baja', [403], 'FORBIDDEN');
  });
  cell(9, 'Dar de baja a un miembro', 'lead', 'permitida', async () => {
    const r = await U.leadC.client.del(`/api/teams/${teamC}/members/${U.memberC.id}`);
    expectStatus(r, 204, 'A9 lead da de baja a memberC');
    const rosterC = await U.leadC.client.get(`/api/teams/${teamC}/members`);
    expectStatus(rosterC, 200, 'A9 lead lee roster C');
    expect(!rosterC.json.some((m) => m.userId === U.memberC.id), 'memberC sigue en el roster de C');
    // Lead de otro equipo en A → 404; extraMemberA sigue siendo miembro.
    const other = await U.leadB.client.del(`/api/teams/${teamA}/members/${U.extraMemberA.id}`);
    expectDenied(other, 'A9 lead B da de baja en A', [404], 'NOT_FOUND');
    const rosterA = await U.leadA.client.get(`/api/teams/${teamA}/members`);
    expectStatus(rosterA, 200, 'A9 leadA lee roster A');
    expect(rosterA.json.some((m) => m.userId === U.extraMemberA.id), 'extraMemberA desapareció del roster A');
  });
  cell(9, 'Dar de baja a un miembro', 'admin', 'denegada', async () => {
    const r = await admin.del(`/api/teams/${teamA}/members/${U.extraMemberA.id}`);
    expectDenied(r, 'A9 admin da de baja', [403, 404]);
    const rosterA = await U.leadA.client.get(`/api/teams/${teamA}/members`);
    expect(rosterA.status === 200 && rosterA.json.some((m) => m.userId === U.extraMemberA.id), 'admin alteró la membresía');
  });

  // ---------- 10 · Crear equipo / nombrar o revocar lead ----------
  cell(10, 'Crear equipo / lead', 'member', 'denegada', async () => {
    const r = await U.memberA.client.post('/api/admin/teams', { name: `P17 NoAuth member ${runId}`, timezone: TZ });
    expectDenied(r, 'A10 member crea equipo', [403], 'FORBIDDEN');
    const r2 = await U.memberA.client.post(`/api/admin/teams/${teamA}/leads`, {
      userId: U.memberA.id,
      kind: 'principal',
    });
    expectDenied(r2, 'A10 member se nombra lead', [403], 'FORBIDDEN');
  });
  cell(10, 'Crear equipo / lead', 'lead', 'denegada', async () => {
    const r = await U.leadA.client.post('/api/admin/teams', { name: `P17 NoAuth lead ${runId}`, timezone: TZ });
    expectDenied(r, 'A10 lead crea equipo', [403], 'FORBIDDEN');
    const r2 = await U.leadA.client.post(`/api/admin/teams/${teamA}/leads`, {
      userId: U.memberA.id,
      kind: 'sucesor',
    });
    expectDenied(r2, 'A10 lead nombra lead', [403], 'FORBIDDEN');
  });
  cell(10, 'Crear equipo / lead', 'admin', 'permitida', async () => {
    const t = await admin.post('/api/admin/teams', { name: `P17 Authz D ${runId}`, timezone: TZ });
    expectStatus(t, 201, 'A10 admin crea equipo D');
    const teamD = t.json.id;
    const p = await admin.post(`/api/admin/teams/${teamD}/leads`, { userId: U.dLead.id, kind: 'principal' });
    expectStatus(p, 200, 'A10 admin nombra principal');
    expect(p.json.role === 'lead' && p.json.leadKind === 'principal', 'principal mal asignado');
    const s = await admin.post(`/api/admin/teams/${teamD}/leads`, { userId: U.dSucc.id, kind: 'sucesor' });
    expectStatus(s, 200, 'A10 admin nombra sucesor');
    expect(s.json.role === 'lead' && s.json.leadKind === 'sucesor', 'sucesor mal asignado');
    const promo = await admin.post(`/api/admin/teams/${teamD}/leads/${U.dSucc.id}/promote`, {});
    expectStatus(promo, 200, 'A10 admin promueve sucesor');
    expect(promo.json.leadKind === 'principal', 'promovido no quedó principal');
    const roster = await admin.get(`/api/admin/teams/${teamD}/members`);
    expectStatus(roster, 200, 'A10 admin lee roster D');
    expect(roster.json.some((m) => m.userId === U.dSucc.id && m.leadKind === 'principal'), 'sucesor no figura principal');
    expect(!roster.json.some((m) => m.userId === U.dLead.id), 'principal saliente sigue en D');
  });

  // ---------- 11 · Gestionar cuentas ----------
  cell(11, 'Gestionar cuentas', 'member', 'denegada', async () => {
    const r = await U.memberA.client.post('/api/admin/users', {
      email: `p17.noauth.acct.m.${runId}@example.com`,
      password: PW,
    });
    expectDenied(r, 'A11 member crea cuenta', [403], 'FORBIDDEN');
    const r2 = await U.memberA.client.get('/api/admin/users');
    expectDenied(r2, 'A11 member lista cuentas', [403], 'FORBIDDEN');
  });
  cell(11, 'Gestionar cuentas', 'lead', 'denegada', async () => {
    const r = await U.leadA.client.post('/api/admin/users', {
      email: `p17.noauth.acct.l.${runId}@example.com`,
      password: PW,
    });
    expectDenied(r, 'A11 lead crea cuenta', [403], 'FORBIDDEN');
    const r2 = await U.leadA.client.post(`/api/admin/users/${U.memberA.id}/password-reset`, { newPassword: PW + 'x' });
    expectDenied(r2, 'A11 lead resetea contraseña', [403], 'FORBIDDEN');
  });
  cell(11, 'Gestionar cuentas', 'admin', 'permitida', async () => {
    const created = await admin.post('/api/admin/users', {
      email: `p17.acct.${runId}@example.com`,
      password: PW,
    });
    expectStatus(created, 201, 'A11 admin crea cuenta');
    const uid = created.json.id;
    const detail = await admin.get(`/api/admin/users/${uid}`);
    expectStatus(detail, 200, 'A11 admin lee cuenta');
    const off = await admin.patch(`/api/admin/users/${uid}`, { isActive: false });
    expectStatus(off, 200, 'A11 admin desactiva cuenta');
    expect(off.json.isActive === false, 'cuenta no quedó inactiva');
    const reset = await admin.post(`/api/admin/users/${uid}/password-reset`, { newPassword: PW + 'x' });
    expectStatus(reset, 204, 'A11 admin resetea contraseña');
    const list = await admin.get('/api/admin/users');
    expectStatus(list, 200, 'A11 admin lista cuentas');
    expect(list.json.some((u) => u.id === uid), 'cuenta creada no aparece en listado');
  });

  // ---------- 12 · Gestionar categorías ----------
  cell(12, 'Gestionar categorías', 'member', 'denegada', async () => {
    const r = await U.memberA.client.post(`/api/teams/${teamA}/categories`, { name: `P17NoAuthCat-${runId}` });
    expectDenied(r, 'A12 member crea categoría', [403], 'FORBIDDEN');
    const r2 = await U.memberA.client.post(`/api/teams/${teamA}/category-requests/${pendingReqId}/approve`, {});
    expectDenied(r2, 'A12 member aprueba solicitud', [403], 'FORBIDDEN');
  });
  cell(12, 'Gestionar categorías', 'lead', 'permitida', async () => {
    const cat = await U.leadA.client.post(`/api/teams/${teamA}/categories`, { name: `P17CatA-${runId}` });
    expectStatus(cat, 201, 'A12 lead crea categoría de equipo');
    const catId = cat.json.id;
    const ren = await U.leadA.client.patch(`/api/teams/${teamA}/categories/${catId}`, {
      name: `P17CatA-ren-${runId}`,
    });
    expectStatus(ren, 200, 'A12 lead renombra categoría');
    expect(ren.json.name === `P17CatA-ren-${runId}`, 'nombre de categoría no actualizado');
    const act = await U.leadA.client.put(`/api/teams/${teamA}/global-categories/${globalCatId}`, {});
    expectStatus(act, 200, 'A12 lead activa categoría global');
    expect(act.json.activated === true && act.json.available === true, 'activación global inesperada');
    const deact = await U.leadA.client.del(`/api/teams/${teamA}/global-categories/${globalCatId}`);
    expectStatus(deact, 204, 'A12 lead desactiva categoría global');
    const reqs = await U.leadA.client.get(`/api/teams/${teamA}/category-requests`);
    expectStatus(reqs, 200, 'A12 lead lista solicitudes');
    expect(reqs.json.some((q) => q.id === pendingReqId && q.status === 'pending'), 'solicitud pendiente no listada');
    const appr = await U.leadA.client.post(`/api/teams/${teamA}/category-requests/${pendingReqId}/approve`, {});
    expectStatus(appr, 200, 'A12 lead aprueba solicitud');
    expect(appr.json.status === 'approved' && !!appr.json.categoryId, 'solicitud no quedó aprobada con categoría');
    // Lead de otro equipo en A → 404.
    const other = await U.leadB.client.post(`/api/teams/${teamA}/categories`, { name: `P17CrossCat-${runId}` });
    expectDenied(other, 'A12 lead B crea categoría en A', [404], 'NOT_FOUND');
  });
  cell(12, 'Gestionar categorías', 'admin', 'permitida', async () => {
    const cat = await admin.post('/api/admin/categories', { name: `P17Global-${runId}` });
    expectStatus(cat, 201, 'A12 admin crea categoría global');
    const ren = await admin.patch(`/api/admin/categories/${cat.json.id}`, { name: `P17Global-ren-${runId}` });
    expectStatus(ren, 200, 'A12 admin renombra categoría global');
    expect(ren.json.name === `P17Global-ren-${runId}`, 'nombre global no actualizado');
    const list = await admin.get('/api/admin/categories');
    expectStatus(list, 200, 'A12 admin lista categorías globales');
    expect(list.json.some((c) => c.id === cat.json.id), 'categoría global no listada');
  });

  // ---------- 13 · Leer log de auditoría ----------
  cell(13, 'Leer log de auditoría', 'member', 'denegada', async () => {
    const r = await U.memberA.client.get('/api/audit?pageSize=5');
    expectDenied(r, 'A13 member lee audit', [403], 'FORBIDDEN');
  });
  cell(13, 'Leer log de auditoría', 'lead', 'denegada', async () => {
    const r = await U.leadA.client.get('/api/audit?pageSize=5');
    expectDenied(r, 'A13 lead lee audit', [403], 'FORBIDDEN');
  });
  cell(13, 'Leer log de auditoría', 'admin', 'permitida', async () => {
    const r = await admin.get('/api/audit?pageSize=5');
    expectStatus(r, 200, 'A13 admin lee audit');
    expect(Array.isArray(r.json.items), 'audit sin items');
  });

  // ---------- 14 · Emular a member o lead (solo lectura) ----------
  cell(14, 'Emular (solo lectura)', 'member', 'denegada', async () => {
    const r = await U.memberA.client.post('/api/admin/emulations', { targetUserId: U.memberB.id });
    expectDenied(r, 'A14 member emula', [403], 'FORBIDDEN');
  });
  cell(14, 'Emular (solo lectura)', 'lead', 'denegada', async () => {
    const r = await U.leadA.client.post('/api/admin/emulations', { targetUserId: U.memberB.id });
    expectDenied(r, 'A14 lead emula', [403], 'FORBIDDEN');
  });
  cell(14, 'Emular (solo lectura)', 'admin', 'permitida', async () => {
    // (a) Emular memberA
    const start = await admin.post('/api/admin/emulations', { targetUserId: U.memberA.id });
    expectStatus(start, 201, 'A14 admin inicia emulación member');
    emuOpen = start.json.id;
    expect(start.json.targetUserId === U.memberA.id && start.json.endedAt === null, 'sesión de emulación inesperada');

    const me = await admin.get('/api/me');
    expectStatus(me, 200, 'A14 /me con emulación');
    expect(me.json.emulation && me.json.emulation.id === emuOpen, '/me no refleja emulación');

    const boardM = await admin.get(`/api/teams/${teamA}/board`);
    expectStatus(boardM, 200, 'A14 board emulado member');
    expect(boardM.json.role === 'member', `board emulado rol ${boardM.json.role}`);
    expect(boardM.json.emulation && boardM.json.emulation.id === emuOpen, 'board emulado sin sesión');
    expect(boardM.json.cards.every((c) => c.assigneeId === U.memberA.id), 'board emulado member ve tarjetas ajenas');
    expect(boardM.json.cards.some((c) => c.id === cardA_member.id), 'board emulado member no ve su tarjeta');

    const boardOther = await admin.get(`/api/teams/${teamB}/board`);
    expectDenied(boardOther, 'A14 board emulado member en equipo ajeno', [404], 'NOT_FOUND');

    const w1 = await admin.post(`/api/teams/${teamA}/cards`, { title: `A14 escritura ${runId}` });
    expectCode(w1, 403, 'EMULATION_READ_ONLY', 'A14 POST card bajo emulación');
    const w2 = await admin.patch(`/api/cards/${cardA_member.id}`, { title: 'escritura emulada' });
    expectCode(w2, 403, 'EMULATION_READ_ONLY', 'A14 PATCH card bajo emulación');
    const w3 = await admin.post(`/api/cards/${cardA_member.id}/move`, { column: 'in_progress' });
    expectCode(w3, 403, 'EMULATION_READ_ONLY', 'A14 move card bajo emulación');
    const w4 = await admin.post('/api/admin/emulations', { targetUserId: U.leadA.id });
    expectCode(w4, 403, 'EMULATION_READ_ONLY', 'A14 segunda emulación bajo emulación');
    const w5 = await admin.patch(`/api/admin/users/${U.memberA.id}`, { isActive: false });
    expectCode(w5, 403, 'EMULATION_READ_ONLY', 'A14 PATCH user bajo emulación');

    const close = await admin.del(`/api/admin/emulations/${emuOpen}`);
    expectStatus(close, 204, 'A14 cerrar emulación member');
    emuOpen = null;
    const meAfter = await admin.get('/api/me');
    expectStatus(meAfter, 200, 'A14 /me tras cerrar');
    expect(meAfter.json.emulation === null, 'emulación no cerrada en /me');
    const boardAfter = await admin.get(`/api/teams/${teamA}/board`);
    expectDenied(boardAfter, 'A14 board admin tras cerrar emulación', [403], 'FORBIDDEN');

    // (b) Emular leadA
    const startL = await admin.post('/api/admin/emulations', { targetUserId: U.leadA.id });
    expectStatus(startL, 201, 'A14 admin inicia emulación lead');
    emuOpen = startL.json.id;
    const boardL = await admin.get(`/api/teams/${teamA}/board`);
    expectStatus(boardL, 200, 'A14 board emulado lead');
    expect(boardL.json.role === 'lead', `board emulado lead rol ${boardL.json.role}`);
    expect(
      [cardA_member.id, cardA_mixed.id, cardA_unassigned.id].every((id) => boardL.json.cards.some((c) => c.id === id)),
      'board emulado lead no ve todas las tarjetas del equipo',
    );
    const sprintsL = await admin.get(`/api/teams/${teamA}/sprints`);
    expectStatus(sprintsL, 200, 'A14 sprints emulados lead');
    const wl = await admin.post(`/api/teams/${teamA}/cards`, { title: 'escritura emulada lead' });
    expectCode(wl, 403, 'EMULATION_READ_ONLY', 'A14 POST card emulado lead');
    const wl2 = await admin.del(`/api/teams/${teamA}/members/${U.extraMemberA.id}`);
    expectCode(wl2, 403, 'EMULATION_READ_ONLY', 'A14 DELETE member emulado lead');
    const closeL = await admin.del(`/api/admin/emulations/${emuOpen}`);
    expectStatus(closeL, 204, 'A14 cerrar emulación lead');
    emuOpen = null;

    // (c) Objetivo admin → 422 TARGET_NOT_ELIGIBLE
    const toAdmin = await admin.post('/api/admin/emulations', { targetUserId: adminId });
    expectCode(toAdmin, 422, 'TARGET_NOT_ELIGIBLE', 'A14 emular objetivo admin');
  });

  // ---------- 15 · Solicitar una categoría para su equipo ----------
  cell(15, 'Solicitar categoría', 'member', 'permitida', async () => {
    const r = await U.memberA.client.post(`/api/teams/${teamA}/category-requests`, {
      name: `P17ReqMember-${runId}`,
      reason: 'necesito esta categoría',
    });
    expectStatus(r, 201, 'A15 member solicita categoría');
    expect(
      r.json.status === 'pending' && r.json.teamId === teamA && r.json.requestedBy === U.memberA.id,
      'solicitud creada con datos inesperados',
    );
  });
  cell(15, 'Solicitar categoría', 'lead', 'denegada', async () => {
    const r = await U.leadA.client.post(`/api/teams/${teamA}/category-requests`, {
      name: `P17ReqLead-${runId}`,
    });
    expectDenied(r, 'A15 lead solicita categoría', [403], 'FORBIDDEN');
  });
  cell(15, 'Solicitar categoría', 'admin', 'denegada', async () => {
    const r = await admin.post(`/api/teams/${teamA}/category-requests`, { name: `P17ReqAdmin-${runId}` });
    expectDenied(r, 'A15 admin solicita categoría', [404], 'NOT_FOUND');
  });

  // ---------- Extras: rol por equipo (usuario mixto) y lecturas de apoyo ----------
  const extra = async (name, fn) => {
    try {
      await fn();
      extras.push({ name, pass: true });
    } catch (e) {
      extras.push({ name, pass: false, error: e.message });
    }
  };

  await extra('mixto (member en A) ve solo sus tarjetas en A', async () => {
    const r = await U.mixed.client.get(`/api/teams/${teamA}/board`);
    expectStatus(r, 200, 'mixto board A');
    expect(r.json.role === 'member', `rol ${r.json.role} en A (esperado member)`);
    expect(r.json.cards.every((c) => c.assigneeId === U.mixed.id), 'mixto member ve tarjetas ajenas en A');
    expect(r.json.cards.some((c) => c.id === cardA_mixed.id), 'mixto no ve su tarjeta en A');
    expect(!r.json.cards.some((c) => c.id === cardA_member.id), 'mixto ve tarjeta de memberA en A');
  });
  await extra('mixto (lead en B) ve todo el tablero de B', async () => {
    const r = await U.mixed.client.get(`/api/teams/${teamB}/board`);
    expectStatus(r, 200, 'mixto board B');
    expect(r.json.role === 'lead', `rol ${r.json.role} en B (esperado lead)`);
    expect(
      r.json.cards.some((c) => c.id === cardB_member.id) && r.json.cards.some((c) => c.id === cardB_byMixed.id),
      'mixto lead no ve todas las tarjetas de B',
    );
  });
  await extra('mixto: member en A no gestiona sprints (403) y lead en B sí (201)', async () => {
    const no = await U.mixed.client.post(`/api/teams/${teamA}/sprints`, {
      startOn: shiftDate(today, 11),
      endOn: shiftDate(today, 20),
    });
    expectDenied(no, 'mixto member en A crea sprint', [403], 'FORBIDDEN');
    const yes = await U.mixed.client.post(`/api/teams/${teamB}/sprints`, {
      startOn: shiftDate(today, 11),
      endOn: shiftDate(today, 20),
    });
    expectStatus(yes, 201, 'mixto lead en B crea sprint programado');
    expect(yes.json.state === 'scheduled', `sprint B mixto estado ${yes.json.state}`);
  });
  await extra('lectura de apoyo GET /teams/{t}/members: member 403, lead 200', async () => {
    const no = await U.memberA.client.get(`/api/teams/${teamA}/members`);
    expectDenied(no, 'member lee roster', [403], 'FORBIDDEN');
    const yes = await U.leadA.client.get(`/api/teams/${teamA}/members`);
    expectStatus(yes, 200, 'lead lee roster');
    expect(
      yes.json.some((m) => m.userId === U.memberA.id && m.role === 'member') &&
        yes.json.some((m) => m.userId === U.leadA.id && m.leadKind === 'principal'),
      'roster inesperado',
    );
  });
  await extra('cross-team: lead de otro equipo (B) sobre A → 404 en endpoints de equipo', async () => {
    const checks = [
      ['GET board', () => U.leadB.client.get(`/api/teams/${teamA}/board`)],
      ['GET sprints', () => U.leadB.client.get(`/api/teams/${teamA}/sprints`)],
      ['GET members', () => U.leadB.client.get(`/api/teams/${teamA}/members`)],
      ['GET invitations', () => U.leadB.client.get(`/api/teams/${teamA}/invitations`)],
      ['PATCH card', () => U.leadB.client.patch(`/api/cards/${cardA_member.id}`, { title: 'cross' })],
      ['POST category', () => U.leadB.client.post(`/api/teams/${teamA}/categories`, { name: `P17X-${runId}` })],
    ];
    for (const [label, fn] of checks) {
      const r = await fn();
      expectDenied(r, `cross ${label}`, [404], 'NOT_FOUND');
    }
  });
  await extra('admin sin emular: GET /cards/{id} → 404', async () => {
    const r = await admin.get(`/api/cards/${cardA_member.id}`);
    expectDenied(r, 'admin GET card sin emular', [404], 'NOT_FOUND');
  });

  // ---------- Ejecución y salida ----------
  for (const c of cells) {
    try {
      await c.run();
      results.push({ ...c, pass: true });
    } catch (e) {
      results.push({ ...c, pass: false, error: e.message });
    }
  }
  if (emuOpen) {
    try {
      await admin.del(`/api/admin/emulations/${emuOpen}`);
    } catch {
      /* limpieza best-effort */
    }
  }

  console.log('# P-17 · Matriz de autorización (15 acciones × 3 roles = 45 celdas)');
  console.log(`run=${runId} base=${process.env.BASE_URL || 'http://localhost:8080'} fechaLocal=${today} (${TZ})`);
  console.log('');
  for (const r of results) {
    console.log(
      `A${r.id} · ${r.role} · ${r.expected} · ${r.pass ? 'PASS' : 'FAIL'}   # ${r.action}`,
    );
    if (!r.pass) console.log(`    ↳ ${r.error}`);
  }
  console.log('');
  console.log('# Extras (rol por equipo / cross-team / lecturas de apoyo)');
  for (const e of extras) {
    console.log(`EXTRA · ${e.name} · ${e.pass ? 'PASS' : 'FAIL'}`);
    if (!e.pass) console.log(`    ↳ ${e.error}`);
  }

  const permitidas = results.filter((r) => r.expected === 'permitida').length;
  const denegadas = results.filter((r) => r.expected === 'denegada').length;
  const passed = results.filter((r) => r.pass).length;
  const failed = results.length - passed;
  const extrasFailed = extras.filter((e) => !e.pass).length;

  console.log('');
  console.log(
    `Resumen matriz: ${passed}/${results.length} PASS (${failed} FAIL) · definición: ${permitidas} permitidas / ${denegadas} denegadas`,
  );
  console.log(`Resumen extras: ${extras.length - extrasFailed}/${extras.length} PASS (${extrasFailed} FAIL)`);
  if (permitidas !== 21 || denegadas !== 24 || results.length !== 45) {
    console.log('ERROR: la definición de celdas no cumple 45 = 21 permitidas + 24 denegadas');
    process.exit(2);
  }
  const ok = failed === 0 && extrasFailed === 0;
  console.log(ok ? 'RESULTADO: PASS' : 'RESULTADO: FAIL');
  process.exit(ok ? 0 : 1);
}

// Evita fechas pasadas accidentales en probes que no deben validar negocio (solo permiso).
function tomorrowGuard() {
  return shiftDate(today, 11);
}

main().catch((e) => {
  console.error('ERROR FATAL en setup/ejecución:', e && e.stack ? e.stack : e);
  process.exit(2);
});
