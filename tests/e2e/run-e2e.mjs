// P-17 · E2E UI real (Chrome headless por CDP, WebSocket nativo de Node 22+, sin dependencias npm).
// Flujo: login lead → tablero → crear tarjeta → mover a In Progress → bloquear con motivo →
// desbloquear → logout → login member → sólo sus tarjetas.
// Datos propios con sufijo único; no toca Equipo Demo ni cuentas demo.
// Uso: node tests/e2e/run-e2e.mjs   (CHROME_PATH opcional; BASE_URL opcional)

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';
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

const BASE = process.env.BASE_URL || 'http://localhost:8080';
const runId = makeRunId('e2e');
const TZ = 'America/Mexico_City';
const today = localDate(TZ);
const PW = 'P17E2ePassw0rd!';
const LEAD_CARD_TITLE = `E2E lead ${runId}`;
const MEMBER_CARD_TITLE = `E2E member ${runId}`;
const BLOCK_REASON = 'Bloqueo E2E con motivo obligatorio';

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const chromePath = CHROME_CANDIDATES.find((p) => existsSync(p));

const checks = [];
function check(name, cond, detail = '') {
  checks.push({ name, pass: !!cond, detail });
  console.log(`${cond ? 'PASS' : 'FAIL'} · ${name}${detail ? ` — ${detail}` : ''}`);
  if (!cond) throw new Error(`${name}${detail ? `: ${detail}` : ''}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.seq = 0;
    this.pending = new Map();
    ws.addEventListener('message', (ev) => {
      let msg;
      try {
        msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
      } catch {
        return;
      }
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`CDP ${msg.error.message}`));
        else resolve(msg.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) {
      const d = res.exceptionDetails.exception?.description || res.exceptionDetails.text;
      throw new Error(`eval falló: ${d}`);
    }
    return res.result?.value;
  }
  async waitFor(expression, label, timeoutMs = 12000) {
    const start = Date.now();
    let last;
    while (Date.now() - start < timeoutMs) {
      try {
        last = await this.eval(expression);
        if (last) return last;
      } catch (e) {
        last = e.message;
      }
      await sleep(150);
    }
    throw new Error(`timeout esperando: ${label} (último=${JSON.stringify(last)})`);
  }
  async navigate(url) {
    await this.send('Page.navigate', { url });
  }
  async setInput(selector, value) {
    const ok = await this.eval(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    if (!ok) throw new Error(`no encontré input ${selector}`);
  }
  async clickButton(text, { exact = true } = {}) {
    const ok = await this.eval(`(() => {
      const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
      const target = ${JSON.stringify(text)};
      const btns = [...document.querySelectorAll('button')].filter((b) => !b.disabled && b.offsetParent !== null);
      let b = btns.find((x) => norm(x.textContent) === target);
      if (!b && ${exact ? 'false' : 'true'}) b = btns.find((x) => norm(x.textContent).includes(target));
      if (!b) return false;
      b.click();
      return true;
    })()`);
    if (!ok) throw new Error(`no encontré botón visible "${text}"`);
  }
  async clickCard(title) {
    const ok = await this.eval(`(() => {
      const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
      const btns = [...document.querySelectorAll('.card__open')];
      const b = btns.find((x) => norm(x.textContent) === ${JSON.stringify(title)});
      if (!b) return false;
      b.click();
      return true;
    })()`);
    if (!ok) throw new Error(`no encontré tarjeta "${title}" en el board`);
  }
}

function columnHasCard(colKey, title) {
  return `(() => {
    const h = document.querySelector('#column-${colKey}');
    if (!h) return false;
    const sec = h.closest('section');
    return !!sec && [...sec.querySelectorAll('.card__open')].some((b) => b.textContent.replace(/\\s+/g, ' ').trim() === ${JSON.stringify(title)});
  })()`;
}

async function main() {
  const t0 = Date.now();
  console.log('# P-17 · E2E UI (Chrome headless + CDP)');
  console.log(`run=${runId} base=${BASE} fechaLocal=${today} (${TZ})`);
  if (!chromePath) throw new Error('Chrome no encontrado; defina CHROME_PATH');
  console.log(`chrome=${chromePath}`);
  console.log('');

  // --- Sitio comunitario estático (/sitio/) ---
  const sitioRes = await fetch(`${BASE}/sitio/`);
  const sitioHtml = await sitioRes.text();
  check(
    'sitio comunitario /sitio/ → HTTP 200 con título, tagline, URL de descarga v1.1.0 y configuración inicial guiada',
    sitioRes.status === 200
      && sitioHtml.includes('Relevo — Tablero de equipo')
      && sitioHtml.includes('El trabajo cambia de manos; el registro queda.')
      && sitioHtml.includes('https://github.com/Magh97/Relevo/archive/refs/tags/v1.1.0.zip')
      && sitioHtml.includes('configuración inicial guiada')
      && !sitioHtml.includes('v1.0.0'),
    `HTTP ${sitioRes.status}`,
  );

  // --- Setup por API: equipo + lead + member + sprint activo + tarjeta del member ---
  const admin = new ApiClient();
  await admin.login(ADMIN_EMAIL, ADMIN_PASSWORD);
  const team = await admin.post('/api/admin/teams', { name: `P17 E2E ${runId}`, timezone: TZ });
  expectStatus(team, 201, 'crear equipo E2E');
  const teamId = team.json.id;

  const mkUser = async (key) => {
    const email = `p17.e2e.${key}.${runId}@example.com`;
    const r = await admin.post('/api/admin/users', { email, password: PW });
    expectStatus(r, 201, `crear ${key}`);
    const c = new ApiClient();
    await c.login(email, PW);
    return { id: r.json.id, email, client: c };
  };
  const lead = await mkUser('lead');
  const member = await mkUser('member');
  expectStatus(await admin.post(`/api/admin/teams/${teamId}/leads`, { userId: lead.id, kind: 'principal' }), 200, 'lead principal');

  const addMember = async (inviter, target) => {
    const inv = await inviter.client.post(`/api/teams/${teamId}/invitations`, { email: target.email });
    expectStatus(inv, 201, 'invitar');
    const token = inv.json.inviteUrl.split('/').pop();
    expectStatus(await target.client.post(`/api/invitations/${token}/accept`, {}), 200, 'aceptar invitación');
  };
  await addMember(lead, member);

  const sprint = await lead.client.post(`/api/teams/${teamId}/sprints`, {
    startOn: shiftDate(today, -2),
    endOn: shiftDate(today, 10),
  });
  expectStatus(sprint, 201, 'crear sprint activo E2E');
  const memberCard = await member.client.post(`/api/teams/${teamId}/cards`, { title: MEMBER_CARD_TITLE });
  expectStatus(memberCard, 201, 'member crea su tarjeta');
  console.log(`OK setup API: team=${teamId} lead=${lead.email} member=${member.email}`);

  // --- Chrome headless + CDP ---
  const port = await freePort();
  const userDataDir = mkdtempSync(join(tmpdir(), 'p17-e2e-'));
  const proc = spawn(
    chromePath,
    [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      '--disable-extensions',
      '--window-size=1280,800',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

  let ws;
  try {
    let pageTarget = null;
    for (let i = 0; i < 80 && !pageTarget; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        pageTarget = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      } catch {
        /* aún arrancando */
      }
      if (!pageTarget) await sleep(150);
    }
    if (!pageTarget) throw new Error('Chrome no expuso target CDP');

    ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', () => reject(new Error('WebSocket CDP falló')), { once: true });
    });
    const cdp = new Cdp(ws);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.navigate(`${BASE}/login`);

    const login = async (email) => {
      await cdp.waitFor(`!!document.querySelector('#login-email') && !!document.querySelector('#login-password')`, 'formulario de login');
      await cdp.setInput('#login-email', email);
      await cdp.setInput('#login-password', PW);
      await cdp.clickButton('Iniciar sesión');
      await cdp.waitFor(`!!document.querySelector('.board') && document.body.textContent.includes('Nueva tarjeta')`, `tablero cargado para ${email}`, 15000);
    };

    // --- 1) Login lead → tablero ---
    await login(lead.email);
    const leadRoleTag = await cdp.eval(`document.body.textContent.includes('Todas las tarjetas del equipo')`);
    const leadSeesMemberCard = await cdp.eval(`document.body.textContent.includes(${JSON.stringify(MEMBER_CARD_TITLE)})`);
    check('login lead → tablero con rol lead y ve la tarjeta del member', !!leadRoleTag && !!leadSeesMemberCard);

    // --- 2) Crear tarjeta ---
    await cdp.clickButton('Nueva tarjeta');
    await cdp.waitFor(`!!document.querySelector('#card-title')`, 'modal Nueva tarjeta');
    await cdp.setInput('#card-title', LEAD_CARD_TITLE);
    await cdp.clickButton('Crear tarjeta');
    await cdp.waitFor(columnHasCard('todo', LEAD_CARD_TITLE), 'tarjeta creada en To-do');
    check('crear tarjeta desde UI: aparece en To-do', true);

    // --- 3) Mover a In Progress (detalle → Mover a…) ---
    await cdp.clickCard(LEAD_CARD_TITLE);
    await cdp.waitFor(`document.body.textContent.includes('Detalle de tarjeta')`, 'detalle de tarjeta');
    await cdp.clickButton('Mover a…');
    await cdp.waitFor(`!!document.querySelector('#move-title')`, 'diálogo Mover tarjeta');
    await cdp.clickButton('Mover a In Progress');
    await cdp.waitFor(columnHasCard('in_progress', LEAD_CARD_TITLE), 'tarjeta en In Progress');
    check('mover tarjeta To-do → In Progress desde UI', true);

    // --- 4) Bloquear con motivo ---
    await cdp.clickCard(LEAD_CARD_TITLE);
    await cdp.waitFor(`document.body.textContent.includes('Detalle de tarjeta')`, 'detalle tras mover');
    await cdp.clickButton('Bloquear tarjeta');
    await cdp.waitFor(`!!document.querySelector('#move-reason')`, 'campo motivo de bloqueo');
    await cdp.setInput('#move-reason', BLOCK_REASON);
    await cdp.clickButton('Confirmar bloqueo');
    await cdp.waitFor(
      `(() => {
        const h = document.querySelector('#column-blocked');
        if (!h) return false;
        const sec = h.closest('section');
        return !!sec && sec.textContent.includes(${JSON.stringify(LEAD_CARD_TITLE)}) && sec.textContent.includes(${JSON.stringify(BLOCK_REASON)});
      })()`,
      'tarjeta en Blocked con motivo visible',
    );
    check('bloquear tarjeta con motivo desde UI: aparece en Blocked con el motivo', true);

    // --- 5) Desbloquear (solo al origen In Progress) ---
    await cdp.clickCard(LEAD_CARD_TITLE);
    await cdp.waitFor(`document.body.textContent.includes('Detalle de tarjeta')`, 'detalle de bloqueada');
    const unblockLabel = await cdp.eval(`(() => {
      const b = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').includes('Desbloquear'));
      return b ? b.textContent.replace(/\\s+/g, ' ').trim() : null;
    })()`);
    check('detalle de tarjeta bloqueada ofrece «Desbloquear → In Progress»', unblockLabel === 'Desbloquear → In Progress', `botón=${unblockLabel}`);
    await cdp.clickButton('Desbloquear → In Progress');
    await cdp.waitFor(columnHasCard('in_progress', LEAD_CARD_TITLE), 'tarjeta desbloqueada en In Progress');
    const stillBlocked = await cdp.eval(columnHasCard('blocked', LEAD_CARD_TITLE));
    check('desbloquear desde UI: vuelve a In Progress y sale de Blocked', !stillBlocked);

    // --- 6) Logout ---
    await cdp.eval(`document.querySelector('button[aria-haspopup="menu"]').click()`);
    await cdp.waitFor(`(() => { const m = document.querySelector('[role="menu"]'); return !!m && !m.hidden; })()`, 'menú de usuario abierto');
    await cdp.clickButton('Cerrar sesión', { exact: false });
    await cdp.waitFor(`!!document.querySelector('#login-email')`, 'pantalla de login tras logout');
    check('logout desde menú de usuario → vuelve a /login', true);

    // --- 7) Login member → sólo sus tarjetas ---
    await login(member.email);
    const bodyText = await cdp.eval(`document.body.innerText`);
    const memberTag = await cdp.eval(`document.body.textContent.includes('Sólo sus tarjetas')`);
    check('login member → tablero con etiqueta «Sólo sus tarjetas»', !!memberTag);
    check('member ve su propia tarjeta', bodyText.includes(MEMBER_CARD_TITLE));
    check('member NO ve la tarjeta del lead (ni contadores ajenos)', !bodyText.includes(LEAD_CARD_TITLE));
  } finally {
    try {
      if (ws) ws.close();
    } catch {
      /* ignore */
    }
    try {
      if (process.platform === 'win32') {
        spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
      } else {
        proc.kill('SIGKILL');
      }
    } catch {
      /* ignore */
    }
    await sleep(400);
    try {
      rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      /* perfil temporal puede quedar bloqueado un instante; es carpeta temporal del SO */
    }
  }

  const total = Date.now() - t0;
  console.log('');
  console.log(`Resumen E2E: ${checks.length}/${checks.length} PASS · total=${(total / 1000).toFixed(1)}s`);
  console.log('RESULTADO: PASS');
}

main().catch((e) => {
  console.error('');
  console.error('FALLO E2E:', e && e.message ? e.message : e);
  process.exit(1);
});
