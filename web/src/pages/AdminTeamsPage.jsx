import { useCallback, useEffect, useState } from 'react';
import { useSession } from '../session/SessionContext.jsx';
import { describeError } from '../lib/api.js';
import {
  leadCandidateOptions,
  leadTeamActions,
  promoteSuccessorConfirmText,
  retireSuccessorConfirmText,
  timezoneOptions,
} from '../lib/admin.js';
import { Alert } from '../components/Alert.jsx';
import { Combobox } from '../components/Combobox.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { Icon } from '../components/Icon.jsx';
import { Modal } from '../components/Modal.jsx';
import { ToastRegion } from '../components/ToastRegion.jsx';

function FieldError({ id, message }) {
  if (!message) return null;
  return (
    <p className="field__error" id={id}>
      <Icon name="alert" />
      {message}
    </p>
  );
}

function LeadAssignDialog({ mode, team, users, excludeUserId, onClose, onSaved, authedRequest }) {
  const [userId, setUserId] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const options = leadCandidateOptions(users, { excludeUserId });
  const isPrincipal = mode === 'principal';

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!userId) {
      setFieldError('Seleccione una cuenta.');
      return;
    }
    setFieldError('');
    setError(null);
    setBusy(true);
    try {
      await authedRequest(`/admin/teams/${team.id}/leads`, {
        method: 'POST',
        body: { userId, kind: isPrincipal ? 'principal' : 'sucesor' },
      });
      await onSaved(isPrincipal ? 'Lead principal asignado.' : 'Sucesor designado. Tiene los mismos permisos de lead.');
    } catch (err) {
      if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
      if (err?.code === 'VALIDATION_ERROR' && err.errors?.length) {
        const item = err.errors.find((entry) => entry.field === 'userId');
        if (item) setFieldError(item.message);
      }
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      titleId="lead-assign-title"
      title={isPrincipal ? 'Asignar lead principal' : 'Designar lead en preparación'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} noValidate>
        <div className="dialog__body">
          {error && <Alert tone="error" title={error.title} text={error.text} detail={error.detail} errors={error.errors} />}
          <p className="muted mb-3">Equipo: {team.name}</p>
          <div className="field">
            <Combobox
              id="lead-assign-user"
              label={isPrincipal ? 'Cuenta para el lead principal' : 'Cuenta para el lead en preparación'}
              options={options}
              value={userId}
              onChange={(value) => {
                setUserId(value);
                setFieldError('');
              }}
              placeholder="Seleccione una cuenta"
              required
            />
            {fieldError ? (
              <FieldError id="lead-assign-user-error" message={fieldError} />
            ) : (
              <span className="field__hint">
                {isPrincipal
                  ? 'El lead principal es obligatorio: sin uno, el equipo no puede operar.'
                  : 'No puede ser el lead principal actual; el sucesor tiene los mismos permisos de lead.'}
              </span>
            )}
          </div>
        </div>
        <div className="dialog__foot">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="submit" className="btn btn--primary" disabled={busy} aria-busy={busy || undefined}>
            {busy ? 'Guardando…' : isPrincipal ? 'Asignar lead principal' : 'Designar sucesor'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function AdminTeamsPage() {
  const { authedRequest } = useSession();
  const [teams, setTeams] = useState([]);
  const [users, setUsers] = useState([]);
  const [rosters, setRosters] = useState({});
  const [loadState, setLoadState] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [toast, setToast] = useState(null);
  const [dialog, setDialog] = useState(null);

  const [name, setName] = useState('');
  const [timezone, setTimezone] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [createError, setCreateError] = useState(null);
  const [createBusy, setCreateBusy] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [teamList, userList] = await Promise.all([
        authedRequest('/admin/teams'),
        authedRequest('/admin/users'),
      ]);
      const nextTeams = Array.isArray(teamList) ? teamList : [];
      const entries = await Promise.all(nextTeams.map(async (team) => {
        try {
          const members = await authedRequest(`/admin/teams/${team.id}/members`);
          return [team.id, Array.isArray(members) ? members : []];
        } catch {
          return [team.id, []];
        }
      }));
      setTeams(nextTeams);
      setUsers(Array.isArray(userList) ? userList : []);
      setRosters(Object.fromEntries(entries));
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
    setDialog(null);
    setToast(null);
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!toast) return undefined;
    const id = window.setTimeout(() => setToast(null), 7000);
    return () => window.clearTimeout(id);
  }, [toast]);

  const handleCreate = async (event) => {
    event.preventDefault();
    const errors = {};
    const trimmedName = name.trim();
    if (!trimmedName) errors.name = 'El nombre es obligatorio.';
    else if (trimmedName.length > 80) errors.name = 'El nombre no puede superar 80 caracteres.';
    if (!timezone.trim()) errors.timezone = 'La zona horaria es obligatoria.';
    setFieldErrors(errors);
    setCreateError(null);
    if (Object.keys(errors).length > 0) return;

    setCreateBusy(true);
    try {
      await authedRequest('/admin/teams', {
        method: 'POST',
        body: { name: trimmedName, timezone: timezone.trim() },
      });
      setName('');
      setTimezone('');
      setToast('Equipo creado.');
      await loadData();
    } catch (err) {
      if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
      if (err?.code === 'VALIDATION_ERROR' && err.errors?.length) {
        const next = {};
        for (const item of err.errors) {
          if (item.field) next[item.field] = item.message;
        }
        setFieldErrors((current) => ({ ...current, ...next }));
      }
      setCreateError(describeError(err));
    } finally {
      setCreateBusy(false);
    }
  };

  const handleSaved = useCallback(async (message) => {
    setDialog(null);
    setToast(message);
    await loadData();
  }, [loadData]);

  const handleRetry = () => {
    setLoadState('loading');
    setLoadError(null);
    loadData();
  };

  return (
    <div className="admin-page">
      <div className="page-head">
        <div>
          <p className="label">Consola de administración</p>
          <h1>Equipos</h1>
          <p>Cree equipos con su zona horaria IANA y gestione sus leads. Cada equipo tiene un lead principal obligatorio y, opcionalmente, un lead en preparación (sucesor).</p>
        </div>
      </div>

      <ToastRegion message={toast} />

      {loadState === 'loading' && <p role="status" aria-live="polite" className="placeholder-note">Cargando equipos…</p>}
      {loadState === 'error' && loadError && (
        <div className="lead-notice">
          <Alert tone="error" title={loadError.title} text={loadError.text} detail={loadError.detail} errors={loadError.errors} />
          <button type="button" className="btn" onClick={handleRetry}>Reintentar</button>
        </div>
      )}

      {loadState === 'ready' && (
        <div className="grid-12">
          <section className="panel panel--primary span-8" aria-labelledby="h-admin-equipos">
            <div className="panel__head">
              <div className="panel__titles">
                <p className="panel__label">01 / Equipos</p>
                <h2 className="panel__title" id="h-admin-equipos">Equipos registrados</h2>
              </div>
              <span className="tag tag--muted">{teams.length} equipos</span>
            </div>
            <div className="panel__body panel__body--flush">
              {teams.length === 0 ? (
                <div className="empty">
                  <p className="empty__title">No hay equipos registrados.</p>
                  <p className="empty__text">Cree un equipo con su zona horaria para comenzar.</p>
                </div>
              ) : (
                <div className="list-rows">
                  {teams.map((team) => {
                    const roster = rosters[team.id] ?? [];
                    const actions = leadTeamActions(roster);
                    const { principal, successor } = actions;
                    const helpId = `help-primary-${team.id}`;
                    return (
                      <div className="list-row" key={team.id} id={`team-${team.id}`}>
                        <div className="list-row__main">
                          <span className="list-row__title">{team.name}</span>
                          <span className="list-row__meta mono">{team.timezone}</span>
                          <dl className="meta-list">
                            <div>
                              <dt>Lead principal</dt>
                              <dd>
                                {principal ? (
                                  <>
                                    <span className="strong">{principal.email}</span>{' '}
                                    <span className="tag tag--muted tag--sm">Lead principal</span>
                                  </>
                                ) : (
                                  <span className="tag tag--warn">Sin lead principal</span>
                                )}
                              </dd>
                            </div>
                            <div>
                              <dt>Sucesión</dt>
                              <dd>
                                {successor ? (
                                  <span className="tag tag--info">En preparación: {successor.email}</span>
                                ) : (
                                  <span className="tag tag--muted">Sin sucesor</span>
                                )}
                              </dd>
                            </div>
                          </dl>
                        </div>
                        <div className="list-row__actions">
                          {actions.canAssignPrincipal && (
                            <button
                              type="button"
                              className="btn btn--sm btn--primary"
                              onClick={() => setDialog({ type: 'assign-principal', team })}
                            >
                              Asignar lead principal
                            </button>
                          )}
                          {actions.canDesignateSuccessor && (
                            <>
                              <button
                                type="button"
                                className="btn btn--sm"
                                onClick={() => setDialog({ type: 'designate-successor', team })}
                              >
                                Designar sucesor
                              </button>
                              <button
                                type="button"
                                className="btn btn--sm btn--danger"
                                disabled
                                aria-describedby={helpId}
                              >
                                Retirar lead principal
                              </button>
                              <p className="small muted team-row__help" id={helpId}>{actions.retirePrincipalHelp}</p>
                            </>
                          )}
                          {actions.canPromoteSuccessor && (
                            <>
                              <button
                                type="button"
                                className="btn btn--sm btn--danger"
                                onClick={() => setDialog({ type: 'promote', team, principal, successor })}
                              >
                                Promover sucesor a principal
                              </button>
                              <button
                                type="button"
                                className="btn btn--sm btn--danger"
                                onClick={() => setDialog({ type: 'retire-successor', team, principal, successor })}
                              >
                                Retirar sucesor
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="panel__foot">
              Máximo dos leads por equipo: un lead principal obligatorio y, opcionalmente, un sucesor en preparación. Para relevar al principal, designe un sucesor y promuévalo.
            </div>
          </section>

          <section className="panel panel--primary span-4" aria-labelledby="h-crear-equipo">
            <div className="panel__head">
              <div className="panel__titles">
                <p className="panel__label">02 / Alta</p>
                <h2 className="panel__title" id="h-crear-equipo">Crear equipo</h2>
              </div>
            </div>
            <form className="panel__body" onSubmit={handleCreate} noValidate>
              {createError && (
                <Alert tone="error" title={createError.title} text={createError.text} detail={createError.detail} errors={createError.errors} />
              )}
              <div className="field">
                <label htmlFor="team-name">Nombre del equipo</label>
                <input
                  id="team-name"
                  name="name"
                  type="text"
                  className="input"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  aria-invalid={fieldErrors.name ? 'true' : undefined}
                  aria-describedby={fieldErrors.name ? 'team-name-error' : undefined}
                  required
                />
                <FieldError id="team-name-error" message={fieldErrors.name} />
              </div>
              <div className="field">
                <Combobox
                  id="team-timezone"
                  label="Zona horaria (IANA)"
                  options={timezoneOptions()}
                  value={timezone}
                  onChange={(value) => {
                    setTimezone(value);
                    if (fieldErrors.timezone) setFieldErrors((current) => ({ ...current, timezone: undefined }));
                  }}
                  placeholder="Seleccione o escriba una zona horaria"
                  allowCustomValue
                  required
                />
                {fieldErrors.timezone ? (
                  <FieldError id="team-timezone-error" message={fieldErrors.timezone} />
                ) : (
                  <span className="field__hint">
                    Se usa para el cierre automático de sprints. Puede elegir una opción o escribir cualquier identificador IANA válido.
                  </span>
                )}
              </div>
              <div className="form-actions">
                <button type="submit" className="btn btn--primary" disabled={createBusy} aria-busy={createBusy || undefined}>
                  {createBusy ? 'Creando…' : 'Crear equipo'}
                </button>
              </div>
            </form>
            <div className="panel__foot">El equipo se crea sin lead principal; asígnelo desde la lista de equipos.</div>
          </section>
        </div>
      )}

      {dialog?.type === 'assign-principal' && dialog.team && (
        <LeadAssignDialog
          key={`assign-${dialog.team.id}`}
          mode="principal"
          team={dialog.team}
          users={users}
          excludeUserId={null}
          onClose={() => setDialog(null)}
          onSaved={handleSaved}
          authedRequest={authedRequest}
        />
      )}
      {dialog?.type === 'designate-successor' && dialog.team && (
        <LeadAssignDialog
          key={`successor-${dialog.team.id}`}
          mode="sucesor"
          team={dialog.team}
          users={users}
          excludeUserId={leadTeamActions(rosters[dialog.team.id] ?? []).successorExcludedUserId}
          onClose={() => setDialog(null)}
          onSaved={handleSaved}
          authedRequest={authedRequest}
        />
      )}
      {dialog?.type === 'promote' && dialog.team && dialog.principal && dialog.successor && (
        <ConfirmDialog
          title="Promover sucesor a principal"
          message={promoteSuccessorConfirmText(dialog.successor.email, dialog.principal.email)}
          confirmLabel="Promover sucesor a principal"
          danger
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            try {
              await authedRequest(`/admin/teams/${dialog.team.id}/leads/${dialog.successor.userId}/promote`, { method: 'POST' });
              await handleSaved(`${dialog.successor.email} es ahora Lead principal de ${dialog.team.name}.`);
            } catch (err) {
              await loadData();
              throw err;
            }
          }}
        />
      )}
      {dialog?.type === 'retire-successor' && dialog.team && dialog.successor && (
        <ConfirmDialog
          title="Retirar sucesor"
          message={retireSuccessorConfirmText(dialog.successor.email)}
          confirmLabel="Retirar sucesor"
          danger
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            try {
              await authedRequest(`/admin/teams/${dialog.team.id}/leads/${dialog.successor.userId}`, { method: 'DELETE' });
              await handleSaved(`${dialog.successor.email} fue retirado como sucesor de ${dialog.team.name}.`);
            } catch (err) {
              await loadData();
              throw err;
            }
          }}
        />
      )}
    </div>
  );
}
