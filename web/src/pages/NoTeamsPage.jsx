import { useEffect } from 'react';
import { Link, useRouter } from '../router/Router.jsx';
import { useSession } from '../session/SessionContext.jsx';
import { readRememberedTeam, resolveInitialPath } from '../lib/navigation.js';
import { UserMenu } from '../components/UserMenu.jsx';
import { EmulationBand } from '../components/EmulationBand.jsx';
import { LoadingScreen } from '../components/LoadingScreen.jsx';

export default function NoTeamsPage() {
  const session = useSession();
  const { navigate } = useRouter();
  const me = session.me;

  let redirectTo = null;
  if (!me) redirectTo = '/login';
  else if (me.isAdmin && me.memberships.length === 0) redirectTo = '/admin';
  else if (me.memberships.length > 0) redirectTo = resolveInitialPath(me, readRememberedTeam());

  useEffect(() => {
    if (redirectTo) navigate(redirectTo, { replace: true });
  }, [redirectTo, navigate]);

  if (redirectTo || !me) {
    return <LoadingScreen text="Redirigiendo…" />;
  }

  return (
    <div className={me.emulation ? 'has-emulation' : undefined}>
      <EmulationBand emulation={me.emulation} onExit={() => session.closeEmulation()} />
      <header className="topbar">
        <Link className="wordmark" to="/">Tablero</Link>
        <div className="topbar__right">
          <UserMenu email={me.email} onLogout={() => session.logout()} />
        </div>
      </header>
      <main id="contenido" className="page">
        <div className="page-head">
          <div>
            <p className="label">Cuenta</p>
            <h1>Aún no pertenece a ningún equipo</h1>
            <p>Cuando un lead lo invite a un equipo, la membresía aparecerá en esta cuenta.</p>
          </div>
        </div>
        <section className="panel panel--primary" aria-labelledby="no-teams-title">
          <div className="panel__head">
            <div className="panel__titles">
              <p className="panel__label">Equipos</p>
              <h2 className="panel__title" id="no-teams-title">Sin equipos asignados</h2>
            </div>
          </div>
          <div className="panel__body">
            <p className="placeholder-note">
              Solicite una invitación al lead del equipo o contacte a administración.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
