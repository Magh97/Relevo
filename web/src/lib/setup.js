/** Lógica pura de la configuración inicial (/setup). */

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_BASE_URL_LENGTH = 200;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email) {
  return String(email ?? '').trim().toLowerCase();
}

export function validateEmail(email) {
  const value = String(email ?? '').trim();
  if (!value) return 'El correo electrónico es obligatorio.';
  if (value.length > 320 || !EMAIL_RE.test(value)) {
    return 'El formato del correo electrónico no es válido.';
  }
  return '';
}

export function validatePassword(password) {
  const value = String(password ?? '');
  if (!value) return 'La contraseña es obligatoria.';
  if (value.length < MIN_PASSWORD_LENGTH) {
    return `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  }
  return '';
}

export function validatePasswordConfirm(password, confirm) {
  const value = String(confirm ?? '');
  if (!value) return 'Confirme la contraseña.';
  if (String(password ?? '') !== value) {
    return 'Las contraseñas no coinciden. Escriba la misma contraseña en ambos campos.';
  }
  return '';
}

export const BASE_URL_ERROR =
  'La dirección no es válida. Escriba una URL absoluta con http o https, sin ruta, parámetros ni barra final.';

/**
 * Valida y normaliza la dirección pública de la instancia.
 * Reglas equivalentes a SetupValidation.NormalizeBaseUrl del backend.
 * Devuelve { normalized, error }.
 */
export function normalizeBaseUrl(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) {
    return { normalized: null, error: 'La dirección de la instancia es obligatoria.' };
  }
  if (trimmed.length > MAX_BASE_URL_LENGTH) {
    return {
      normalized: null,
      error: `La dirección de la instancia no puede superar ${MAX_BASE_URL_LENGTH} caracteres.`,
    };
  }
  if (/\s/.test(trimmed) || trimmed.includes('?') || trimmed.includes('#')) {
    return { normalized: null, error: BASE_URL_ERROR };
  }

  let url;
  try {
    url = new URL(trimmed);
  } catch {
    return { normalized: null, error: BASE_URL_ERROR };
  }

  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname) {
    return { normalized: null, error: BASE_URL_ERROR };
  }
  if (url.username || url.password || trimmed.includes('@')) {
    return { normalized: null, error: 'La dirección no puede incluir credenciales.' };
  }
  if (url.pathname !== '/') {
    return { normalized: null, error: 'La dirección no puede incluir una ruta.' };
  }

  const normalized = `${url.protocol}//${url.host}`.toLowerCase();
  if (normalized.length > MAX_BASE_URL_LENGTH) {
    return {
      normalized: null,
      error: `La dirección de la instancia no puede superar ${MAX_BASE_URL_LENGTH} caracteres.`,
    };
  }
  return { normalized, error: '' };
}

export function validateSetupToken(token) {
  if (!String(token ?? '').trim()) return 'La clave de instalación es obligatoria.';
  return '';
}

export function validateAccount({ email, password, passwordConfirm }) {
  const errors = {};
  const emailError = validateEmail(email);
  if (emailError) errors.email = emailError;
  const passwordError = validatePassword(password);
  if (passwordError) errors.password = passwordError;
  const confirmError = validatePasswordConfirm(password, passwordConfirm);
  if (confirmError) errors.passwordConfirm = confirmError;
  return errors;
}

/** Errores de campos devueltos por 422, limitados a los campos del wizard. */
export function mapServerFieldErrors(errors) {
  const mapped = {};
  if (!Array.isArray(errors)) return mapped;
  const allowed = new Set(['email', 'password', 'baseUrl', 'setupToken']);
  for (const item of errors) {
    if (!item || typeof item.field !== 'string') continue;
    const field = item.field === 'passwordConfirm' || item.field === 'confirm'
      ? 'passwordConfirm'
      : item.field;
    if (!allowed.has(field) && field !== 'passwordConfirm') continue;
    if (!mapped[field]) mapped[field] = item.message || 'El valor no es válido.';
  }
  return mapped;
}

export function validateAllSetupFields({ setupToken, email, password, passwordConfirm, baseUrl }) {
  const errors = {};
  const tokenError = validateSetupToken(setupToken);
  if (tokenError) errors.setupToken = tokenError;
  Object.assign(errors, validateAccount({ email, password, passwordConfirm }));
  const { normalized, error } = normalizeBaseUrl(baseUrl);
  if (error) errors.baseUrl = error;
  return { errors, normalizedBaseUrl: normalized };
}
