// P-19 · Aceptación de flujos UI P-13..P-16 en Chrome headless por CDP (sin dependencias npm).
// Cubre: login real, invitaciones (nueva/existente/revocada/expirada/inválida), tablero (lead/member,
// bloqueo/desbloqueo/reasignación/polling), lead (sprints/miembros/categorías/solicitudes), admin
// (equipos/cuentas/globales/auditoría/emulación) y layout 900x768 sin scroll horizontal de página.
// Uso: node tests/qa-p19/run-ui-acceptance.mjs   (CHROME_PATH opcional; BASE_URL opcional)
// Datos propios con sufijo único; el stack debe estar arriba en http://localhost:8080.

import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import net from 'node:net';
import {
  ApiClient,
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  makeRunId,
  localDate,
  shiftDate,
} from '../lib/api.mjs';

const BASE = process.env.BASE_URL || 'http://localhost:8080';
const ROOT = resolve(import.meta.dirname, '..', '..');
const runId = makeRunId('p19').replace(/[^a-z0-9-]/gi, '').slice(-10);
const TZ = 'America/Mexico_City';
const TODAY = localDate(TZ);
const PW = 'P19-Password-2026!';
const MEMBER_PW = 'P19-Member-2026!';
const RESET_PW = 'P19-Reset-Pass-2026!';

const teamName = `P19 Equipo ${runId}`;
const leadEmail = `p19.lead.${runId}@example.com`;
const succEmail = `p19.succ.${runId}@example.com`;
const existingEmail = `p19.existing.${runId}@example.com`;
const tempEmail = `p19.temp.${runId}@example.com`;
const newEmail = `p19.new.${runId}@example.com`;
const revokeEmail = `p19.revoke.${runId}@example.com`;
const expiredEmail = `p19.expired.${runId}@example.com`;
const globalCat = `P19Global ${runId}`;
const propiaCat = `P19Propia ${runId}`;
const dupCat = `P19 Dup ${runId}`;
const reqApprove = `P19 Aprobar ${runId}`;
const reqDup = `P19 Dup ${runId}`;
const reqReject = `P19 Rechazar ${runId}`;
const cardA = `P19 Card A ${runId}`;
const cardLeadOnly = `P19 Lead Only ${runId}`;
const cardMember = `P19 Member Card ${runId}`;
const blockReason = `Motivo P19 ${runId}`;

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
  const pass = !!cond;
  checks.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} · ${name}${detail ? ` — ${detail}` : ''}`);
  return pass;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failed = [];
async function phase(name, fn) {
  console.log(`\n## ${name}`);
  try {
    await fn();
  } catch (e) {
    failed.push(`${name}: ${e.message}`);
    check(`${name} (fase abortada)`, false, e.message);
  }
}

