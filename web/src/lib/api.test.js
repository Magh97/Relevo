import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest, describeError } from './api.js';

function mockResponse({ ok = false, status = 400, body, contentType = 'application/problem+json' }) {
  return {
    ok,
    status,
    headers: {
      get: (name) => (String(name).toLowerCase() === 'content-type' ? contentType : null),
    },
    text: async () => {
      if (body === undefined) return '';
      return typeof body === 'string' ? body : JSON.stringify(body);
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('describeError', () => {
  it('traduce códigos conocidos a mensajes formales sin ocultar el detalle técnico', () => {
    const error = new ApiError({
      status: 401,
      code: 'INVALID_CREDENTIALS',
      title: 'Credenciales inválidas',
      detail: 'Email o contraseña incorrectos.',
      contentType: 'application/problem+json',
    });
    const described = describeError(error);
    expect(described.title).toBe('El correo o la contraseña no son correctos.');
    expect(described.text).toBe('Verifique los datos e intente nuevamente.');
    expect(described.detail).toContain('401');
    expect(described.detail).toContain('INVALID_CREDENTIALS');
    expect(described.detail).toContain('application/problem+json');
    expect(described.detail).toContain('Email o contraseña incorrectos.');
  });

  it('mapea códigos de invitación y sesión', () => {
    expect(describeError(new ApiError({ status: 409, code: 'INVITATION_EXPIRED' })).title).toBe('La invitación venció.');
    expect(describeError(new ApiError({ status: 409, code: 'INVITATION_REVOKED' })).title).toBe('La invitación fue revocada.');
    expect(describeError(new ApiError({ status: 409, code: 'INVITATION_USED' })).title).toBe('La invitación ya fue utilizada.');
    expect(describeError(new ApiError({ status: 401, code: 'EMAIL_MISMATCH' })).title).toContain('otro correo');
    expect(describeError(new ApiError({ status: 401, code: 'AUTH_REQUIRED' })).title).toBe('La sesión expiró.');
    expect(describeError(new ApiError({ status: 409, code: 'ALREADY_MEMBER' })).title).toContain('ya pertenece');
    expect(describeError(new ApiError({ status: 409, code: 'ADMIN_CANNOT_JOIN' })).title).toContain('administración');
  });

  it('usa el título y detalle del backend cuando el código es desconocido', () => {
    const described = describeError(new ApiError({
      status: 418,
      code: 'CODIGO_RARO',
      title: 'Título del servidor',
      detail: 'Detalle del servidor',
      errors: [{ field: 'email', message: 'Formato inválido' }],
    }));
    expect(described.title).toBe('Título del servidor');
    expect(described.text).toBe('Detalle del servidor');
    expect(described.errors).toEqual([{ field: 'email', message: 'Formato inválido' }]);
  });
});

describe('apiRequest', () => {
  it('envía credenciales same-origin y parsea application/problem+json a ApiError', async () => {
    const fetchMock = vi.fn().mockResolvedValue(mockResponse({
      status: 401,
      body: {
        type: 'about:blank',
        title: 'Credenciales inválidas',
        status: 401,
        code: 'INVALID_CREDENTIALS',
        detail: 'Email o contraseña incorrectos.',
      },
    }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiRequest('/auth/login', { method: 'POST', body: { email: 'a@b.test', password: 'x' } }))
      .rejects.toMatchObject({
        name: 'ApiError',
        status: 401,
        code: 'INVALID_CREDENTIALS',
        detail: 'Email o contraseña incorrectos.',
      });

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/login', expect.objectContaining({
      method: 'POST',
      credentials: 'same-origin',
    }));
  });

  it('devuelve el JSON en respuestas exitosas y null en 204', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(mockResponse({ ok: true, status: 200, body: { status: 'ok' }, contentType: 'application/json' }))
      .mockResolvedValueOnce(mockResponse({ ok: true, status: 204, body: undefined })));

    await expect(apiRequest('/health')).resolves.toEqual({ status: 'ok' });
    await expect(apiRequest('/auth/logout', { method: 'POST' })).resolves.toBeNull();
  });

  it('convierte un fallo de red en ApiError NETWORK_ERROR', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(apiRequest('/me')).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });
});
