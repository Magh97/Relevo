import { vi } from 'vitest';

export function jsonResponse(status, body, contentType = 'application/json') {
  const raw = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name) => (String(name).toLowerCase() === 'content-type' ? contentType : null),
    },
    text: async () => raw,
    json: async () => {
      if (body === undefined) throw new Error('Respuesta sin cuerpo');
      return typeof body === 'string' ? JSON.parse(body) : body;
    },
  };
}

export function problemResponse(status, code, title, detail, errors) {
  return jsonResponse(
    status,
    {
      type: 'about:blank',
      title,
      status,
      code,
      detail,
      ...(errors ? { errors } : {}),
    },
    'application/problem+json',
  );
}

/**
 * Mock de fetch para la app: por defecto /api/setup/status responde
 * { initialized: true } y /api/me responde 401 (anónimo).
 */
export function createFetchMock({
  setupStatus = { initialized: true },
  setupStatusResponses,
  completeHandler,
  me,
  handlers = {},
} = {}) {
  let statusIndex = 0;

  return vi.fn(async (url, options = {}) => {
    const method = String(options.method || 'GET').toUpperCase();
    const key = `${method} ${String(url)}`;

    if (key === 'GET /api/setup/status') {
      if (Array.isArray(setupStatusResponses)) {
        const next = setupStatusResponses[Math.min(statusIndex, setupStatusResponses.length - 1)];
        statusIndex += 1;
        if (typeof next === 'function') return next(url, options);
        if (next instanceof Error) throw next;
        return next;
      }
      return jsonResponse(200, setupStatus);
    }

    if (key === 'POST /api/setup/complete' && completeHandler) {
      return completeHandler(url, options);
    }

    if (handlers[key]) {
      return typeof handlers[key] === 'function' ? handlers[key](url, options) : handlers[key];
    }

    if (key === 'GET /api/me') {
      if (me === undefined) {
        return problemResponse(401, 'AUTH_REQUIRED', 'Sesión requerida', 'Inicie sesión.');
      }
      return jsonResponse(200, me);
    }

    if (handlers.default) {
      return handlers.default(url, options);
    }

    throw new Error(`Fetch no configurado en el test: ${key}`);
  });
}
