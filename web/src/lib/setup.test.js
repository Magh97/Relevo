import { describe, expect, it } from 'vitest';
import {
  mapServerFieldErrors,
  normalizeBaseUrl,
  normalizeEmail,
  validateAccount,
  validateAllSetupFields,
  validateEmail,
  validatePassword,
  validatePasswordConfirm,
  validateSetupToken,
} from './setup.js';

describe('validaciones de configuración inicial', () => {
  it('valida correo y lo normaliza a minúsculas', () => {
    expect(validateEmail('')).toContain('obligatorio');
    expect(validateEmail('admin@ejemplo')).toContain('formato');
    expect(validateEmail('admin@ejemplo.test')).toBe('');
    expect(normalizeEmail('  Admin@Ejemplo.Test ')).toBe('admin@ejemplo.test');
  });

  it('exige contraseña de al menos 12 caracteres y confirmación coincidente', () => {
    expect(validatePassword('')).toContain('obligatoria');
    expect(validatePassword('corta')).toBe('La contraseña debe tener al menos 12 caracteres.');
    expect(validatePassword('contrasena-larga')).toBe('');
    expect(validatePasswordConfirm('contrasena-larga', '')).toContain('Confirme');
    expect(validatePasswordConfirm('contrasena-larga', 'otra-cosa')).toContain('no coinciden');
    expect(validatePasswordConfirm('contrasena-larga', 'contrasena-larga')).toBe('');
  });

  it('valida token obligatorio y cuenta completa', () => {
    expect(validateSetupToken('   ')).toContain('obligatoria');
    expect(validateSetupToken('abc')).toBe('');
    const errors = validateAccount({ email: 'mal', password: 'x', passwordConfirm: 'y' });
    expect(errors).toHaveProperty('email');
    expect(errors).toHaveProperty('password');
    expect(errors).toHaveProperty('passwordConfirm');
  });

  it('normaliza URL absoluta http/https sin ruta, query, fragmento ni credenciales', () => {
    expect(normalizeBaseUrl('https://relevo.ejemplo.test/')).toEqual({
      normalized: 'https://relevo.ejemplo.test',
      error: '',
    });
    expect(normalizeBaseUrl('HTTP://Localhost:8080/')).toEqual({
      normalized: 'http://localhost:8080',
      error: '',
    });
    expect(normalizeBaseUrl('https://relevo.ejemplo.test/ruta').error).toContain('ruta');
    expect(normalizeBaseUrl('https://relevo.ejemplo.test?x=1').error).toBeTruthy();
    expect(normalizeBaseUrl('https://relevo.ejemplo.test#x').error).toBeTruthy();
    expect(normalizeBaseUrl('https://user:pass@relevo.ejemplo.test').error).toContain('credenciales');
    expect(normalizeBaseUrl('ftp://relevo.ejemplo.test').error).toBeTruthy();
    expect(normalizeBaseUrl('relevo.ejemplo.test').error).toBeTruthy();
    expect(normalizeBaseUrl(`https://${'a'.repeat(200)}.test`).error).toContain('200');
  });

  it('mapea errores de servidor por campo y valida el conjunto completo', () => {
    expect(mapServerFieldErrors([
      { field: 'email', message: 'Email inválido' },
      { field: 'baseUrl', message: 'URL inválida' },
      { field: 'otro', message: 'Ignorar' },
    ])).toEqual({ email: 'Email inválido', baseUrl: 'URL inválida' });

    const { errors, normalizedBaseUrl } = validateAllSetupFields({
      setupToken: 'clave',
      email: 'admin@ejemplo.test',
      password: 'contrasena-larga',
      passwordConfirm: 'contrasena-larga',
      baseUrl: 'https://relevo.ejemplo.test/',
    });
    expect(errors).toEqual({});
    expect(normalizedBaseUrl).toBe('https://relevo.ejemplo.test');
  });
});
