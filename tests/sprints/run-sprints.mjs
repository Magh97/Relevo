// P-17 · Reglas de sprint con reloj real (job de autocierre cada AUTOCLOSE_INTERVAL_SECONDS=30).
// Cubre: activo con fechas → programado → PATCH activo a ayer → tick cierra y activa programado
// (startOn = hoy local del equipo) → cierre manual sin programado crea temporal (origin system,
// endOn/endsAt null) → PATCH temporal a ayer → tick lo cierra y crea otro temporal → arrastre de
// tarjetas (completed queda en el cerrado; blocked pasa conservando columna/motivo/origen; movedCards).
// El borde exacto 23:59 local con reloj simulado lo cubren los 132 tests .NET (api.Tests).
// Uso: node tests/sprints/run-sprints.mjs      (exit code != 0 si algo falla)

import {
  ApiClient,
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  makeRunId,
  localDate,
  shiftDate,
  sleep,
  expectStatus,
  expect,
} from '../lib/api.mjs';

const BASE = process.env.BASE_URL || 'http://localhost:8080';
const runId = makeRunId('sprints');
const TZ = 'America/Mexico_City';
const today = localDate(TZ);
const yesterday = shiftDate(today, -1);
const s1Start = shiftDate(today, -10);
const s1End = shiftDate(today, 10);
const s2Start = shiftDate(today, 11);
const s2End = shiftDate(today, 20);
const PW = 'P17SprintPass1!';
const TICK_TIMEOUT_MS = 75_000;
const TICK_INTERVAL_SECONDS = Number(process.env.AUTOCLOSE_INTERVAL_SECONDS || 30);

const checks = [];
function check(name, cond, detail = '') {
  checks.push({ name, pass: !!cond, detail });
  console.log(`${cond ? 'PASS' : 'FAIL'} · ${name}${detail ? ` — ${detail}` : ''}`);
  if (!cond) throw new Error(`${name}${detail ? `: ${detail}` : ''}`);
}

function expectedEndsAt(endOn) {
  // endsAt = 00:00 del día siguiente a endOn en la zona del equipo (America/Mexico_City = UTC-6 en diciembre).
  return Date.parse(`${shiftDate(endOn, 1)}T06:00:00Z`);
}

function checkEndsAt(label, endsAt, endOn) {
  const expected = expectedEndsAt(endOn);
  const actual = Date.parse(endsAt);
  expect(endsAt && endsAt.includes('-06:00'), `${label}: endsAt sin offset nativo -06:00 (${endsAt})`);
  expect(actual === expected, `${label}: endsAt=${endsAt} no equivale a 00:00 del día siguiente local (${new Date(expected).toISOString()})`);
}

async function getSprints(lead, teamId) {
  const r = await lead.get(`/api/teams/${teamId}/sprints`);
  expectStatus(r, 200, 'GET sprints');
  return r.json;
}

async function waitForState(lead, teamId, sprintId, expectedState, label) {
  const start = Date.now();
  let last = 'desconocido';
  while (Date.now() - start < TICK_TIMEOUT_MS) {
    const list = await getSprints(lead, teamId);
    const s = list.find((x) => x.id === sprintId);
    last = s ? s.state : 'missing';
    if (last === expectedState) return Date.now() - start;
    await sleep(1500);
  }
  throw new Error(`timeout ${TICK_TIMEOUT_MS / 1000}s esperando ${label} ${sprintId} → ${expectedState} (actual ${last})`);
}

