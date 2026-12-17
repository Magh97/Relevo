// P-19: sondas API puntuales para complementar la evidencia de la checklist §6
// (validación endOn pasado 422, conflicto de programado 409, sin borrado de categorías, última escritura gana).
import { ApiClient, ADMIN_EMAIL, ADMIN_PASSWORD, makeRunId, localDate, shiftDate } from '../lib/api.mjs';

const BASE = process.env.BASE_URL || 'http://localhost:8080';
const TZ = 'America/Mexico_City';
const today = localDate(TZ);
const runId = makeRunId('probe');
const PW = 'Probe-Password-2026!';
const checks = [];
function check(name, cond, detail = '') {
  checks.push(!!cond);
  console.log(`${cond ? 'PASS' : 'FAIL'} · ${name}${detail ? ` — ${detail}` : ''}`);
}

const admin = new ApiClient();
await admin.login(ADMIN_EMAIL, ADMIN_PASSWORD);

const team = await admin.post('/api/admin/teams', { name: `P19 Probe ${runId}`, timezone: TZ });
if (team.status !== 201) throw new Error(`crear equipo: ${team.status} ${team.text}`);
const teamId = team.json.id;
const leadEmail = `p19.probe.lead.${runId}@example.com`;
const user = await admin.post('/api/admin/users', { email: leadEmail, password: PW });
if (user.status !== 201) throw new Error(`crear lead: ${user.status} ${user.text}`);
const leadId = user.json.id;
const assign = await admin.post(`/api/admin/teams/${teamId}/leads`, { userId: leadId, kind: 'principal' });
check('admin crea equipo y le asigna lead principal', assign.status === 200, `HTTP ${assign.status}`);

const lead = new ApiClient();
await lead.login(leadEmail, PW);

const s1 = await lead.post(`/api/teams/${teamId}/sprints`, { startOn: shiftDate(today, -10), endOn: shiftDate(today, 10) });
check('lead crea sprint activo con fechas (201 active)', s1.status === 201 && s1.json.state === 'active', `HTTP ${s1.status} state=${s1.json?.state}`);
const s2 = await lead.post(`/api/teams/${teamId}/sprints`, { startOn: shiftDate(today, 11), endOn: shiftDate(today, 20) });
check('lead programa segundo sprint con fechas (201 scheduled)', s2.status === 201 && s2.json.state === 'scheduled', `HTTP ${s2.status} state=${s2.json?.state}`);
const s3 = await lead.post(`/api/teams/${teamId}/sprints`, { startOn: shiftDate(today, 21), endOn: shiftDate(today, 30) });
check('tercer sprint mientras hay programado → 409 SPRINT_ALREADY_SCHEDULED', s3.status === 409 && s3.code === 'SPRINT_ALREADY_SCHEDULED', `HTTP ${s3.status} ${s3.code}`);
const past = await lead.post(`/api/teams/${teamId}/sprints`, { startOn: shiftDate(today, -5), endOn: shiftDate(today, -1) });
check('POST sprint con endOn pasado (ayer local) → 422 SPRINT_END_IN_PAST', past.status === 422 && past.code === 'SPRINT_END_IN_PAST', `HTTP ${past.status} ${past.code}`);
const inv = await lead.post(`/api/teams/${teamId}/sprints`, { startOn: shiftDate(today, 11), endOn: shiftDate(today, 5) });
check('POST sprint con fechas invertidas → 422 VALIDATION_ERROR', inv.status === 422 && inv.code === 'VALIDATION_ERROR', `HTTP ${inv.status} ${inv.code}`);

// Categoría en uso: no existe borrado (solo desactivar/renombrar)
const cat = await lead.post(`/api/teams/${teamId}/categories`, { name: `P19 Cat ${runId}` });
check('lead crea categoría propia (201)', cat.status === 201, `HTTP ${cat.status}`);
const delCat = await lead.del(`/api/teams/${teamId}/categories/${cat.json.id}`);
check('no hay borrado de categoría en uso (DELETE categoría no permitido)', [404, 405].includes(delCat.status), `HTTP ${delCat.status} ${delCat.code || ''}`);

// Tarjeta: categoría opcional, última escritura gana
const card = await lead.post(`/api/teams/${teamId}/cards`, { title: `P19 Probe Card ${runId}` });
check('tarjeta sin categoría (opcional) se crea (201)', card.status === 201 && !card.json.categoryId, `HTTP ${card.status}`);
const cardId = card.json.id;
const p1 = await lead.patch(`/api/cards/${cardId}`, { title: `P19 Probe A ${runId}` });
const p2 = await lead.patch(`/api/cards/${cardId}`, { title: `P19 Probe B ${runId}` });
const got = await lead.get(`/api/cards/${cardId}`);
check('última escritura gana (PATCH A → PATCH B → GET B)', p1.status === 200 && p2.status === 200 && got.status === 200 && got.json.title === `P19 Probe B ${runId}`, `title=${got.json?.title}`);
const catRes = await lead.patch(`/api/cards/${cardId}`, { categoryId: cat.json.id });
const catBad = await lead.patch(`/api/cards/${cardId}`, { categoryId: '00000000-0000-4000-8000-ffffffffffff' });
check('tarjeta admite una categoría y rechaza categoría ajena/inexistente', catRes.status === 200 && [404, 422].includes(catBad.status), `ok=${catRes.status} bad=${catBad.status}`);

const failed = checks.filter((c) => !c).length;
console.log(`Resumen probe: ${checks.length - failed}/${checks.length} PASS`);
console.log(`RESULTADO: ${failed === 0 ? 'PASS' : 'FAIL'}`);
if (failed > 0) process.exitCode = 1;