function freePort() {
  return new Promise((resolvep, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolvep(port));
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
        const { resolve: res, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`CDP ${msg.error.message}`));
        else res(msg.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.seq;
    return new Promise((res, reject) => {
      this.pending.set(id, { resolve: res, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (res.exceptionDetails) {
      const d = res.exceptionDetails.exception?.description || res.exceptionDetails.text;
      throw new Error(`eval falló: ${d}`);
    }
    return res.result?.value;
  }
  async waitFor(expression, label, timeoutMs = 15000) {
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
  navigate(url) {
    return this.send('Page.navigate', { url });
  }
  async url() {
    return this.eval('location.pathname + location.search');
  }
  async bodyText() {
    return this.eval('document.body.innerText');
  }
  async clearCookies() {
    try {
      await this.send('Network.clearBrowserCookies');
    } catch {
      /* ignore */
    }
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
  async clickButton(text, { exact = true, within = null } = {}) {
    const ok = await this.eval(`(() => {
      const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
      const root = ${within ? `document.querySelector(${JSON.stringify(within)})` : 'document'};
      if (!root) return false;
      const target = ${JSON.stringify(text)};
      const btns = [...root.querySelectorAll('button')].filter((b) => !b.disabled && b.getClientRects().length > 0);
      let b = btns.find((x) => norm(x.textContent) === target);
      if (!b && ${exact ? 'false' : 'true'}) b = btns.find((x) => norm(x.textContent).includes(target));
      if (!b) return false;
      b.click();
      return true;
    })()`);
    if (!ok) throw new Error(`no encontré botón visible "${text}"${within ? ` en ${within}` : ''}`);
  }
  clickDialogButton(text, opts = {}) {
    return this.clickButton(text, { ...opts, within: 'dialog[open]' });
  }
  async clickLink(text) {
    const ok = await this.eval(`(() => {
      const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
      const a = [...document.querySelectorAll('a')].find((x) => x.getClientRects().length > 0 && norm(x.textContent) === ${JSON.stringify(text)});
      if (!a) return false;
      a.click();
      return true;
    })()`);
    if (!ok) throw new Error(`no encontré enlace "${text}"`);
  }
  async clickRowButton(rowText, buttonText, { exact = true } = {}) {
    const ok = await this.eval(`(() => {
      const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
      const rowText = ${JSON.stringify(rowText)};
      const target = ${JSON.stringify(buttonText)};
      const containers = [...document.querySelectorAll('tr, .category-row, .list-row')]
        .filter((el) => norm(el.innerText).includes(rowText));
      containers.sort((a, b) => a.innerText.length - b.innerText.length);
      for (const c of containers) {
        const btns = [...c.querySelectorAll('button')].filter((b) => !b.disabled && b.getClientRects().length > 0);
        let b = btns.find((x) => norm(x.textContent) === target);
        if (!b && ${exact ? 'false' : 'true'}) b = btns.find((x) => norm(x.textContent).includes(target));
        if (b) { b.click(); return true; }
      }
      return false;
    })()`);
    if (!ok) throw new Error(`no encontré botón "${buttonText}" en fila con "${rowText}"`);
  }
  async selectCombo(id, optionText, query = optionText) {
    const ok = await this.eval(`(() => {
      const el = document.getElementById(${JSON.stringify(id)});
      if (!el) return false;
      el.focus();
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, ${JSON.stringify(query)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    if (!ok) throw new Error(`no encontré combobox #${id}`);
    await this.waitFor(`(() => {
      const opts = [...document.querySelectorAll('#${id}-list .combo__option')];
      return opts.some((o) => (o.textContent || '').toLowerCase().includes(${JSON.stringify(optionText.toLowerCase())}));
    })()`, `opción "${optionText}" en #${id}`);
    const picked = await this.eval(`(() => {
      const opts = [...document.querySelectorAll('#${id}-list .combo__option')];
      const o = opts.find((x) => (x.textContent || '').toLowerCase().includes(${JSON.stringify(optionText.toLowerCase())}));
      if (!o) return false;
      o.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      o.click();
      return true;
    })()`);
    if (!picked) throw new Error(`no pude elegir opción "${optionText}" en #${id}`);
    await sleep(100);
  }
  async clickCard(title) {
    const ok = await this.eval(`(() => {
      const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
      const b = [...document.querySelectorAll('.card__open')].find((x) => norm(x.textContent) === ${JSON.stringify(title)});
      if (!b) return false;
      b.click();
      return true;
    })()`);
    if (!ok) throw new Error(`no encontré tarjeta "${title}"`);
  }
  cardColumnHas(colKey, title) {
    return this.eval(`(() => {
      const h = document.querySelector('#column-${colKey}');
      if (!h) return false;
      const sec = h.closest('section');
      return !!sec && [...sec.querySelectorAll('.card__open')].some((b) => b.textContent.replace(/\\s+/g, ' ').trim() === ${JSON.stringify(title)});
    })()`);
  }
  async login(email, password) {
    await this.clearCookies();
    await this.navigate(`${BASE}/login`);
    await this.waitFor(`!!document.querySelector('#login-email') && !!document.querySelector('#login-password')`, 'formulario de login');
    await this.setInput('#login-email', email);
    await this.setInput('#login-password', password);
    await this.clickButton('Iniciar sesión');
    await this.waitFor(`location.pathname !== '/login' && !document.querySelector('#login-email')`, `post-login ${email}`);
  }
  async logout() {
    const hasMenu = await this.eval(`!!document.querySelector('button[aria-haspopup="menu"]')`);
    if (!hasMenu) {
      await this.clearCookies();
      return;
    }
    await this.eval(`document.querySelector('button[aria-haspopup="menu"]').click()`);
    await this.waitFor(`(() => { const m = document.querySelector('[role="menu"]'); return !!m && !m.hidden; })()`, 'menú de usuario');
    await this.clickButton('Cerrar sesión', { exact: false });
    await this.waitFor(`!!document.querySelector('#login-email')`, 'login tras logout');
  }
  async dialogOpen() {
    return this.eval(`!!document.querySelector('dialog[open]')`);
  }
  async waitDialogClosed(label = 'diálogo cerrado') {
    await this.waitFor(`!document.querySelector('dialog[open]')`, label);
  }
  async dialogText() {
    return this.eval(`(document.querySelector('dialog[open]')?.innerText || '')`);
  }
  async waitText(text, label = text) {
    await this.waitFor(`document.body.innerText.includes(${JSON.stringify(text)})`, label, 15000);
  }
  async waitRowText(rowText, expected, label = `${rowText} contiene ${expected}`) {
    await this.waitFor(`(() => {
      const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
      const containers = [...document.querySelectorAll('tr, .category-row, .list-row')]
        .filter((el) => norm(el.innerText).includes(${JSON.stringify(rowText)}));
      return containers.some((c) => norm(c.innerText).includes(${JSON.stringify(expected)}));
    })()`, label, 15000);
  }
  async rowHasButton(rowText, buttonText) {
    return this.eval(`(() => {
      const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
      const containers = [...document.querySelectorAll('tr, .category-row, .list-row')]
        .filter((el) => norm(el.innerText).includes(${JSON.stringify(rowText)}));
      return containers.some((c) => [...c.querySelectorAll('button')].filter((b) => b.getClientRects().length > 0).some((b) => norm(b.textContent) === ${JSON.stringify(buttonText)}));
    })()`);
  }
}

async function main() {
  const t0 = Date.now();
  console.log('# P-19 · Aceptación UI (Chrome headless + CDP)');
  console.log(`run=${runId} base=${BASE} hoyLocal=${TODAY} (${TZ})`);
  if (!chromePath) throw new Error('Chrome no encontrado; defina CHROME_PATH');
  console.log(`chrome=${chromePath}`);

  // Admin API para verificaciones puntuales (no para los flujos UI).
  const adminApi = new ApiClient();
  await adminApi.login(ADMIN_EMAIL, ADMIN_PASSWORD);

  const port = await freePort();
  const userDataDir = mkdtempSync(join(tmpdir(), 'p19-ui-'));
  const proc = spawn(chromePath, [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--disable-extensions',
    '--window-size=1280,800',
    'about:blank',
  ], { stdio: 'ignore' });

  let ws;
  let teamId = null;
  let newInviteToken = null;
  let existingInviteToken = null;
  let revokeInviteToken = null;

  try {
    let pageTarget = null;
    for (let i = 0; i < 80 && !pageTarget; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        pageTarget = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      } catch { /* arrancando */ }
      if (!pageTarget) await sleep(150);
    }
    if (!pageTarget) throw new Error('Chrome no expuso target CDP');
    ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((res, rej) => {
      ws.addEventListener('open', res, { once: true });
      ws.addEventListener('error', () => rej(new Error('WebSocket CDP falló')), { once: true });
    });
    const cdp = new Cdp(ws);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable').catch(() => {});
    await cdp.send('Page.bringToFront').catch(() => {});
    try {
      await cdp.send('Browser.grantPermissions', {
        origin: BASE,
        permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'],
      });
    } catch { /* permisos de portapapeles opcionales */ }

    // ============ 1) LOGIN REAL ============
    await phase('1. Login real (/login)', async () => {
      await cdp.login(ADMIN_EMAIL, ADMIN_PASSWORD);
      await cdp.waitFor(`location.pathname === '/admin'`, 'admin redirigido a /admin');
      const adminBody = await cdp.bodyText();
      check('admin inicia sesión en /login → /admin (consola Equipos)', locationPath(await cdp.url()) === '/admin' && adminBody.includes('Equipos'), `url=${await cdp.url()}`);
      check('admin no tiene acceso al tablero en la consola', !adminBody.includes('Nueva tarjeta'));
      await cdp.logout();

      await cdp.login('lead@demo.local', 'Demo-Password-2026');
      await cdp.waitFor(`!!document.querySelector('#team-switch') && !!document.querySelector('.board')`, 'shell lead con selector de equipo');
      const leadPath = await cdp.url();
      const leadInfo = await cdp.eval(`(() => {
        const nav = document.querySelector('nav.mainnav')?.innerText || '';
        const sw = document.querySelector('#team-switch')?.value || '';
        return { nav, sw };
      })()`);
      check('lead inicia sesión → shell con selector de equipo (Equipo Demo · Lead)', leadPath.startsWith('/t/') && leadInfo.sw.includes('Equipo Demo') && leadInfo.sw.includes('Lead') && leadInfo.nav.includes('Sprints') && leadInfo.nav.includes('Miembros'), `url=${leadPath} selector="${leadInfo.sw}"`);
      await cdp.logout();

      await cdp.login('member@demo.local', 'Demo-Password-2026');
      await cdp.waitFor(`!!document.querySelector('#team-switch') && !!document.querySelector('.board')`, 'shell member con selector de equipo');
      const memPath = await cdp.url();
      const memInfo = await cdp.eval(`(() => {
        const nav = document.querySelector('nav.mainnav')?.innerText || '';
        const sw = document.querySelector('#team-switch')?.value || '';
        return { nav, sw };
      })()`);
      check('member inicia sesión → shell con selector de equipo (Equipo Demo · Member) y nav sólo Tablero/Solicitudes', memPath.startsWith('/t/') && memInfo.sw.includes('Equipo Demo') && memInfo.sw.includes('Member') && memInfo.nav.includes('Solicitudes') && !memInfo.nav.includes('Miembros') && !memInfo.nav.includes('Sprints'), `url=${memPath} selector="${memInfo.sw}"`);
      await cdp.logout();
    });

    // ============ 5A) ADMIN: cuentas, equipos, categorías globales, auditoría ============
    await phase('5A. Admin: Cuentas', async () => {
      await cdp.login(ADMIN_EMAIL, ADMIN_PASSWORD);
      await cdp.waitFor(`location.pathname === '/admin'`, 'admin /admin');
      await cdp.clickLink('Cuentas');
      await cdp.waitFor(`location.pathname === '/admin/cuentas' && document.body.innerText.includes('Cuentas registradas') && !!document.querySelector('#new-user-email')`, 'página Cuentas');

      for (const [email, label] of [[leadEmail, 'lead'], [succEmail, 'sucesor'], [existingEmail, 'existente'], [tempEmail, 'temporal']]) {
        await cdp.setInput('#new-user-email', email);
        await cdp.setInput('#new-user-password', PW);
        await cdp.clickButton('Crear cuenta');
        await cdp.waitRowText(email, 'Activa', `cuenta ${label} creada`);
      }
      check('crear cuentas desde UI (4 cuentas nuevas activas)', true, [leadEmail, succEmail, existingEmail, tempEmail].join(', '));

      // Resetear contraseña
      await cdp.clickRowButton(tempEmail, 'Resetear contraseña');
      await cdp.waitFor(`!!document.querySelector('#reset-password') && !!document.querySelector('#reset-password-confirm')`, 'modal reset password');
      const resetModal = await cdp.dialogText();
      check('modal Resetear contraseña muestra aviso de cierre de sesiones', resetModal.includes('Se cerrarán las sesiones de la cuenta') && resetModal.includes(tempEmail));
      await cdp.setInput('#reset-password', RESET_PW);
      await cdp.setInput('#reset-password-confirm', RESET_PW);
      await cdp.clickDialogButton('Resetear contraseña');
      await cdp.waitDialogClosed('modal reset cerrado');
      const tmpClient = new ApiClient();
      await tmpClient.login(tempEmail, RESET_PW);
      const oldLogin = await new ApiClient().post('/api/auth/login', { email: tempEmail, password: PW });
      check('resetear contraseña desde UI: login con nueva contraseña OK y la anterior falla 401', oldLogin.status === 401, `old=${oldLogin.status}`);

      // Desactivar cuenta con confirmación
      await cdp.clickRowButton(tempEmail, 'Desactivar cuenta');
      await cdp.waitFor(`!!document.querySelector('dialog[open]')`, 'confirm desactivar');
      const deactModal = await cdp.dialogText();
      const deactDanger = await cdp.eval(`document.querySelector('dialog[open] button.btn--danger')?.textContent?.replace(/\\s+/g,' ').trim() || ''`);
      check('confirmación de desactivar cuenta menciona consecuencias y usa btn--danger', deactModal.includes('no podrá iniciar sesión') && deactModal.includes('Su cuenta y su trabajo se conservan') && deactDanger === 'Desactivar cuenta', `botón="${deactDanger}"`);
      await cdp.clickDialogButton('Desactivar cuenta');
      await cdp.waitDialogClosed('confirm desactivar cerrado');
      await cdp.waitRowText(tempEmail, 'Inactiva', 'fila temporal Inactiva');
      const deactLogin = await new ApiClient().post('/api/auth/login', { email: tempEmail, password: RESET_PW });
      check('cuenta desactivada desde UI: fila Inactiva y login rechazado 401', deactLogin.status === 401, `login=${deactLogin.status}`);
      check('fila de cuenta desactivada ofrece Reactivar cuenta (no se borra)', await cdp.rowHasButton(tempEmail, 'Reactivar cuenta'));

      // Reactivar cuenta
      await cdp.clickRowButton(tempEmail, 'Reactivar cuenta');
      await cdp.waitFor(`!!document.querySelector('dialog[open]')`, 'confirm reactivar');
      await cdp.clickDialogButton('Reactivar cuenta');
      await cdp.waitDialogClosed('confirm reactivar cerrado');
      await cdp.waitRowText(tempEmail, 'Activa', 'fila temporal Activa');
      check('reactivar cuenta desde UI: fila vuelve a Activa', true);
      await cdp.logout();
    });

    await phase('5B. Admin: Equipos', async () => {
      await cdp.login(ADMIN_EMAIL, ADMIN_PASSWORD);
      await cdp.waitFor(`location.pathname === '/admin' && document.body.innerText.includes('Equipos registrados')`, 'página Equipos');
      await cdp.setInput('#team-name', teamName);
      await cdp.setInput('#team-timezone', TZ);
      await cdp.clickButton('Crear equipo');
      teamId = await cdp.waitFor(`(() => {
        const row = [...document.querySelectorAll('.list-row')].find((r) => (r.querySelector('.list-row__title')?.textContent || '').trim() === ${JSON.stringify(teamName)});
        return row ? row.id.replace(/^team-/, '') : null;
      })()`, 'equipo creado en lista');
      const rowText0 = await cdp.eval(`document.getElementById('team-${teamId}').innerText`);
      check('admin crea equipo con timezone America/Mexico_City desde UI', rowText0.includes(TZ) && rowText0.includes('Sin lead principal'), `teamId=${teamId}`);

      // Asignar lead principal
      await cdp.clickRowButton(teamName, 'Asignar lead principal');
      await cdp.waitFor(`!!document.querySelector('#lead-assign-user')`, 'modal asignar lead');
      await cdp.selectCombo('lead-assign-user', leadEmail);
      await cdp.clickDialogButton('Asignar lead principal');
      await cdp.waitDialogClosed('modal lead principal cerrado');
      await cdp.waitRowText(teamName, leadEmail, 'lead principal asignado');
      const rowText1 = await cdp.eval(`document.getElementById('team-${teamId}').innerText`);
      check('asignar lead principal desde UI', rowText1.includes(leadEmail) && rowText1.includes('Lead principal'));

      // Designar sucesor
      await cdp.clickRowButton(teamName, 'Designar sucesor');
      await cdp.waitFor(`!!document.querySelector('#lead-assign-user')`, 'modal designar sucesor');
      await cdp.selectCombo('lead-assign-user', succEmail);
      await cdp.clickDialogButton('Designar sucesor');
      await cdp.waitDialogClosed('modal sucesor cerrado');
      await cdp.waitRowText(teamName, `En preparación: ${succEmail}`, 'sucesor designado');
      check('designar sucesor desde UI (En preparación)', true, succEmail);

      // Promover sucesor a principal (confirm danger)
      await cdp.clickRowButton(teamName, 'Promover sucesor a principal');
      await cdp.waitFor(`!!document.querySelector('dialog[open]')`, 'confirm promover');
      const promoText = await cdp.dialogText();
      const promoDanger = await cdp.eval(`document.querySelector('dialog[open] button.btn--danger')?.textContent?.replace(/\\s+/g,' ').trim() || ''`);
      check('confirmación Promover sucesor: texto cruzado y btn--danger', promoText.includes(`${succEmail} pasará a ser Lead principal`) && promoText.includes(`${leadEmail} saldrá del equipo`) && promoText.includes('no se puede deshacer') && promoDanger === 'Promover sucesor a principal', `botón="${promoDanger}"`);
      await cdp.clickDialogButton('Promover sucesor a principal');
      await cdp.waitDialogClosed('confirm promover cerrado');
      await cdp.waitRowText(teamName, succEmail, 'principal promovido');
      const rowText2 = await cdp.eval(`document.getElementById('team-${teamId}').innerText`);
      check('promover sucesor a principal: principal = sucesor, ex-lead fuera del equipo, Sin sucesor', rowText2.includes(succEmail) && !rowText2.includes(leadEmail) && rowText2.includes('Sin sucesor'));
      const retireDisabled = await cdp.eval(`(() => {
        const row = document.getElementById('team-${teamId}');
        const b = [...row.querySelectorAll('button')].find((x) => (x.textContent || '').includes('Retirar lead principal'));
        return b ? { disabled: b.disabled, help: row.querySelector('.team-row__help')?.textContent || '' } : null;
      })()`);
      check('sin sucesor, «Retirar lead principal» está deshabilitado con ayuda', retireDisabled && retireDisabled.disabled && retireDisabled.help.includes('Un equipo necesita un lead principal'), JSON.stringify(retireDisabled));

      // Designar sucesor temporal y retirarlo
      await cdp.clickRowButton(teamName, 'Designar sucesor');
      await cdp.waitFor(`!!document.querySelector('#lead-assign-user')`, 'modal designar sucesor 2');
      await cdp.selectCombo('lead-assign-user', tempEmail);
      await cdp.clickDialogButton('Designar sucesor');
      await cdp.waitDialogClosed('modal sucesor 2 cerrado');
      await cdp.waitRowText(teamName, `En preparación: ${tempEmail}`, 'sucesor temporal designado');
      await cdp.clickRowButton(teamName, 'Retirar sucesor');
      await cdp.waitFor(`!!document.querySelector('dialog[open]')`, 'confirm retirar sucesor');
      const retireText = await cdp.dialogText();
      await cdp.clickDialogButton('Retirar sucesor');
      await cdp.waitDialogClosed('confirm retirar sucesor cerrado');
      await cdp.waitRowText(teamName, 'Sin sucesor', 'sucesor retirado');
      check('retirar sucesor con confirmación: vuelve a Sin sucesor', retireText.includes(tempEmail) && (await cdp.eval(`document.getElementById('team-${teamId}').innerText`)).includes('Sin sucesor'));
      await cdp.logout();
    });

    await phase('5C. Admin: Categorías globales', async () => {
      await cdp.login(ADMIN_EMAIL, ADMIN_PASSWORD);
      await cdp.waitFor(`location.pathname === '/admin'`, 'admin /admin');
      await cdp.clickLink('Categorías globales');
      await cdp.waitFor(`location.pathname === '/admin/categorias' && document.body.innerText.includes('Catálogo global') && !!document.querySelector('#new-global-category-name')`, 'página Categorías globales');
      await cdp.setInput('#new-global-category-name', globalCat);
      await cdp.clickButton('Crear categoría global');
      await cdp.waitRowText(globalCat, 'Activa', 'categoría global creada');
      check('crear categoría global desde UI (Activa)', true, globalCat);
      await cdp.setInput('#new-global-category-name', globalCat);
      await cdp.clickButton('Crear categoría global');
      await cdp.waitFor(`document.body.innerText.includes('CATEGORY_NAME_DUPLICATE')`, 'duplicado global 409');
      const dupText = await cdp.bodyText();
      check('duplicado de categoría global: error 409 CATEGORY_NAME_DUPLICATE visible', dupText.includes('409') && dupText.includes('CATEGORY_NAME_DUPLICATE'));
      await cdp.clickRowButton(globalCat, 'Desactivar');
      await cdp.waitRowText(globalCat, 'Inactiva', 'global desactivada');
      check('desactivar categoría global desde UI (Inactiva + Reactivar)', await cdp.rowHasButton(globalCat, 'Reactivar'));
      await cdp.clickRowButton(globalCat, 'Reactivar');
      await cdp.waitRowText(globalCat, 'Activa', 'global reactivada');
      check('reactivar categoría global desde UI (Activa)', true);
      await cdp.logout();
    });

    await phase('5D. Admin: Log de auditoría', async () => {
      await cdp.login(ADMIN_EMAIL, ADMIN_PASSWORD);
      await cdp.waitFor(`location.pathname === '/admin'`, 'admin /admin');
      await cdp.clickLink('Log de auditoría');
      await cdp.waitFor(`location.pathname === '/admin/auditoria' && document.body.innerText.includes('Movimientos') && [...document.querySelectorAll('button')].some((b) => (b.textContent || '').includes('Ver detalle'))`, 'página auditoría con filas');
      const firstDetail = await cdp.eval(`(() => {
        const b = [...document.querySelectorAll('tbody button')].find((x) => (x.textContent || '').includes('Ver detalle'));
        b.click();
        return true;
      })()`);
      await cdp.waitFor(`!!document.querySelector('tr.audit-detail')`, 'detalle de auditoría expandido');
      const auditDetail = await cdp.eval(`(() => {
        const d = document.querySelector('tr.audit-detail');
        const pres = [...d.querySelectorAll('pre')].map((p) => p.textContent);
        return { text: d.innerText, pres, headings: [...d.querySelectorAll('h4')].map((h) => h.textContent.trim()) };
      })()`);
      check('log de auditoría: fila expandible con detalle Antes/Después en dos paneles', firstDetail && auditDetail.headings.includes('Antes') && auditDetail.headings.includes('Después') && auditDetail.pres.length === 2 && auditDetail.pres.every((p) => p.length > 0), `headings=${auditDetail.headings.join(',')} preLens=${auditDetail.pres.map((p) => p.length).join(',')}`);
      await cdp.logout();
    });

    // ============ 4 + 2) LEAD: sprints, categorías, miembros e invitaciones ============
    let leadLoginEmail = succEmail; // tras promover, el sucesor es el lead principal
    await phase('4A. Lead: Sprints', async () => {
      await cdp.login(leadLoginEmail, PW);
      await cdp.waitFor(`!!document.querySelector('#team-switch')`, 'shell lead');
      await cdp.navigate(`${BASE}/t/${teamId}/sprints`);
      await cdp.waitFor(`document.body.innerText.includes('Sprint activo') && document.body.innerText.includes('No hay sprint activo.')`, 'página Sprints vacía');

      // Sprint 1 activo
      await cdp.clickButton('Nuevo sprint');
      await cdp.waitFor(`!!document.querySelector('#sprint-start-on') && !!document.querySelector('#sprint-end-on')`, 'modal nuevo sprint');
      await cdp.setInput('#sprint-start-on', TODAY);
      await cdp.setInput('#sprint-end-on', shiftDate(TODAY, 10));
      await cdp.clickDialogButton('Crear sprint');
      await cdp.waitDialogClosed('modal sprint 1 cerrado');
      await cdp.waitText('Sprint 1', 'sprint 1 activo');
      const active1 = (await cdp.eval(`document.querySelector('#h-sprint-activo').closest('section').innerText`)).toLowerCase();
      check('lead crea sprint activo con fechas desde UI (Sprint 1, Lead)', active1.includes('sprint 1') && active1.includes('lead') && active1.includes('fecha de fin') && !active1.includes('sin fecha de fin'), active1.replace(/\n/g, ' | '));

      // Sprint 2 programado
      await cdp.clickButton('Nuevo sprint');
      await cdp.waitFor(`!!document.querySelector('#sprint-start-on')`, 'modal nuevo sprint 2');
      await cdp.setInput('#sprint-start-on', shiftDate(TODAY, 11));
      await cdp.setInput('#sprint-end-on', shiftDate(TODAY, 20));
      await cdp.clickDialogButton('Crear sprint');
      await cdp.waitDialogClosed('modal sprint 2 cerrado');
      await cdp.waitFor(`document.querySelector('#h-sprint-programado').closest('section').innerText.includes('Sprint 2')`, 'sprint 2 programado');
      const prog2 = await cdp.eval(`document.querySelector('#h-sprint-programado').closest('section').innerText`);
      check('lead programa siguiente sprint desde UI (Sprint 2, Programado)', prog2.includes('Sprint 2') && prog2.includes('Programado'));

      // Cerrar Sprint 1 antes de tiempo con confirmación danger
      await cdp.clickButton('Cerrar sprint');
      await cdp.waitFor(`!!document.querySelector('dialog[open]')`, 'confirm cerrar sprint 1');
      const close1 = await cdp.dialogText();
      const close1Danger = await cdp.eval(`document.querySelector('dialog[open] button.btn--danger')?.textContent?.replace(/\\s+/g,' ').trim() || ''`);
      check('cierre de sprint pide confirmación danger mencionando el programado y lo irreversible', close1.includes('Se cerrará el Sprint 1') && close1.includes('Sprint 2 (programado)') && close1.includes('no se puede deshacer') && close1Danger === 'Cerrar sprint', `botón="${close1Danger}"`);
      await cdp.clickDialogButton('Cerrar sprint');
      await cdp.waitDialogClosed('confirm cierre 1 cerrado');
      await cdp.waitFor(`document.querySelector('#h-sprint-activo').closest('section').innerText.includes('Sprint 2')`, 'sprint 2 pasa a activo');
      const afterClose1 = await cdp.bodyText();
      check('cerrar Sprint 1 activa el programado Sprint 2', afterClose1.includes('Sprint 1 cerrado.') || afterClose1.includes('Sprint 2'), '');
      check('aviso de éxito del cierre visible (Sprint 1 cerrado)', afterClose1.includes('Sprint 1 cerrado.'));

      // Cerrar Sprint 2 sin programado -> temporal
      await cdp.clickButton('Cerrar sprint');
      await cdp.waitFor(`!!document.querySelector('dialog[open]')`, 'confirm cerrar sprint 2');
      const close2 = await cdp.dialogText();
      check('cierre sin programado advierte que nace un sprint temporal sin fecha de fin', close2.includes('Se cerrará el Sprint 2') && close2.includes('sprint temporal sin fecha de fin') && close2.includes('no se puede deshacer'));
      await cdp.clickDialogButton('Cerrar sprint');
      await cdp.waitDialogClosed('confirm cierre 2 cerrado');
      await cdp.waitFor(`document.querySelector('#h-sprint-activo').closest('section').innerText.includes('Temporal (sistema)') && document.querySelector('#h-sprint-activo').closest('section').innerText.includes('Sprint 3')`, 'temporal 3 activo');
      const active3 = await cdp.eval(`document.querySelector('#h-sprint-activo').closest('section').innerText`);
      check('cierre sin programado crea Sprint 3 Temporal (sistema) sin fecha de fin', active3.includes('Sprint 3') && active3.includes('Temporal (sistema)') && active3.includes('Sin fecha de fin') && active3.includes('Fijar fecha de fin'));

      // Fijar fecha de fin del temporal
      await cdp.clickButton('Fijar fecha de fin');
      await cdp.waitFor(`!!document.querySelector('#temporal-end-on')`, 'modal fijar fecha fin');
      await cdp.setInput('#temporal-end-on', shiftDate(TODAY, 15));
      await cdp.clickDialogButton('Guardar fecha de fin');
      await cdp.waitDialogClosed('modal fecha fin cerrado');
      await cdp.waitFor(`document.querySelector('#h-sprint-activo').closest('section').innerText.includes('Cambiar fecha de fin')`, 'fecha fin fijada');
      const active3b = (await cdp.eval(`document.querySelector('#h-sprint-activo').closest('section').innerText`)).toLowerCase();
      check('lead fija fecha de fin al sprint temporal (deja de decir Sin fecha de fin)', active3b.includes('fecha de fin') && !active3b.includes('sin fecha de fin') && active3b.includes('cambiar fecha de fin'), active3b.replace(/\n/g, ' | '));

      // Histórico solo lectura
      await cdp.clickRowButton('Sprint 1', 'Ver detalle');
      await cdp.waitFor(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').innerText.includes('Sprint 1 (cerrado)')`, 'detalle sprint 1 cerrado');
      const hist = await cdp.eval(`(() => {
        const d = document.querySelector('dialog[open]');
        return {
          text: d.innerText,
          buttons: [...d.querySelectorAll('button')].filter((b) => b.getClientRects().length > 0).map((b) => (b.textContent || '').replace(/\\s+/g,' ').trim()).filter(Boolean),
        };
      })()`);
      check('histórico de sprint cerrado es solo lectura (diálogo sólo con Cerrar)', hist.text.includes('Cerrado') && hist.buttons.length === 1 && hist.buttons[0] === 'Cerrar', `botones=${JSON.stringify(hist.buttons)}`);
      await cdp.clickDialogButton('Cerrar');
      await cdp.waitDialogClosed('detalle sprint cerrado');
    });

    await phase('4B. Lead: Categorías', async () => {
      await cdp.navigate(`${BASE}/t/${teamId}/categorias`);
      await cdp.waitFor(`document.body.innerText.includes('Propias del equipo') && !!document.querySelector('#new-category-name')`, 'página Categorías');
      await cdp.setInput('#new-category-name', propiaCat);
      await cdp.clickButton('Crear categoría');
      await cdp.waitRowText(propiaCat, 'Activa', 'categoría propia creada');
      check('lead crea categoría propia desde UI', (await cdp.bodyText()).includes('Categoría creada.'), propiaCat);
      await cdp.setInput('#new-category-name', propiaCat);
      await cdp.clickButton('Crear categoría');
      await cdp.waitFor(`document.body.innerText.includes('CATEGORY_NAME_DUPLICATE')`, 'duplicado propia 409');
      const dupOwn = await cdp.bodyText();
      check('duplicado de categoría propia: 409 CATEGORY_NAME_DUPLICATE visible', dupOwn.includes('409') && dupOwn.includes('CATEGORY_NAME_DUPLICATE'));
      await cdp.clickRowButton(globalCat, 'Activar para el equipo');
      await cdp.waitRowText(globalCat, 'Activada en el equipo', 'global activada en equipo');
      const rowGlobal = await cdp.eval(`(() => {
        const r = [...document.querySelectorAll('.category-row')].find((x) => x.innerText.includes(${JSON.stringify(globalCat)}));
        return r ? r.innerText : '';
      })()`);
      check('lead activa una categoría global para su equipo (Activada en el equipo · Disponible)', rowGlobal.includes('Activada en el equipo') && rowGlobal.includes('Disponible') && rowGlobal.includes('Desactivar para el equipo'));
    });

    await phase('2A. Lead: Miembros, invitaciones 1 uso, copiar, revocar', async () => {
      await cdp.navigate(`${BASE}/t/${teamId}/miembros`);
      await cdp.waitFor(`document.body.innerText.includes('Miembros del equipo') && !!document.querySelector('#invite-email')`, 'página Miembros');
      await cdp.waitRowText(succEmail, 'Lead principal', 'roster con lead principal');

      const invite = async (email) => {
        await cdp.setInput('#invite-email', email);
        await cdp.clickButton('Crear invitación');
        await cdp.waitFor(`!!document.querySelector('#invite-url') && document.querySelector('dialog[open]')?.innerText.includes('Invitación creada')`, `diálogo invitación ${email}`);
        const info = await cdp.eval(`(() => {
          const d = document.querySelector('dialog[open]');
          return { text: d.innerText, url: document.querySelector('#invite-url')?.value || '' };
        })()`);
        return info;
      };

      const invNew = await invite(newEmail);
      check('lead invita email nuevo desde UI: enlace de un solo uso visible con aviso', invNew.text.includes('Guarde el enlace antes de cerrar') && invNew.text.includes('El enlace no se podrá volver a ver') && invNew.url.includes('/invite/'), invNew.url);
      newInviteToken = invNew.url.split('/').pop();
      await cdp.clickDialogButton('Copiar enlace');
      await sleep(400);
      const copyStatus = await cdp.eval(`(document.querySelector('dialog[open]')?.innerText || '')`);
      check('botón Copiar enlace confirma «Enlace copiado»', copyStatus.includes('Enlace copiado'), copyStatus.includes('No fue posible copiar') ? 'error de portapapeles' : '');
      await cdp.clickDialogButton('Cerrar');
      await cdp.waitDialogClosed('diálogo invitación nuevo cerrado');

      const invExisting = await invite(existingEmail);
      existingInviteToken = invExisting.url.split('/').pop();
      check('segunda invitación (cuenta existente) genera otro enlace', !!existingInviteToken && existingInviteToken !== newInviteToken);
      await cdp.clickDialogButton('Cerrar');
      await cdp.waitDialogClosed('diálogo invitación existente cerrado');

      const invRevoke = await invite(revokeEmail);
      revokeInviteToken = invRevoke.url.split('/').pop();
      await cdp.clickDialogButton('Cerrar');
      await cdp.waitDialogClosed('diálogo invitación revocar cerrado');
      await cdp.waitRowText(revokeEmail, 'Pendiente', 'invitación revocar pendiente');
      await cdp.clickRowButton(revokeEmail, 'Revocar');
      await cdp.waitFor(`!!document.querySelector('dialog[open]')`, 'confirm revocar invitación');
      const revText = await cdp.dialogText();
      check('revocar invitación pide confirmación mencionando que el enlace deja de ser válido', revText.includes(revokeEmail) && revText.includes('dejará de ser válido'));
      await cdp.clickDialogButton('Revocar');
      await cdp.waitDialogClosed('confirm revocar cerrado');
      await cdp.waitRowText(revokeEmail, 'Revocada', 'invitación revocada');
      check('invitación revocada queda en estado Revocada (sin acción Revocar)', (await cdp.rowHasButton(revokeEmail, 'Revocar')) === false);

      // Invitación que expiraremos por BD (reloj real no permite esperar 7 días) para verificar mensaje en UI.
      const leadApi = new ApiClient();
      await leadApi.login(leadLoginEmail, PW);
      const expInv = await leadApi.post(`/api/teams/${teamId}/invitations`, { email: expiredEmail });
      if (expInv.status !== 201) throw new Error(`no pude crear invitación expirable: ${expInv.status} ${expInv.text}`);
      const expiredToken = expInv.json.inviteUrl.split('/').pop();
      const sql = `UPDATE invitations SET expires_at = now() - interval '1 hour' WHERE team_id = '${teamId}' AND lower(email) = lower('${expiredEmail}');`;
      execFileSync('docker', ['compose', 'exec', '-T', 'db', 'psql', '-U', 'tablero', '-d', 'tablero', '-c', sql], { cwd: ROOT, stdio: 'pipe' });
      globalThis.__expiredToken = expiredToken;
      check('invitación expirable preparada para verificación de mensaje de vencimiento', true, expiredToken.slice(0, 8) + '…');
    });

    await phase('2B. Invitaciones: canje en contexto limpio (nueva/existente/revocada/expirada/inválida)', async () => {
      // Cuenta nueva
      await cdp.clearCookies();
      await cdp.navigate(`${BASE}/invite/${newInviteToken}`);
      await cdp.waitFor(`document.body.innerText.includes('Este correo no tiene una cuenta') && !!document.querySelector('#invite-password')`, 'página invitación cuenta nueva');
      await cdp.setInput('#invite-password', MEMBER_PW);
      await cdp.setInput('#invite-password-confirm', MEMBER_PW);
      await cdp.clickButton('Crear cuenta y unirme');
      await cdp.waitFor(`location.pathname === '/t/${teamId}' && !!document.querySelector('.board')`, 'member nuevo en tablero', 15000);
      const meNew = await cdp.eval(`(async () => { const r = await fetch('/api/me', { credentials: 'same-origin' }); return r.json(); })()`);
      const mem = (meNew.memberships || []).find((m) => m.teamId === teamId);
      const navNew = await cdp.eval(`document.querySelector('nav.mainnav')?.innerText || ''`);
      check('invitación cuenta nueva: crea contraseña, entra como member al equipo', meNew.email === newEmail && !!mem && mem.role === 'member' && navNew.includes('Solicitudes') && !navNew.includes('Miembros'), `rol=${mem?.role}`);
      await cdp.logout();

      // Reutilización de token (un solo uso)
      await cdp.navigate(`${BASE}/invite/${newInviteToken}`);
      await cdp.waitFor(`document.body.innerText.includes('utilizada')`, 'mensaje token ya usado');
      const reuseText = await cdp.bodyText();
      check('token de un solo uso: reabrir enlace muestra mensaje de ya utilizada/no válida', reuseText.includes('La invitación ya fue utilizada') || reuseText.includes('La invitación no es válida o ya fue utilizada'));

      // Inválido
      await cdp.navigate(`${BASE}/invite/token-inexistente-p19`);
      await cdp.waitFor(`document.body.innerText.includes('no es válida') || document.body.innerText.includes('Inválida')`, 'mensaje enlace inválido');
      check('enlace inválido muestra mensaje de invitación no válida', (await cdp.bodyText()).includes('La invitación no es válida o ya fue utilizada.'));

      // Revocada
      await cdp.navigate(`${BASE}/invite/${revokeInviteToken}`);
      await cdp.waitFor(`document.body.innerText.includes('revocada')`, 'mensaje invitación revocada');
      check('enlace revocado muestra mensaje «La invitación fue revocada»', (await cdp.bodyText()).includes('La invitación fue revocada.'));

      // Expirada
      await cdp.navigate(`${BASE}/invite/${globalThis.__expiredToken}`);
      await cdp.waitFor(`document.body.innerText.includes('venció')`, 'mensaje invitación vencida');
      check('enlace vencido (expires_at pasado) muestra mensaje «La invitación venció»', (await cdp.bodyText()).includes('La invitación venció.'));

      // Cuenta existente: inicia sesión y se une
      await cdp.clearCookies();
      await cdp.navigate(`${BASE}/invite/${existingInviteToken}`);
      await cdp.waitFor(`document.body.innerText.includes('Este correo ya tiene una cuenta') && !!document.querySelector('#invite-login-password')`, 'invitación cuenta existente');
      const roEmail = await cdp.eval(`document.querySelector('#invite-login-email')?.value || ''`);
      check('invitación cuenta existente: pide iniciar sesión y muestra el correo correcto', roEmail === existingEmail);
      await cdp.setInput('#invite-login-password', PW);
      await cdp.clickButton('Iniciar sesión y unirme');
      await cdp.waitFor(`location.pathname === '/t/${teamId}' && !!document.querySelector('.board')`, 'cuenta existente unida al tablero', 15000);
      const meExisting = await cdp.eval(`(async () => { const r = await fetch('/api/me', { credentials: 'same-origin' }); return r.json(); })()`);
      const memEx = (meExisting.memberships || []).find((m) => m.teamId === teamId);
      check('cuenta existente inicia sesión desde la invitación y queda como member del equipo', meExisting.email === existingEmail && !!memEx && memEx.role === 'member', `rol=${memEx?.role}`);
      await cdp.logout();
    });

    await phase('4C. Lead: baja de member + tablero lead', async () => {
      await cdp.login(leadLoginEmail, PW);
      await cdp.navigate(`${BASE}/t/${teamId}/miembros`);
      await cdp.waitFor(`document.body.innerText.includes('Miembros del equipo')`, 'página Miembros');
      await cdp.waitRowText(newEmail, 'Member', 'roster con member nuevo');
      await cdp.waitRowText(existingEmail, 'Member', 'roster con member existente');
      check('roster muestra lead principal y ambos members', true);

      await cdp.clickRowButton(existingEmail, 'Dar de baja');
      await cdp.waitFor(`!!document.querySelector('dialog[open]')`, 'confirm dar de baja');
      const bajaText = await cdp.dialogText();
      const bajaDanger = await cdp.eval(`document.querySelector('dialog[open] button.btn--danger')?.textContent?.replace(/\\s+/g,' ').trim() || ''`);
      check('dar de baja member: confirmación danger aclara que la cuenta sigue existiendo', bajaText.includes(`${existingEmail} saldrá del equipo`) && bajaText.includes('Su cuenta sigue existiendo') && bajaText.includes('no se puede deshacer') && bajaDanger === 'Dar de baja', `botón="${bajaDanger}"`);
      await cdp.clickDialogButton('Dar de baja');
      await cdp.waitDialogClosed('confirm baja cerrado');
      await cdp.waitText('Miembro dado de baja.', 'aviso baja');
      const existingGone = await cdp.eval(`!document.body.innerText.includes(${JSON.stringify(existingEmail)}) || !([...document.querySelectorAll('tr')].some((tr) => tr.innerText.includes(${JSON.stringify(existingEmail)}) && tr.innerText.includes('Dar de baja')))`);
      check('member dado de baja desaparece del roster activo', existingGone);
      const existingApi = new ApiClient();
      await existingApi.login(existingEmail, PW);
      const meEx2 = await existingApi.get('/api/me');
      check('la cuenta del member dado de baja sigue existiendo (login 200) y ya no está en el equipo', meEx2.status === 200 && !(meEx2.json.memberships || []).some((m) => m.teamId === teamId), `equipos=${(meEx2.json.memberships || []).length}`);
      await cdp.logout();
    });

    await phase('3A. Tablero lead: crear, mover, bloquear, detalle, reasignar, desbloquear, polling', async () => {
      await cdp.login(leadLoginEmail, PW);
      await cdp.navigate(`${BASE}/t/${teamId}`);
      await cdp.waitFor(`!!document.querySelector('.board') && document.body.innerText.includes('Todas las tarjetas del equipo')`, 'tablero lead');
      check('lead ve la etiqueta «Todas las tarjetas del equipo» y 4 columnas fijas', (await cdp.bodyText()).includes('Todas las tarjetas del equipo') && (await cdp.eval(`['todo','in_progress','blocked','completed'].every((c) => !!document.querySelector('#column-' + c))`)));

      // Crear Card A asignada a member con categoría
      await cdp.clickButton('Nueva tarjeta');
      await cdp.waitFor(`!!document.querySelector('#card-title')`, 'modal nueva tarjeta');
      await cdp.setInput('#card-title', cardA);
      await cdp.setInput('#card-description', 'Descripción de Card A');
      await cdp.selectCombo('card-category', propiaCat);
      await cdp.selectCombo('card-assignee', newEmail);
      await cdp.clickDialogButton('Crear tarjeta');
      await cdp.waitDialogClosed('modal nueva tarjeta A');
      for (let i = 0; i < 100 && !(await cdp.cardColumnHas('todo', cardA)); i++) await sleep(150);
      check('lead crea tarjeta con responsable y categoría desde UI → To-do', await cdp.cardColumnHas('todo', cardA));
      const cardAText = await cdp.eval(`(() => {
        const b = [...document.querySelectorAll('.card__open')].find((x) => x.textContent.replace(/\\s+/g,' ').trim() === ${JSON.stringify(cardA)});
        return b ? b.closest('article').innerText : '';
      })()`);
      check('tarjeta muestra responsable y categoría', cardAText.includes(`Responsable: ${newEmail}`) && cardAText.includes(propiaCat), cardAText.replace(/\n/g, ' | '));

      // Crear Card B sin responsable (sólo lead)
      await cdp.clickButton('Nueva tarjeta');
      await cdp.waitFor(`!!document.querySelector('#card-title')`, 'modal nueva tarjeta B');
      await cdp.setInput('#card-title', cardLeadOnly);
      await cdp.clickDialogButton('Crear tarjeta');
      await cdp.waitDialogClosed('modal nueva tarjeta B');
      for (let i = 0; i < 100 && !(await cdp.cardColumnHas('todo', cardLeadOnly)); i++) await sleep(150);
      check('lead crea tarjeta sin responsable (opcional) → To-do', await cdp.cardColumnHas('todo', cardLeadOnly));

      // Mover A a In Progress
      await cdp.clickCard(cardA);
      await cdp.waitFor(`document.querySelector('dialog[open]')?.innerText.includes('Detalle de tarjeta')`, 'detalle card A');
      await cdp.clickDialogButton('Mover a…');
      await cdp.waitFor(`!!document.querySelector('#move-title')`, 'diálogo mover');
      await cdp.clickDialogButton('Mover a In Progress');
      await cdp.waitDialogClosed('mover A cerrado');
      for (let i = 0; i < 100 && !(await cdp.cardColumnHas('in_progress', cardA)); i++) await sleep(150);
      check('lead mueve tarjeta To-do → In Progress desde UI', await cdp.cardColumnHas('in_progress', cardA));

      // Bloquear A con motivo (validación vacía + motivo)
      await cdp.clickCard(cardA);
      await cdp.waitFor(`document.querySelector('dialog[open]')?.innerText.includes('Detalle de tarjeta')`, 'detalle A 2');
      await cdp.clickDialogButton('Bloquear tarjeta');
      await cdp.waitFor(`!!document.querySelector('#move-reason')`, 'campo motivo bloqueo');
      await cdp.clickDialogButton('Confirmar bloqueo');
      await cdp.waitFor(`document.body.innerText.includes('Escriba el motivo del bloqueo.')`, 'validación motivo obligatorio');
      check('bloquear sin motivo muestra validación en línea', true);
      await cdp.setInput('#move-reason', blockReason);
      await cdp.clickDialogButton('Confirmar bloqueo');
      await cdp.waitDialogClosed('bloqueo cerrado');
      for (let i = 0; i < 100 && !(await cdp.cardColumnHas('blocked', cardA)); i++) await sleep(150);
      const blockedCardText = await cdp.eval(`(() => {
        const sec = document.querySelector('#column-blocked')?.closest('section');
        return sec ? sec.innerText : '';
      })()`);
      check('mover a Blocked exige motivo y la tarjeta aparece en Blocked con motivo', await cdp.cardColumnHas('blocked', cardA) && blockedCardText.includes(blockReason) && blockedCardText.includes('Bloqueada'));

      // Detalle: tag Bloqueada, motivo, vuelve a, botón desbloquear
      await cdp.clickCard(cardA);
      await cdp.waitFor(`document.querySelector('dialog[open]')?.innerText.includes('Detalle de tarjeta')`, 'detalle A bloqueada');
      const detailBlocked = await cdp.eval(`(() => {
        const d = document.querySelector('dialog[open]');
        return { text: d.innerText, blockedTag: d.querySelector('.tag--blocked')?.innerText?.trim() || '', buttons: [...d.querySelectorAll('button')].map((b) => (b.textContent || '').replace(/\\s+/g, ' ').trim()).filter(Boolean) };
      })()`);
      const detailBlockedLower = detailBlocked.text.toLowerCase();
      check('detalle de tarjeta bloqueada muestra tag «Bloqueada», motivo y columna de origen', detailBlocked.blockedTag.toLowerCase() === 'bloqueada' && detailBlocked.text.includes(blockReason) && detailBlockedLower.includes('vuelve a') && detailBlockedLower.includes('in progress'), `tag="${detailBlocked.blockedTag}"`);
      check('detalle ofrece «Desbloquear → In Progress»', detailBlocked.buttons.includes('Desbloquear → In Progress'), JSON.stringify(detailBlocked.buttons));

      // Reasignar a lead y de vuelta a member
      await cdp.clickDialogButton('Reasignar');
      await cdp.waitFor(`!!document.querySelector('#reassign-assignee')`, 'modal reasignar');
      await cdp.selectCombo('reassign-assignee', leadLoginEmail);
      await cdp.clickDialogButton('Guardar');
      await cdp.waitDialogClosed('modal reasignar 1');
      await cdp.waitFor(`(() => {
        const b = [...document.querySelectorAll('.card__open')].find((x) => x.textContent.replace(/\\s+/g,' ').trim() === ${JSON.stringify(cardA)});
        return b && b.closest('article').innerText.includes(${JSON.stringify(leadLoginEmail)});
      })()`, 'card A reasignada al lead');
      check('lead reasigna tarjeta desde UI (responsable cambia al lead)', true);
      // Volver a asignar al member
      await cdp.clickCard(cardA);
      await cdp.waitFor(`document.querySelector('dialog[open]')?.innerText.includes('Detalle de tarjeta')`, 'detalle A tras reasignar');
      await cdp.clickDialogButton('Reasignar');
      await cdp.waitFor(`!!document.querySelector('#reassign-assignee')`, 'modal reasignar 2');
      await cdp.selectCombo('reassign-assignee', newEmail);
      await cdp.clickDialogButton('Guardar');
      await cdp.waitDialogClosed('modal reasignar 2');
      await cdp.waitFor(`(() => {
        const b = [...document.querySelectorAll('.card__open')].find((x) => x.textContent.replace(/\\s+/g,' ').trim() === ${JSON.stringify(cardA)});
        return b && b.closest('article').innerText.includes(${JSON.stringify(newEmail)});
      })()`, 'card A reasignada al member');
      check('lead reasigna de vuelta al member desde UI', true);

      // Desbloquear vuelve a In Progress
      await cdp.clickCard(cardA);
      await cdp.waitFor(`document.querySelector('dialog[open]')?.innerText.includes('Detalle de tarjeta')`, 'detalle A para desbloquear');
      await cdp.clickDialogButton('Desbloquear → In Progress');
      await cdp.waitDialogClosed('desbloqueo cerrado');
      for (let i = 0; i < 100 && !(await cdp.cardColumnHas('in_progress', cardA)); i++) await sleep(150);
      check('desbloquear devuelve la tarjeta a su columna de origen (In Progress) y sale de Blocked', await cdp.cardColumnHas('in_progress', cardA) && !(await cdp.cardColumnHas('blocked', cardA)));

      // Polling 30 s sin recarga
      await cdp.eval(`(() => {
        window.__p19Mark = 'stay';
        window.__p19BoardFetches = 0;
        const orig = window.fetch;
        window.fetch = function (...args) {
          try {
            const u = typeof args[0] === 'string' ? args[0] : (args[0] && args[0].url) || '';
            if (u.includes('/board')) window.__p19BoardFetches += 1;
          } catch { /* ignore */ }
          return orig.apply(this, args);
        };
        return true;
      })()`);
      console.log('  … esperando 31.5 s para observar el polling de 30 s');
      await sleep(31500);
      const poll = await cdp.eval(`({ mark: window.__p19Mark, fetches: window.__p19BoardFetches, url: location.pathname })`);
      check('polling cada 30 s: nueva petición GET /board sin recargar la página', poll.mark === 'stay' && poll.fetches >= 1 && poll.url === `/t/${teamId}`, JSON.stringify(poll));
      await cdp.logout();
    });

    await phase('3B. Tablero member + solicitudes de categoría', async () => {
      await cdp.login(newEmail, MEMBER_PW);
      await cdp.waitFor(`!!document.querySelector('.board') && document.body.innerText.includes('Sólo sus tarjetas')`, 'tablero member');
      const memBody = await cdp.bodyText();
      check('member ve su tarjeta (Card A) y NO ve la tarjeta del lead (Lead Only)', memBody.includes(cardA) && !memBody.includes(cardLeadOnly));
      await cdp.clickCard(cardA);
      await cdp.waitFor(`document.querySelector('dialog[open]')?.innerText.includes('Detalle de tarjeta')`, 'detalle member card A');
      const memDetail = await cdp.dialogText();
      check('detalle del member no ofrece «Reasignar»', !memDetail.includes('Reasignar'));
      await cdp.clickDialogButton('Cerrar');
      await cdp.waitDialogClosed('detalle member cerrado');
      await cdp.clickButton('Nueva tarjeta');
      await cdp.waitFor(`!!document.querySelector('#card-title')`, 'modal nueva tarjeta member');
      const memModal = await cdp.dialogText();
      const hasAssigneeField = await cdp.eval(`!!document.querySelector('#card-assignee')`);
      check('formulario de nueva tarjeta del member no tiene campo «Responsable»', !memModal.includes('Responsable') && !hasAssigneeField);
      await cdp.setInput('#card-title', cardMember);
      await cdp.selectCombo('card-category', propiaCat);
      await cdp.clickDialogButton('Crear tarjeta');
      await cdp.waitDialogClosed('modal nueva tarjeta member');
      for (let i = 0; i < 100 && !(await cdp.cardColumnHas('todo', cardMember)); i++) await sleep(150);
      const memCardText = await cdp.eval(`(() => {
        const b = [...document.querySelectorAll('.card__open')].find((x) => x.textContent.replace(/\\s+/g,' ').trim() === ${JSON.stringify(cardMember)});
        return b ? b.closest('article').innerText : '';
      })()`);
      check('member crea tarjeta asignada a sí mismo desde UI (con categoría disponible)', await cdp.cardColumnHas('todo', cardMember) && memCardText.includes(`Responsable: ${newEmail}`), memCardText.replace(/\n/g, ' | '));

      // Solicitudes del member
      await cdp.navigate(`${BASE}/t/${teamId}/solicitudes`);
      await cdp.waitFor(`document.body.innerText.includes('Solicitar categoría') && !!document.querySelector('#request-name')`, 'página Solicitudes member');
      const submitReq = async (name, reason) => {
        await cdp.setInput('#request-name', name);
        await cdp.setInput('#request-reason', reason);
        await cdp.clickButton('Enviar solicitud');
        await cdp.waitText('Solicitud enviada.', 'solicitud enviada');
        await cdp.waitRowText(name, 'Pendiente', `solicitud ${name} pendiente`);
      };
      await submitReq(reqApprove, 'Para probar aprobación');
      await submitReq(reqDup, 'Para probar duplicado');
      await submitReq(reqReject, 'Para probar rechazo');
      check('member envía 3 solicitudes de categoría desde UI y las ve Pendientes', (await cdp.bodyText()).includes('Mis solicitudes'));
      await cdp.logout();
    });

    await phase('4D. Lead: Solicitudes (aprobar, duplicado 409 sigue pendiente, rechazar)', async () => {
      await cdp.login(leadLoginEmail, PW);
      // Crear categoría con el mismo nombre que la solicitud Dup para forzar 409
      await cdp.navigate(`${BASE}/t/${teamId}/categorias`);
      await cdp.waitFor(`document.body.innerText.includes('Propias del equipo') && !!document.querySelector('#new-category-name')`, 'página Categorías para Dup');
      await cdp.setInput('#new-category-name', dupCat);
      await cdp.clickButton('Crear categoría');
      await cdp.waitRowText(dupCat, 'Activa', 'categoría Dup creada');

      await cdp.navigate(`${BASE}/t/${teamId}/solicitudes`);
      await cdp.waitFor(`document.body.innerText.includes('Solicitudes del equipo')`, 'bandeja solicitudes lead');
      await cdp.waitRowText(reqApprove, 'Pendiente', 'solicitud aprobar pendiente');
      await cdp.clickRowButton(reqApprove, 'Aprobar');
      await cdp.waitText('Solicitud aprobada.', 'aviso aprobar');
      await cdp.waitRowText(reqApprove, 'Aprobada', 'solicitud aprobada');
      check('lead aprueba solicitud: pasa a Aprobada y sin acciones', await cdp.rowHasButton(reqApprove, 'Aprobar') === false);

      await cdp.clickRowButton(reqDup, 'Aprobar');
      await cdp.waitText('sigue pendiente', 'aviso duplicado');
      await cdp.waitRowText(reqDup, 'Pendiente', 'solicitud dup sigue pendiente');
      await cdp.waitFor(`(() => {
        const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
        const rows = [...document.querySelectorAll('tr')].filter((r) => norm(r.innerText).includes(${JSON.stringify(reqDup)}));
        return rows.some((r) => [...r.querySelectorAll('button')].some((b) => !b.disabled && norm(b.textContent) === 'Aprobar'));
      })()`, 'solicitud dup con botón Aprobar habilitado');
      const dupAlert = await cdp.bodyText();
      check('aprobar solicitud con nombre duplicado: 409 visible y la solicitud sigue Pendiente con acciones', dupAlert.includes('Ya existe una categoría con ese nombre') && dupAlert.includes('CATEGORY_NAME_DUPLICATE') && (await cdp.rowHasButton(reqDup, 'Aprobar')), dupAlert.includes('CATEGORY_NAME_DUPLICATE') ? 'CATEGORY_NAME_DUPLICATE visible' : 'sin código en alerta');

      await cdp.clickRowButton(reqReject, 'Rechazar');
      await cdp.waitText('Solicitud rechazada.', 'aviso rechazar');
      await cdp.waitRowText(reqReject, 'Rechazada', 'solicitud rechazada');
      check('lead rechaza solicitud: pasa a Rechazada sin acciones', await cdp.rowHasButton(reqReject, 'Rechazar') === false);
      await cdp.logout();
    });

    await phase('4E. Member: ve el estado resuelto de sus solicitudes', async () => {
      await cdp.login(newEmail, MEMBER_PW);
      await cdp.navigate(`${BASE}/t/${teamId}/solicitudes`);
      await cdp.waitFor(`document.body.innerText.includes('Mis solicitudes')`, 'mis solicitudes member');
      await cdp.waitRowText(reqApprove, 'Aprobada', 'member ve Aprobada');
      await cdp.waitRowText(reqDup, 'Pendiente', 'member ve Pendiente');
      await cdp.waitRowText(reqReject, 'Rechazada', 'member ve Rechazada');
      check('member ve el estado final de sus solicitudes (Aprobada / Pendiente / Rechazada)', true);
      await cdp.logout();
    });

    // ============ 5E) Admin: emulación de solo lectura ============
    await phase('5E. Admin: Emulación solo lectura', async () => {
      await cdp.login(ADMIN_EMAIL, ADMIN_PASSWORD);
      await cdp.waitFor(`location.pathname === '/admin'`, 'admin /admin');
      await cdp.clickLink('Emulación');
      await cdp.waitFor(`location.pathname === '/admin/emulacion' && document.body.innerText.includes('Elegir a quién emular')`, 'página Emulación');
      await cdp.waitRowText(newEmail, 'Activa', 'member emulable en lista');
      await cdp.clickRowButton(newEmail, 'Iniciar emulación');
      await cdp.waitFor(`!!document.querySelector('.emulation-band') && document.querySelector('.emulation-band').innerText.includes('Emulando a ${newEmail} — solo lectura')`, 'banda de emulación', 15000);
      await cdp.waitText('Equipos para abrir el tablero', 'consola emulación activa');
      check('iniciar emulación sobre member: banda «Emulando a … — solo lectura» visible', true, (await cdp.eval(`document.querySelector('.emulation-band').innerText`)).replace(/\n/g, ' | '));
      await cdp.clickRowButton(teamName, 'Abrir tablero');
      await cdp.waitFor(`location.pathname === '/t/${teamId}' && !!document.querySelector('.board')`, 'tablero emulado', 15000);
      const emuInfo = await cdp.eval(`(() => {
        const band = document.querySelector('.emulation-band')?.innerText || '';
        const text = document.body.innerText;
        const btns = [...document.querySelectorAll('button')].filter((b) => b.getClientRects().length > 0).map((b) => (b.textContent || '').replace(/\\s+/g,' ').trim()).filter(Boolean);
        return { band, text, btns };
      })()`);
      check('tablero emulado: banda visible, aviso solo lectura y sin botón «Nueva tarjeta»', emuInfo.band.includes(`Emulando a ${newEmail} — solo lectura`) && emuInfo.text.includes('Solo lectura') && emuInfo.text.includes('Sólo sus tarjetas') && !emuInfo.btns.includes('Nueva tarjeta'));
      // Detalle sin controles de escritura
      const emuCard = (await cdp.eval(`!!document.querySelector('.card__open')`)) ? (await cdp.eval(`document.querySelector('.card__open').textContent.replace(/\\s+/g,' ').trim()`)) : null;
      if (emuCard) {
        await cdp.clickCard(emuCard);
        await cdp.waitFor(`document.querySelector('dialog[open]')?.innerText.includes('Detalle de tarjeta')`, 'detalle emulado');
        const dlgBtns = await cdp.eval(`[...document.querySelectorAll('dialog[open] button')].filter((b) => b.getClientRects().length > 0).map((b) => (b.textContent || '').replace(/\\s+/g,' ').trim()).filter(Boolean)`);
        check('detalle de tarjeta emulada sin controles de escritura (sólo Cerrar)', dlgBtns.length === 1 && dlgBtns[0] === 'Cerrar', JSON.stringify(dlgBtns));
        await cdp.clickDialogButton('Cerrar');
        await cdp.waitDialogClosed('detalle emulado cerrado');
      } else {
        check('detalle de tarjeta emulada sin controles de escritura (sólo Cerrar)', false, 'no hay tarjetas visibles');
      }
      // Salir de emulación
      await cdp.clickButton('Salir de emulación', { exact: false });
      await cdp.waitFor(`!document.querySelector('.emulation-band')`, 'banda desaparece al salir');
      await cdp.waitFor(`location.pathname.startsWith('/admin')`, 'vuelve a consola admin');
      const emuAfter = await cdp.eval(`(async () => { const r = await fetch('/api/me', { credentials: 'same-origin' }); const m = await r.json(); return m.emulation; })()`);
      check('salir de emulación deja /api/me emulation:null y vuelve a /admin', emuAfter === null, `emulation=${JSON.stringify(emuAfter)}`);
    });

    // ============ 6) LAYOUT 900×768 ============
    await phase('6A. Layout 900×768 admin ×5', async () => {
      await cdp.login(ADMIN_EMAIL, ADMIN_PASSWORD);
      await cdp.waitFor(`location.pathname === '/admin'`, 'admin /admin');
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: 900, height: 768, deviceScaleFactor: 1, mobile: false });
      await sleep(300);
      const pages = [
        ['/admin', 'Equipos registrados', 'admin Equipos'],
        ['/admin/cuentas', 'Cuentas registradas', 'admin Cuentas'],
        ['/admin/categorias', 'Catálogo global', 'admin Categorías globales'],
        ['/admin/auditoria', 'Movimientos', 'admin Log de auditoría'],
        ['/admin/emulacion', 'Elegir a quién emular', 'admin Emulación'],
      ];
      for (const [path, marker, label] of pages) {
        await cdp.navigate(`${BASE}${path}`);
        await cdp.waitFor(`location.pathname === ${JSON.stringify(path)} && document.body.innerText.includes(${JSON.stringify(marker)})`, `layout ${label}`);
        await sleep(150);
        const m = await cdp.eval(`({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, cw: document.documentElement.clientWidth })`);
        check(`Layout 900×768 sin scroll horizontal de página: ${label}`, m.sw <= m.iw, `scrollWidth=${m.sw} innerWidth=${m.iw}`);
      }
      await cdp.logout();
    });

    await phase('6B. Layout 900×768 lead: tablero, sprints, miembros, categorías, solicitudes', async () => {
      await cdp.login(leadLoginEmail, PW);
      await cdp.waitFor(`!!document.querySelector('#team-switch')`, 'shell lead');
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: 900, height: 768, deviceScaleFactor: 1, mobile: false });
      await sleep(300);
      const pages = [
        [`/t/${teamId}`, '.board', 'Tablero'],
        [`/t/${teamId}/sprints`, 'Sprint activo', 'Sprints'],
        [`/t/${teamId}/miembros`, 'Miembros del equipo', 'Miembros'],
        [`/t/${teamId}/categorias`, 'Propias del equipo', 'Categorías'],
        [`/t/${teamId}/solicitudes`, 'Solicitudes del equipo', 'Solicitudes'],
      ];
      for (const [path, marker, label] of pages) {
        await cdp.navigate(`${BASE}${path}`);
        if (marker.startsWith('.')) {
          await cdp.waitFor(`!!document.querySelector(${JSON.stringify(marker)}) && document.body.innerText.includes('Tablero')`, `layout ${label}`);
        } else {
          await cdp.waitFor(`document.body.innerText.includes(${JSON.stringify(marker)})`, `layout ${label}`);
        }
        await sleep(150);
        const m = await cdp.eval(`({ sw: document.documentElement.scrollWidth, iw: window.innerWidth, cw: document.documentElement.clientWidth })`);
        check(`Layout 900×768 sin scroll horizontal de página: ${label}`, m.sw <= m.iw, `scrollWidth=${m.sw} innerWidth=${m.iw}`);
      }
      await cdp.logout();
    });
  } finally {
    try { if (ws) ws.close(); } catch { /* ignore */ }
    try {
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
      else proc.kill('SIGKILL');
    } catch { /* ignore */ }
    await sleep(400);
    try { rmSync(userDataDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }

  const passCount = checks.filter((c) => c.pass).length;
  const failCount = checks.length - passCount;
  console.log('');
  if (failed.length) {
    console.log('Fases abortadas:');
    for (const f of failed) console.log(`  - ${f}`);
  }
  console.log(`Resumen P-19 UI: ${passCount}/${checks.length} PASS (${failCount} FAIL) · total=${((Date.now() - t0) / 1000).toFixed(1)}s`);
  console.log(`RESULTADO: ${failCount === 0 ? 'PASS' : 'FAIL'}`);
  if (failCount > 0) process.exitCode = 1;
}

function locationPath(url) {
  return String(url).split('?')[0];
}

main().catch((e) => {
  console.error('');
  console.error('FALLO P-19 UI:', e && e.message ? e.message : e);
  process.exit(1);
});
