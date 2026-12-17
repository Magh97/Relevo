import { useEffect } from 'react';
import { Link, useRouter } from '../router/Router.jsx';
import { useSession } from '../session/SessionContext.jsx';
import {
  ADMIN_SECTIONS,
  adminSectionById,
  readRememberedTeam,
  resolveInitialPath,
} from '../lib/navigation.js';
import { Icon } from '../components/Icon.jsx';
import { UserMenu } from '../components/UserMenu.jsx';
import { EmulationBand } from '../components/EmulationBand.jsx';
import { LoadingScreen } from '../components/LoadingScreen.jsx';
import AdminTeamsPage from './AdminTeamsPage.jsx';
import AdminUsersPage from './AdminUsersPage.jsx';
import AdminCategoriesPage from './AdminCategoriesPage.jsx';
import AdminAuditPage from './AdminAuditPage.jsx';
import AdminEmulationPage from './AdminEmulationPage.jsx';

const ADMIN_ICONS = {
  equipos: 'building',
  cuentas: 'users',
  categorias: 'tag',
  auditoria: 'history',
  emulacion: 'eye',
};

export default function AdminShell({ section }) {
  const session = useSession();
  const { navigate } = useRouter();
  const me = session.me;
  const active = adminSectionById(section);

  let redirectTo = null;
  if (!me) {
    redirectTo = '/login';
  } else if (!me.isAdmin) {
    redirectTo = resolveInitialPath(me, readRememberedTeam());
  } else if (!active) {
    redirectTo = '/admin';
  }

  useEffect(() => {
    if (redirectTo) navigate(redirectTo, { replace: true });
  }, [redirectTo, navigate]);

  if (redirectTo || !active) {
    return <LoadingScreen text="Redirigiendo…" />;
  }

  return (
    <div className={me.emulation ? 'has-emulation' : undefined}>
      <EmulationBand emulation={me.emulation} onExit={() => session.closeEmulation()} />
      <header className="topbar">
        <Link className="wordmark" to="/admin">Tablero</Link>
        <span className="tag tag--muted">Administración</span>
        <div className="topbar__right">
          <UserMenu email={me.email} onLogout={() => session.logout()} />
        </div>
      </header>

      <div className={`admin-shell${me.emulation ? ' has-emulation' : ''}`}>
        <aside className="sidebar" aria-label="Navegación de administración">
          <p className="sidebar__title">Consola</p>
          {ADMIN_SECTIONS.map((item) => (
            <Link key={item.id} to={item.path} aria-current={item.id === active.id ? 'page' : undefined}>
              <Icon name={ADMIN_ICONS[item.id]} />
              {item.label}
            </Link>
          ))}
          <p className="sidebar__foot">
            {me.email}
            <br />
            Sin acceso al tablero salvo emulación de solo lectura.
          </p>
        </aside>

        <main id="contenido" className="admin-main">
          {active.id === 'equipos' && <AdminTeamsPage />}
          {active.id === 'cuentas' && <AdminUsersPage />}
          {active.id === 'categorias' && <AdminCategoriesPage />}
          {active.id === 'auditoria' && <AdminAuditPage />}
          {active.id === 'emulacion' && <AdminEmulationPage />}
        </main>
      </div>
    </div>
  );
}