async function main() {
  const t0 = Date.now();
  console.log('# P-17 · Reglas de sprint (job de autocierre real)');
  console.log(`run=${runId} base=${BASE} fechaLocal=${today} (${TZ}) intervaloJob=${TICK_INTERVAL_SECONDS}s`);
  console.log('');

  const admin = new ApiClient();
  await admin.login(ADMIN_EMAIL, ADMIN_PASSWORD);

  // --- Setup: equipo nuevo + lead principal ---
  const teamRes = await admin.post('/api/admin/teams', { name: `P17 Sprint ${runId}`, timezone: TZ });
  expectStatus(teamRes, 201, 'crear equipo');
  const teamId = teamRes.json.id;

  const leadEmail = `p17.sprints.lead.${runId}@example.com`;
  const userRes = await admin.post('/api/admin/users', { email: leadEmail, password: PW });
  expectStatus(userRes, 201, 'crear lead');
  const leadId = userRes.json.id;
  const assign = await admin.post(`/api/admin/teams/${teamId}/leads`, { userId: leadId, kind: 'principal' });
  expectStatus(assign, 200, 'asignar lead principal');

  const lead = new ApiClient();
  const leadMe = await lead.login(leadEmail, PW);
  expect(leadMe.id === leadId, 'login lead devolvió otro id');
  console.log(`OK setup: team=${teamId} lead=${leadId}`);

  // --- 1) Sprint activo con endOn futuro y siguiente programado ---
  const s1Res = await lead.post(`/api/teams/${teamId}/sprints`, { startOn: s1Start, endOn: s1End });
  expectStatus(s1Res, 201, 'crear sprint activo');
  const s1 = s1Res.json;
  check(
    'sprint 1 nace activo, origin=lead, number=1 y endsAt = 00:00 del día siguiente local',
    s1.state === 'active' && s1.origin === 'lead' && s1.number === 1 && s1.startOn === s1Start && s1.endOn === s1End && !!s1.startedAt,
    `state=${s1.state} origin=${s1.origin} endsAt=${s1.endsAt}`,
  );
  checkEndsAt('sprint 1', s1.endsAt, s1End);

  const s2Res = await lead.post(`/api/teams/${teamId}/sprints`, { startOn: s2Start, endOn: s2End });
  expectStatus(s2Res, 201, 'programar sprint 2');
  const s2 = s2Res.json;
  check(
    'sprint 2 nace programado (scheduled) con fechas propias',
    s2.state === 'scheduled' && s2.origin === 'lead' && s2.number === 2 && s2.startOn === s2Start && s2.endOn === s2End && s2.startedAt === null,
    `state=${s2.state} number=${s2.number}`,
  );
  checkEndsAt('sprint 2', s2.endsAt, s2End);

  // --- 2) Tarjetas en el activo: una completed y una blocked (motivo + previousColumn) ---
  const mkCard = async (title) => {
    const r = await lead.post(`/api/teams/${teamId}/cards`, { title });
    expectStatus(r, 201, `crear tarjeta "${title}"`);
    return r.json;
  };
  const cardDone = await mkCard(`P17 completada ${runId}`);
  const cardBlocked = await mkCard(`P17 bloqueada ${runId}`);

  const mvDone = await lead.post(`/api/cards/${cardDone.id}/move`, { column: 'completed' });
  expectStatus(mvDone, 200, 'mover completada');
  check('tarjeta completed queda en columna completed', mvDone.json.column === 'completed', `column=${mvDone.json.column}`);

  const reason = 'Esperando dependencia externa';
  const mvBlocked = await lead.post(`/api/cards/${cardBlocked.id}/move`, { column: 'blocked', reason });
  expectStatus(mvBlocked, 200, 'bloquear tarjeta');
  check(
    'tarjeta blocked con motivo y columna de origen todo',
    mvBlocked.json.column === 'blocked' && mvBlocked.json.blockedReason === reason && mvBlocked.json.previousColumn === 'todo',
    `column=${mvBlocked.json.column} reason=${mvBlocked.json.blockedReason} prev=${mvBlocked.json.previousColumn}`,
  );

  // --- 3) PATCH del activo con endOn=ayer → tick del job ---
  const patch1 = await lead.patch(`/api/teams/${teamId}/sprints/${s1.id}`, { endOn: yesterday });
  expectStatus(patch1, 200, 'PATCH sprint 1 endOn=ayer');
  check(
    'PATCH sprint 1 a endOn=ayer recalcula endsAt y mantiene estado activo hasta el tick',
    patch1.json.state === 'active' && patch1.json.endOn === yesterday,
    `state=${patch1.json.state} endsAt=${patch1.json.endsAt}`,
  );
  checkEndsAt('PATCH sprint 1', patch1.json.endsAt, yesterday);

  const tick1Ms = await waitForState(lead, teamId, s1.id, 'closed', 'sprint 1');
  console.log(`INFO tick 1 detectado en ${(tick1Ms / 1000).toFixed(1)}s`);

  const after1 = await getSprints(lead, teamId);
  const s1After = after1.find((x) => x.id === s1.id);
  const s2After = after1.find((x) => x.id === s2.id);
  check(
    'tick 1: sprint 1 queda closed, closedBy=null (job), closedAt no nulo',
    s1After.state === 'closed' && s1After.closedBy === null && !!s1After.closedAt,
    `state=${s1After.state} closedBy=${s1After.closedBy} closedAt=${s1After.closedAt}`,
  );
  check(
    'tick 1: sprint 2 (programado) pasa a active con startOn = hoy local del equipo y endOn intacto',
    s2After.state === 'active' && s2After.startOn === today && s2After.endOn === s2End && !!s2After.startedAt,
    `state=${s2After.state} startOn=${s2After.startOn} (hoy local ${today}) endOn=${s2After.endOn}`,
  );
  check('tick 1: hay exactamente 1 activo y ningún programado', after1.filter((x) => x.state === 'active').length === 1 && after1.filter((x) => x.state === 'scheduled').length === 0);

  const board1 = await lead.get(`/api/teams/${teamId}/board`);
  expectStatus(board1, 200, 'GET board tras tick 1');
  const b1Blocked = board1.json.cards.find((c) => c.id === cardBlocked.id);
  check('tick 1: board apunta al sprint 2 activo', board1.json.sprint && board1.json.sprint.id === s2.id);
  check(
    'arrastre tick 1: blocked pasa al nuevo sprint conservando columna, motivo y previousColumn',
    !!b1Blocked && b1Blocked.column === 'blocked' && b1Blocked.blockedReason === reason && b1Blocked.previousColumn === 'todo',
    b1Blocked ? `column=${b1Blocked.column} prev=${b1Blocked.previousColumn}` : 'no está en el board',
  );
  check(
    'arrastre tick 1: completed NO pasa al activo (solo queda la blocked → movedCards=1)',
    board1.json.cards.length === 1 && !board1.json.cards.some((c) => c.id === cardDone.id),
    `cards en activo=${board1.json.cards.length}`,
  );

  const s1Detail = await lead.get(`/api/teams/${teamId}/sprints/${s1.id}`);
  expectStatus(s1Detail, 200, 'GET sprint 1 cerrado');
  check(
    'cerrado sprint 1 conserva solo la tarjeta completed (histórico de lectura)',
    s1Detail.json.sprint.state === 'closed' && s1Detail.json.cards.length === 1 && s1Detail.json.cards[0].id === cardDone.id && s1Detail.json.cards[0].column === 'completed',
    `cards=${s1Detail.json.cards.map((c) => c.column).join(',')}`,
  );

  const auditCards1 = await admin.get(`/api/audit?entity=card&teamId=${teamId}&pageSize=200`);
  expectStatus(auditCards1, 200, 'GET audit cards');
  const moved1 = auditCards1.json.items.filter(
    (e) => e.entityId === cardBlocked.id && e.action === 'update' && e.actorKind === 'system' && e.before && e.before.sprintId === s1.id && e.after && e.after.sprintId === s2.id,
  );
  const doneMoved = auditCards1.json.items.filter(
    (e) => e.entityId === cardDone.id && e.action === 'update' && e.actorKind === 'system',
  );
  check(
    'movedCards tick 1 = 1 (auditoría: 1 fila system card blocked s1→s2; 0 para completed)',
    moved1.length === 1 && doneMoved.length === 0,
    `blocked system moves=${moved1.length} done=${doneMoved.length}`,
  );
  check('auditoría tick 1: actor system sin usuario (actorUserId null)', moved1[0].actorUserId === null && moved1[0].actorEmail === null);

  // --- 4) Cierre manual sin programado → sprint temporal origin=system ---
  const closeRes = await lead.post(`/api/teams/${teamId}/sprints/${s2.id}/close`, {});
  expectStatus(closeRes, 200, 'POST close sprint 2');
  const closed2 = closeRes.json.closed;
  const t3 = closeRes.json.active;
  check(
    'cierre manual: sprint 2 closed con closedBy=lead',
    closed2.id === s2.id && closed2.state === 'closed' && closed2.closedBy === leadId && !!closed2.closedAt,
    `closedBy=${closed2.closedBy}`,
  );
  check(
    'cierre manual sin programado crea temporal: number=3, origin=system, active, endOn/endsAt null, startOn=hoy local',
    t3.number === 3 && t3.origin === 'system' && t3.state === 'active' && t3.endOn === null && t3.endsAt === null && t3.startOn === today && !!t3.startedAt && t3.closedAt === null,
    `number=${t3.number} origin=${t3.origin} state=${t3.state} endOn=${t3.endOn} endsAt=${t3.endsAt} startOn=${t3.startOn}`,
  );
  check('cierre manual: movedCards=1 (solo la blocked)', closeRes.json.movedCards === 1, `movedCards=${closeRes.json.movedCards}`);

  const board2 = await lead.get(`/api/teams/${teamId}/board`);
  expectStatus(board2, 200, 'GET board tras cierre manual');
  const b2Blocked = board2.json.cards.find((c) => c.id === cardBlocked.id);
  check(
    'arrastre cierre manual: blocked pasa al temporal 3 conservando columna, motivo y previousColumn',
    board2.json.sprint.id === t3.id && !!b2Blocked && b2Blocked.column === 'blocked' && b2Blocked.blockedReason === reason && b2Blocked.previousColumn === 'todo',
    b2Blocked ? `sprint=${board2.json.sprint.number} column=${b2Blocked.column}` : 'no está en el board',
  );
  const s2Detail = await lead.get(`/api/teams/${teamId}/sprints/${s2.id}`);
  expectStatus(s2Detail, 200, 'GET sprint 2 cerrado');
  check('sprint 2 cerrado queda sin tarjetas (la blocked se arrastró)', s2Detail.json.cards.length === 0, `cards=${s2Detail.json.cards.length}`);

  // --- 5) PATCH del temporal con endOn=ayer → siguiente tick lo cierra y crea otro temporal ---
  const patchTemp = await lead.patch(`/api/teams/${teamId}/sprints/${t3.id}`, { endOn: yesterday });
  expectStatus(patchTemp, 200, 'PATCH temporal endOn=ayer');
  check(
    'PATCH temporal a endOn=ayer fija endsAt y ajusta startOn=endOn (AD-23)',
    patchTemp.json.endOn === yesterday && patchTemp.json.startOn === yesterday && !!patchTemp.json.endsAt,
    `startOn=${patchTemp.json.startOn} endOn=${patchTemp.json.endOn} endsAt=${patchTemp.json.endsAt}`,
  );
  checkEndsAt('PATCH temporal', patchTemp.json.endsAt, yesterday);

  const tick2Ms = await waitForState(lead, teamId, t3.id, 'closed', 'temporal 3');
  console.log(`INFO tick 2 detectado en ${(tick2Ms / 1000).toFixed(1)}s`);

  const after2 = await getSprints(lead, teamId);
  const t3After = after2.find((x) => x.id === t3.id);
  const t4 = after2.find((x) => x.state === 'active');
  check(
    'tick 2: temporal 3 queda closed con closedBy=null (job)',
    t3After.state === 'closed' && t3After.closedBy === null && !!t3After.closedAt,
    `state=${t3After.state} closedBy=${t3After.closedBy}`,
  );
  check(
    'tick 2: se crea temporal 4 active, origin=system, sin fechas, startOn=hoy local',
    !!t4 && t4.number === 4 && t4.origin === 'system' && t4.state === 'active' && t4.endOn === null && t4.endsAt === null && t4.startOn === today && !!t4.startedAt,
    t4 ? `number=${t4.number} origin=${t4.origin} startOn=${t4.startOn} endOn=${t4.endOn} endsAt=${t4.endsAt}` : 'sin activo',
  );

  const board3 = await lead.get(`/api/teams/${teamId}/board`);
  expectStatus(board3, 200, 'GET board tras tick 2');
  const b3Blocked = board3.json.cards.find((c) => c.id === cardBlocked.id);
  check(
    'arrastre tick 2: blocked sigue bloqueada en el temporal 4 con motivo y previousColumn',
    board3.json.sprint.id === t4.id && board3.json.cards.length === 1 && !!b3Blocked && b3Blocked.column === 'blocked' && b3Blocked.blockedReason === reason && b3Blocked.previousColumn === 'todo',
    b3Blocked ? `column=${b3Blocked.column} reason=${b3Blocked.blockedReason}` : 'no está en el board',
  );

  const auditCards2 = await admin.get(`/api/audit?entity=card&teamId=${teamId}&pageSize=200`);
  expectStatus(auditCards2, 200, 'GET audit cards tras tick 2');
  const moved2 = auditCards2.json.items.filter(
    (e) => e.entityId === cardBlocked.id && e.action === 'update' && e.actorKind === 'system' && e.before && e.before.sprintId === t3.id && e.after && e.after.sprintId === t4.id,
  );
  const totalSystemCardMoves = auditCards2.json.items.filter((e) => e.entityId === cardBlocked.id && e.action === 'update' && e.actorKind === 'system');
  check(
    'movedCards tick 2 = 1 (auditoría: 1 fila system card temporal3→temporal4; total 2 arrastres)',
    moved2.length === 1 && totalSystemCardMoves.length === 2,
    `tick2=${moved2.length} total=${totalSystemCardMoves.length}`,
  );

  const s1Detail2 = await lead.get(`/api/teams/${teamId}/sprints/${s1.id}`);
  expectStatus(s1Detail2, 200, 'GET sprint 1 histórico final');
  check(
    'la completed sigue en el sprint 1 cerrado tras todos los arrastres',
    s1Detail2.json.cards.length === 1 && s1Detail2.json.cards[0].id === cardDone.id && s1Detail2.json.cards[0].column === 'completed',
  );

  // --- 6) Extra: sprint cerrado es inmutable (PATCH → 409) ---
  const patchClosed = await lead.patch(`/api/teams/${teamId}/sprints/${s1.id}`, { endOn: shiftDate(today, 30) });
  check('sprint cerrado rechaza edición (409)', patchClosed.status === 409, `HTTP ${patchClosed.status} code=${patchClosed.code}`);
  const closeClosed = await lead.post(`/api/teams/${teamId}/sprints/${s1.id}/close`, {});
  check('sprint cerrado rechaza segundo cierre (409)', closeClosed.status === 409, `HTTP ${closeClosed.status} code=${closeClosed.code}`);

  const total = Date.now() - t0;
  console.log('');
  console.log(`Resumen sprints: ${checks.length}/${checks.length} PASS`);
  console.log(
    `Tiempos: tick1=${(tick1Ms / 1000).toFixed(1)}s tick2=${(tick2Ms / 1000).toFixed(1)}s total=${(total / 1000).toFixed(1)}s (espera máx. ${TICK_TIMEOUT_MS / 1000}s por tick)`,
  );
  console.log('Nota: borde exacto 23:59:59.999 local con reloj simulado → cubierto por los 132 tests .NET (api.Tests).');
  console.log('RESULTADO: PASS');
}

main().catch((e) => {
  console.error('');
  console.error(`Resumen sprints: FAIL tras ${checks.filter((c) => c.pass).length} checks PASS`);
  console.error('FALLO:', e && e.message ? e.message : e);
  process.exit(1);
});
