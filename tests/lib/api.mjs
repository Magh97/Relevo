// Cliente HTTP mínimo (fetch nativo de Node 18+, sin dependencias) con cookie de sesión.
// Uso exclusivo de las suites de P-17 (tests/). No toca datos demo: cada suite crea su propio sufijo.

export const BASE_URL = process.env.BASE_URL || 'http://localhost:8080';
export const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@example.com';
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin-dev-password';

export function makeRunId(prefix = 'p17') {
  const t = Date.now().toString(36);
  const r = Math.random().toString(36).slice(2, 6);
  return `${prefix}-${t}-${r}`;
}

export class ApiClient {
  constructor(baseUrl = BASE_URL) {
    this.baseUrl = baseUrl;
    this.cookie = null;
  }

  async request(method, path, body, opts = {}) {
    const headers = { ...(opts.headers || {}) };
    if (this.cookie) headers.Cookie = this.cookie;
    let payload;
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(this.baseUrl + path, { method, headers, body: payload, redirect: 'manual' });
    const setCookies =
      typeof res.headers.getSetCookie === 'function'
        ? res.headers.getSetCookie()
        : res.headers.get('set-cookie')
          ? [res.headers.get('set-cookie')]
          : [];
    for (const sc of setCookies) {
      const m = /tablero_session=([^;]*)/.exec(sc);
      if (m) this.cookie = m[1] ? `tablero_session=${m[1]}` : null;
    }
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      /* respuesta no JSON (p. ej. 204 vacío) */
    }
    return { status: res.status, json, text, code: json && json.code ? json.code : null };
  }

  get(path, opts) {
    return this.request('GET', path, undefined, opts);
  }
  post(path, body, opts) {
    return this.request('POST', path, body ?? {}, opts);
  }
  patch(path, body, opts) {
    return this.request('PATCH', path, body ?? {}, opts);
  }
  put(path, body, opts) {
    return this.request('PUT', path, body ?? {}, opts);
  }
  del(path, opts) {
    return this.request('DELETE', path, undefined, opts);
  }

  async login(email, password) {
    const res = await this.post('/api/auth/login', { email, password });
    if (res.status !== 200) {
      throw new Error(`login ${email} falló: HTTP ${res.status} ${res.text.slice(0, 200)}`);
    }
    return res.json;
  }
}

// Fecha calendario YYYY-MM-DD en una zona IANA (por defecto la del equipo de pruebas).
export function localDate(timeZone = 'America/Mexico_City', date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function shiftDate(yyyyMmDd, days) {
  const d = new Date(`${yyyyMmDd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Helpers de aserción para las suites.
export function expectStatus(res, expected, label) {
  const list = Array.isArray(expected) ? expected : [expected];
  if (!list.includes(res.status)) {
    throw new Error(`${label}: HTTP ${res.status} (esperado ${list.join('/')}) body=${res.text.slice(0, 300)}`);
  }
}

export function expect(cond, message) {
  if (!cond) throw new Error(message);
}
