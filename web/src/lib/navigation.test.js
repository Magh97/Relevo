import { describe, expect, it } from 'vitest';
import {
  adminSectionById,
  resolveInitialPath,
  sectionFromSegment,
  teamPath,
  teamSections,
} from './navigation.js';
import { matchRoute } from '../router/routes.js';

const meBase = {
  isAdmin: false,
  memberships: [
    { teamId: 'team-1', teamName: 'Ventas', timezone: 'America/Mexico_City', role: 'lead' },
    { teamId: 'team-2', teamName: 'Soporte', timezone: 'America/Mexico_City', role: 'member' },
  ],
};

describe('teamSections', () => {
  it('member ve Tablero y Solicitudes', () => {
    expect(teamSections('member').map((s) => s.id)).toEqual(['board', 'requests']);
  });

  it('lead ve Tablero, Sprints, Miembros, Categorías y Solicitudes', () => {
    expect(teamSections('lead').map((s) => s.id)).toEqual(['board', 'sprints', 'members', 'categories', 'requests']);
  });
});

describe('resolveInitialPath', () => {
  it('admin sin membresías va a /admin', () => {
    expect(resolveInitialPath({ isAdmin: true, memberships: [] })).toBe('/admin');
  });

  it('usuario con membresías va a su primer equipo', () => {
    expect(resolveInitialPath(meBase)).toBe('/t/team-1');
  });

  it('respeta el último equipo recordado si sigue en sus membresías', () => {
    expect(resolveInitialPath(meBase, 'team-2')).toBe('/t/team-2');
  });

  it('ignora un equipo recordado que ya no pertenece', () => {
    expect(resolveInitialPath(meBase, 'team-ajeno')).toBe('/t/team-1');
  });

  it('no-admin sin membresías va a /sin-equipos', () => {
    expect(resolveInitialPath({ isAdmin: false, memberships: [] })).toBe('/sin-equipos');
  });

  it('sin sesión va a /login', () => {
    expect(resolveInitialPath(null)).toBe('/login');
  });
});

describe('rutas y secciones', () => {
  it('mapea segmentos de secciones de equipo', () => {
    expect(sectionFromSegment('')).toBe('board');
    expect(sectionFromSegment('sprints')).toBe('sprints');
    expect(sectionFromSegment('miembros')).toBe('members');
    expect(sectionFromSegment('categorias')).toBe('categories');
    expect(sectionFromSegment('solicitudes')).toBe('requests');
    expect(sectionFromSegment('desconocida')).toBeNull();
  });

  it('construye rutas de equipo', () => {
    expect(teamPath('team-1')).toBe('/t/team-1');
    expect(teamPath('team-1', 'sprints')).toBe('/t/team-1/sprints');
    expect(teamPath('team-1', 'members')).toBe('/t/team-1/miembros');
  });

  it('reconoce rutas públicas, de equipo y de admin', () => {
    expect(matchRoute('/')).toEqual({ name: 'root' });
    expect(matchRoute('/login')).toEqual({ name: 'login' });
    expect(matchRoute('/setup')).toEqual({ name: 'setup' });
    expect(matchRoute('/setup/')).toEqual({ name: 'setup' });
    expect(matchRoute('/invite/abc-123')).toEqual({ name: 'invite', token: 'abc-123' });
    expect(matchRoute('/t/team-1')).toEqual({ name: 'team', teamId: 'team-1', segment: '' });
    expect(matchRoute('/t/team-1/sprints')).toEqual({ name: 'team', teamId: 'team-1', segment: 'sprints' });
    expect(matchRoute('/admin')).toEqual({ name: 'admin', section: 'equipos' });
    expect(matchRoute('/admin/cuentas')).toEqual({ name: 'admin', section: 'cuentas' });
    expect(matchRoute('/ruta-rara')).toEqual({ name: 'unknown', path: '/ruta-rara' });
  });

  it('reconoce secciones admin', () => {
    expect(adminSectionById('equipos')?.label).toBe('Equipos');
    expect(adminSectionById('cuentas')?.path).toBe('/admin/cuentas');
    expect(adminSectionById('no-existe')).toBeNull();
  });
});
