import { useCallback, useEffect, useState } from 'react';
import { useSession } from '../session/SessionContext.jsx';
import { useRouter } from '../router/Router.jsx';
import { describeError } from '../lib/api.js';
import { auditEntityLabel, emulateTargetOptions } from '../lib/admin.js';
import { Alert } from '../components/Alert.jsx';
import { Icon } from '../components/Icon.jsx';
import { ToastRegion } from '../components/ToastRegion.jsx';

export default function AdminEmulationPage() {
  const session = useSession();
  const { authedRequest } = session;
  const { navigate } = useRouter();
  const me = session.me;
  const [users, setUsers] = useState([]);
  const [teams, setTeams] = useState([]);
  const [loadState, setLoadState] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [toast, setToast] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [userList, teamList] = await Promise.all([
        authedRequest('/admin/users'),
        authedRequest('/admin/teams'),
      ]);
      setUsers(Array.isArray(userList) ? userList : []);
      setTeams(Array.isArray(teamList) ? teamList : []);
      setLoadState('ready');
      setLoadError(null);
    } catch (err) {
      if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
      setLoadError(describeError(err));
      setLoadState((current) => (current === 'ready' ? 'ready' : 'error'));
    }
  }, [authedRequest]);

  useEffect(() => {
    setLoadState('loading');
    setLoadError(null);
    setActionError(null);
    setToast(null);
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!toast) return undefined;
    const id = window.setTimeout(() => setToast(null), 7000);
    return () => window.clearTimeout(id);
  }, [toast]);

  const handleStart = async (target) => {
    setActionError(null);
    setToast(null);
    setBusyId(target.id);
    try {
      await authedRequest('/admin/emulations', {
        method: 'POST',
        body: { targetUserId: target.id },
      });
      const fresh = await authedRequest('/me');
      session.setMe(fresh);
      setToast(`Emulación iniciada como ${target.email}.`);
    } catch (err) {
      if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
      const described = describeError(err);
      setActionError(described);
      if (['EMULATION_ALREADY_OPEN', 'EMULATION_READ_ONLY'].includes(err?.code)) {
        try {
          const fresh = await authedRequest('/me');
          session.setMe(fresh);
        } catch {
          // Se conserva el error mostrado.
        }
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleRetry = () => {
    setLoadState('loading');
    setLoadError(null);
    loadData();
  };

  const targets = emulateTargetOptions(users);
  const emulation = me?.emulation ?? null;

  return (
    <div className="admin-page">
      <div className="page-head">
        <div>
          <p className="label">Consola de administración</p>
          <h1>Emulación</h1>
          <p>Inicie una emulación de solo lectura para revisar el tablero como lo ve un member o un lead. El inicio y el fin quedan registrados en el log de auditoría; no se puede emular a otro administrador.</p>
        </div>
      </div>

      <ToastRegion message={toast} />

      <div className="admin-stack">
        <Alert
          tone="info"
          title="La emulación es de solo lectura."
          text="Durante la emulación no hay controles de escritura en el tablero. La única escritura permitida es salir de la emulación (y cerrar sesión). La sesión de emulación se abre y se cierra en el log."
        />

        {actionError && (
          <div className="lead-notice">
            <Alert tone="error" title={actionError.title} text={actionError.text} detail={actionError.detail} errors={actionError.errors} />
            <button type="button" className="btn btn--sm" onClick={() => setActionError(null)}>Cerrar aviso</button>
          </div>
        )}

        {loadState === 'loading' && <p role="status" aria-live="polite" className="placeholder-note">Cargando datos de emulación…</p>}
        {loadState === 'error' && loadError && (
          <div className="lead-notice">
            <Alert tone="error" title={loadError.title} text={loadError.text} detail={loadError.detail} errors={loadError.errors} />
            <button type="button" className="btn" onClick={handleRetry}>Reintentar</button>
          </div>
        )}

        {loadState === 'ready' && emulation && (
          <section className="panel panel--primary" aria-labelledby="h-equipos-emulacion">
            <div className="panel__head">
              <div className="panel__titles">
                <p className="panel__label">01 / Emulación activa</p>
                <h2 className="panel__title" id="h-equipos-emulacion">Equipos para abrir el tablero</h2>
              </div>
              <span className="tag tag--info"><Icon name="eye" /> Solo lectura</span>
            </div>
            <div className="panel__body panel__body--flush">
              <p className="placeholder-note">
                Emulación abierta como <strong>{emulation.targetEmail}</strong>. Elija un equipo para abrir su tablero en modo de solo lectura. Para terminar, use «Salir de emulación» en la banda superior.
              </p>
              {teams.length === 0 ? (
                <div className="empty">
                  <p className="empty__title">No hay equipos registrados.</p>
                  <p className="empty__text">Cree un equipo desde la sección Equipos para poder abrir un tablero.</p>
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <caption className="sr-only">Equipos disponibles para abrir el tablero emulado</caption>
                    <thead>
                      <tr>
                        <th scope="col">Equipo</th>
                        <th scope="col">Zona horaria</th>
                        <th scope="col">Acción</th>
                      </tr>
                    </thead>
                    <tbody>
                      {teams.map((team) => (
                        <tr key={team.id}>
                          <td className="strong">{team.name}</td>
                          <td className="mono small">{team.timezone}</td>
                          <td className="cell-actions">
                            <button
                              type="button"
                              className="btn btn--sm btn--primary"
                              onClick={() => navigate(`/t/${team.id}`)}
                            >
                              <Icon name="play" />
                              Abrir tablero
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="panel__foot">
              Si la cuenta emulada no pertenece al equipo elegido, el tablero mostrará el aviso correspondiente y podrá volver a esta consola.
            </div>
          </section>
        )}

        {loadState === 'ready' && !emulation && (
          <section className="panel panel--primary" aria-labelledby="h-elegir-emular">
            <div className="panel__head">
              <div className="panel__titles">
                <p className="panel__label">01 / Usuarios emulables</p>
                <h2 className="panel__title" id="h-elegir-emular">Elegir a quién emular</h2>
              </div>
              <span className="tag tag--muted">Member o lead</span>
            </div>
            <div className="panel__body panel__body--flush">
              {targets.length === 0 ? (
                <div className="empty">
                  <p className="empty__title">No hay cuentas emulables.</p>
                  <p className="empty__text">Se requiere una cuenta activa no administradora con al menos una membresía.</p>
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <caption className="sr-only">Usuarios member y lead disponibles para emulación de solo lectura</caption>
                    <thead>
                      <tr>
                        <th scope="col">Usuario</th>
                        <th scope="col">Estado</th>
                        <th scope="col">Acción</th>
                      </tr>
                    </thead>
                    <tbody>
                      {targets.map((user) => {
                        const busy = busyId === user.id;
                        return (
                          <tr key={user.id}>
                            <td className="mono small strong">{user.email}</td>
                            <td>
                              <span className={`tag ${user.isActive ? 'tag--ok' : 'tag--muted'}`}>
                                {user.isActive ? 'Activa' : 'Inactiva'}
                              </span>
                            </td>
                            <td className="cell-actions">
                              <button
                                type="button"
                                className="btn btn--sm btn--primary"
                                onClick={() => handleStart(user)}
                                disabled={Boolean(busyId)}
                                aria-busy={busy || undefined}
                              >
                                <Icon name="play" />
                                {busy ? 'Iniciando…' : 'Iniciar emulación'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="panel__foot">
              Las cuentas de administración no se pueden emular. El objetivo debe estar activo y pertenecer al menos a un equipo; el servidor lo valida al iniciar. El inicio y el fin quedan en el log de auditoría como {auditEntityLabel('emulation_session')}.
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
