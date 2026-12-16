import { useCallback, useEffect, useState } from 'react';
import { useSession } from '../session/SessionContext.jsx';
import { describeError } from '../lib/api.js';
import { formatDateOnly, formatDateTime } from '../lib/board.js';
import {
  closeSprintConfirmText,
  closeSprintSuccessText,
  groupSprints,
  isValidDateOnly,
  sprintActions,
  sprintStatusMeta,
  validateSprintDates,
} from '../lib/lead.js';
import { Alert } from '../components/Alert.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { Icon } from '../components/Icon.jsx';
import { Modal } from '../components/Modal.jsx';

function FieldError({ id, message }) {
  if (!message) return null;
  return (
    <p className="field__error" id={id}>
      <Icon name="alert" />
      {message}
    </p>
  );
}

function SprintFormDialog({ mode, sprint, teamId, onClose, onSaved, onStale, onRefresh, authedRequest }) {
  const [startOn, setStartOn] = useState(sprint?.startOn ?? '');
  const [endOn, setEndOn] = useState(sprint?.endOn ?? '');
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const errors = validateSprintDates(startOn, endOn);
    setFieldErrors(errors);
    setError(null);
    if (Object.keys(errors).length > 0) return;

    setBusy(true);
    try {
      if (mode === 'create') {
        await authedRequest(`/teams/${teamId}/sprints`, { method: 'POST', body: { startOn, endOn } });
      } else {
        await authedRequest(`/teams/${teamId}/sprints/${sprint.id}`, { method: 'PATCH', body: { startOn, endOn } });
      }
      await onSaved();
    } catch (err) {
      const described = describeError(err);
      if (err?.code === 'SPRINT_CLOSED' || err?.status === 404) {
        await onStale(described);
        return;
      }
      if (['SPRINT_ALREADY_SCHEDULED', 'SPRINT_ALREADY_ACTIVE', 'SPRINT_NOT_ACTIVE'].includes(err?.code)) {
        await onRefresh();
      }
      if (err?.code === 'VALIDATION_ERROR' && err.errors?.length) {
        const next = {};
        for (const item of err.errors) {
          if (item.field) next[item.field] = item.message;
        }
        setFieldErrors((current) => ({ ...current, ...next }));
      }
      setError(described);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open titleId="sprint-form-title" title={mode === 'create' ? 'Nuevo sprint' : 'Editar fechas del sprint'} onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate>
        <div className="dialog__body">
          {error && <Alert tone="error" title={error.title} text={error.text} detail={error.detail} errors={error.errors} />}
          <p className="muted mb-3">
            {mode === 'create'
              ? 'Si el equipo no tiene sprint activo, quedará activo; si ya tiene uno, quedará programado para cuando se cierre el activo.'
              : 'Puede ajustar la fecha de inicio y la fecha de fin dentro de la zona horaria del equipo.'}
          </p>
          <div className="field">
            <label htmlFor="sprint-start-on">Fecha de inicio</label>
            <input
              id="sprint-start-on"
              name="startOn"
              type="date"
              className="input"
              value={startOn}
              onChange={(event) => setStartOn(event.target.value)}
              aria-invalid={fieldErrors.startOn ? 'true' : undefined}
              aria-describedby={fieldErrors.startOn ? 'sprint-start-on-error' : undefined}
              required
            />
            <FieldError id="sprint-start-on-error" message={fieldErrors.startOn} />
          </div>
          <div className="field">
            <label htmlFor="sprint-end-on">Fecha de fin</label>
            <input
              id="sprint-end-on"
              name="endOn"
              type="date"
              className="input"
              value={endOn}
              onChange={(event) => setEndOn(event.target.value)}
              aria-invalid={fieldErrors.endOn ? 'true' : undefined}
              aria-describedby={fieldErrors.endOn ? 'sprint-end-on-error' : 'sprint-end-on-hint'}
              required
            />
            {fieldErrors.endOn ? (
              <FieldError id="sprint-end-on-error" message={fieldErrors.endOn} />
            ) : (
              <span className="field__hint" id="sprint-end-on-hint">
                {mode === 'create'
                  ? 'La fecha de fin debe ser posterior a hoy (zona horaria del equipo).'
                  : 'Si elige una fecha de fin ya pasada, el cierre automático ocurrirá en la próxima evaluación del sistema.'}
              </span>
            )}
          </div>
        </div>
        <div className="dialog__foot">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="submit" className="btn btn--primary" disabled={busy} aria-busy={busy || undefined}>
            {busy ? 'Guardando…' : mode === 'create' ? 'Crear sprint' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function TemporalDateDialog({ sprint, teamId, onClose, onSaved, onStale, onRefresh, authedRequest }) {
  const [endOn, setEndOn] = useState(sprint.endOn ?? '');
  const [fieldError, setFieldError] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!endOn || !isValidDateOnly(endOn)) {
      setFieldError('Indique una fecha de fin válida (AAAA-MM-DD).');
      return;
    }
    setFieldError('');
    setError(null);
    setBusy(true);
    try {
      await authedRequest(`/teams/${teamId}/sprints/${sprint.id}`, { method: 'PATCH', body: { endOn } });
      await onSaved();
    } catch (err) {
      const described = describeError(err);
      if (err?.code === 'SPRINT_CLOSED' || err?.status === 404) {
        await onStale(described);
        return;
      }
      if (['SPRINT_NOT_ACTIVE', 'SPRINT_ALREADY_ACTIVE'].includes(err?.code)) {
        await onRefresh();
      }
      if (err?.code === 'VALIDATION_ERROR' && err.errors?.length) {
        const item = err.errors.find((entry) => entry.field === 'endOn');
        if (item) setFieldError(item.message);
      }
      setError(described);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open titleId="temporal-date-title" title={sprint.endOn ? 'Cambiar fecha de fin del sprint temporal' : 'Fijar fecha de fin del sprint temporal'} onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate>
        <div className="dialog__body">
          {error && <Alert tone="error" title={error.title} text={error.text} detail={error.detail} errors={error.errors} />}
          <div className="field">
            <label htmlFor="temporal-end-on">Fecha de fin</label>
            <input
              id="temporal-end-on"
              name="endOn"
              type="date"
              className="input"
              value={endOn}
              onChange={(event) => setEndOn(event.target.value)}
              aria-invalid={fieldError ? 'true' : undefined}
              aria-describedby={fieldError ? 'temporal-end-on-error' : 'temporal-end-on-hint'}
              required
            />
            {fieldError ? (
              <FieldError id="temporal-end-on-error" message={fieldError} />
            ) : (
              <span className="field__hint" id="temporal-end-on-hint">
                Al fijar la fecha, el sprint se cerrará automáticamente al terminar ese día (zona del equipo). Si elige una fecha ya pasada, se cerrará en la próxima evaluación del sistema.
              </span>
            )}
          </div>
        </div>
        <div className="dialog__foot">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="submit" className="btn btn--primary" disabled={busy} aria-busy={busy || undefined}>
            {busy ? 'Guardando…' : 'Guardar fecha de fin'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function SprintDetailDialog({ teamId, sprintId, onClose, authedRequest }) {
  const [state, setState] = useState({ phase: 'loading', detail: null, error: null });
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    setState({ phase: 'loading', detail: null, error: null });
    (async () => {
      try {
        const detail = await authedRequest(`/teams/${teamId}/sprints/${sprintId}`);
        if (active) setState({ phase: 'ready', detail, error: null });
      } catch (err) {
        if (!active) return;
        if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
        setState({ phase: 'error', detail: null, error: describeError(err) });
      }
    })();
    return () => {
      active = false;
    };
  }, [teamId, sprintId, authedRequest, retryKey]);

  const sprint = state.detail?.sprint;
  const cards = state.detail?.cards ?? [];

  return (
    <Modal open titleId="sprint-detail-title" title={sprint ? `Sprint ${sprint.number} (cerrado)` : 'Detalle del sprint'} onClose={onClose}>
      <div className="dialog__body">
        {state.phase === 'loading' && <p role="status" aria-live="polite">Cargando el sprint…</p>}
        {state.phase === 'error' && state.error && (
          <>
            <Alert tone="error" title={state.error.title} text={state.error.text} detail={state.error.detail} />
            <div className="form-actions">
              <button type="button" className="btn" onClick={() => setRetryKey((value) => value + 1)}>Reintentar</button>
            </div>
          </>
        )}
        {state.phase === 'ready' && sprint && (
          <>
            <dl className="dl mb-4">
              <dt>Estado</dt>
              <dd><span className="tag tag--muted">{sprintStatusMeta(sprint).label}</span></dd>
              <dt>Inicio</dt>
              <dd className="mono">{formatDateOnly(sprint.startOn)}</dd>
              <dt>Fin</dt>
              <dd className="mono">{sprint.endOn ? formatDateOnly(sprint.endOn) : 'Sin fecha de fin'}</dd>
              <dt>Cerrado</dt>
              <dd className="mono">{formatDateTime(sprint.closedAt)}</dd>
            </dl>
            <h3 className="cards-readonly">Tarjetas del sprint</h3>
            {cards.length === 0 ? (
              <p className="placeholder-note">El sprint no tiene tarjetas.</p>
            ) : (
              <div className="table-wrap">
                <table className="table table--compact">
                  <caption className="sr-only">Tarjetas del Sprint {sprint.number}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Título</th>
                      <th scope="col">Categoría</th>
                      <th scope="col">Responsable</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cards.map((card) => (
                      <tr key={card.id}>
                        <td>{card.title}</td>
                        <td>{card.categoryName ?? 'Sin categoría'}</td>
                        <td>{card.assigneeEmail ?? 'Sin responsable'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
      <div className="dialog__foot">
        <button type="button" className="btn btn--ghost" onClick={onClose}>Cerrar</button>
      </div>
    </Modal>
  );
}

export default function SprintsPage({ teamId, membership }) {
  const { authedRequest } = useSession();
  const [sprints, setSprints] = useState([]);
  const [loadState, setLoadState] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [dialog, setDialog] = useState(null);

  const loadSprints = useCallback(async () => {
    try {
      const list = await authedRequest(`/teams/${teamId}/sprints`);
      setSprints(Array.isArray(list) ? list : []);
      setLoadState('ready');
      setLoadError(null);
    } catch (err) {
      if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
      setLoadError(describeError(err));
      setLoadState((current) => (current === 'ready' ? 'ready' : 'error'));
    }
  }, [teamId, authedRequest]);

  useEffect(() => {
    setLoadState('loading');
    setLoadError(null);
    setSprints([]);
    setDialog(null);
    setNotice(null);
    setActionError(null);
    loadSprints();
  }, [loadSprints]);

  const handleSaved = useCallback(async () => {
    setDialog(null);
    setActionError(null);
    await loadSprints();
  }, [loadSprints]);

  const handleStale = useCallback(async (described) => {
    setDialog(null);
    setActionError(described);
    await loadSprints();
  }, [loadSprints]);

  const handleRetry = () => {
    setLoadState('loading');
    setLoadError(null);
    loadSprints();
  };

  const { active, nextSprint, closed } = groupSprints(sprints);
  const activeActions = sprintActions(active);

  return (
    <>
      <div className="page-head">
        <div>
          <p className="label">Equipo · {membership.teamName}</p>
          <h1>Sprints</h1>
          <p>Gestione el sprint activo, el siguiente programado y el histórico del equipo.</p>
        </div>
        <div className="page-head__actions">
          <button type="button" className="btn btn--primary" onClick={() => setDialog({ type: 'create' })}>
            <Icon name="plus" />
            Nuevo sprint
          </button>
        </div>
      </div>

      {actionError && (
        <div className="lead-notice">
          <Alert tone="error" title={actionError.title} text={actionError.text} detail={actionError.detail} errors={actionError.errors} />
          <button type="button" className="btn btn--sm" onClick={() => setActionError(null)}>Cerrar aviso</button>
        </div>
      )}
      {notice && (
        <div className="lead-notice">
          <Alert tone="ok" title={notice.title} text={notice.text} />
          <button type="button" className="btn btn--sm" onClick={() => setNotice(null)}>Cerrar aviso</button>
        </div>
      )}

      {loadState === 'loading' && <p role="status" aria-live="polite" className="placeholder-note">Cargando sprints…</p>}
      {loadState === 'error' && loadError && (
        <div className="lead-notice">
          <Alert tone="error" title={loadError.title} text={loadError.text} detail={loadError.detail} errors={loadError.errors} />
          <button type="button" className="btn" onClick={handleRetry}>Reintentar</button>
        </div>
      )}

      {loadState === 'ready' && (
        <div className="section-stack">
          <section className="panel panel--primary" aria-labelledby="h-sprint-activo">
            <div className="panel__head">
              <div className="panel__titles">
                <p className="panel__label">01 / En curso</p>
                <h2 className="panel__title" id="h-sprint-activo">Sprint activo</h2>
              </div>
              {active && <span className={`tag ${sprintStatusMeta(active).tag}`}>{sprintStatusMeta(active).label}</span>}
            </div>
            <div className="panel__body">
              {!active ? (
                <div className="empty empty--panel">
                  <p className="empty__title">No hay sprint activo.</p>
                  <p className="empty__text">Cree un sprint con fechas para comenzar a trabajar con tarjetas.</p>
                </div>
              ) : (
                <>
                  <div className="sprint-facts">
                    <span className="sprint-fact"><span className="label">Sprint</span><strong>Sprint {active.number}</strong></span>
                    <span className="sprint-fact"><span className="label">Origen</span><span>{active.origin === 'system' ? 'Temporal (sistema)' : 'Lead'}</span></span>
                    <span className="sprint-fact"><span className="label">Inicio</span><span className="mono">{formatDateOnly(active.startOn)}</span></span>
                    <span className="sprint-fact"><span className="label">Fecha de fin</span><span className="mono">{active.endOn ? formatDateOnly(active.endOn) : 'Sin fecha de fin'}</span></span>
                    <span className="sprint-fact"><span className="label">Zona horaria</span><span className="mono">{membership.timezone}</span></span>
                  </div>
                  {activeActions.isTemporal && !active.endOn && (
                    <p className="field__hint mt-3">
                      Sprint temporal sin fecha de fin. El cierre automático no se aplicará hasta que se fije una fecha.
                    </p>
                  )}
                  <div className="form-actions">
                    {activeActions.isTemporal ? (
                      <button
                        type="button"
                        className="btn"
                        onClick={() => setDialog({ type: 'temporal-date', sprint: active })}
                      >
                        {active.endOn ? 'Cambiar fecha de fin' : 'Fijar fecha de fin'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn"
                        onClick={() => setDialog({ type: 'edit', sprint: active })}
                      >
                        Editar fechas
                      </button>
                    )}
                    {activeActions.canClose && (
                      <button
                        type="button"
                        className="btn btn--danger"
                        onClick={() => setDialog({ type: 'close', sprint: active })}
                      >
                        Cerrar sprint
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </section>

          <section className="panel" aria-labelledby="h-sprint-programado">
            <div className="panel__head">
              <div className="panel__titles">
                <p className="panel__label">02 / Siguiente</p>
                <h2 className="panel__title" id="h-sprint-programado">Próximo sprint programado</h2>
              </div>
              {nextSprint && <span className={`tag ${sprintStatusMeta(nextSprint).tag}`}>{sprintStatusMeta(nextSprint).label}</span>}
            </div>
            <div className="panel__body">
              {!nextSprint ? (
                <div className="empty empty--panel">
                  <p className="empty__title">No hay sprint programado.</p>
                  <p className="empty__text">Si crea un sprint mientras hay uno activo, quedará programado hasta el cierre del activo.</p>
                </div>
              ) : (
                <>
                  <div className="sprint-facts">
                    <span className="sprint-fact"><span className="label">Sprint</span><strong>Sprint {nextSprint.number}</strong></span>
                    <span className="sprint-fact">
                      <span className="label">Fechas</span>
                      <span className="mono">
                        {formatDateOnly(nextSprint.startOn)} → {nextSprint.endOn ? formatDateOnly(nextSprint.endOn) : 'sin fecha de fin'}
                      </span>
                    </span>
                    <span className="sprint-fact"><span className="label">Zona horaria</span><span className="mono">{membership.timezone}</span></span>
                  </div>
                  <p className="field__hint mt-3">Se activará automáticamente cuando se cierre el sprint activo; la fecha de inicio se ajustará a la fecha local de ese momento.</p>
                  {sprintActions(nextSprint).canEditDates && (
                    <div className="form-actions">
                      <button
                        type="button"
                        className="btn"
                        onClick={() => setDialog({ type: 'edit', sprint: nextSprint })}
                      >
                        Editar fechas
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </section>

          <section className="panel" aria-labelledby="h-historico-sprints">
            <div className="panel__head">
              <div className="panel__titles">
                <p className="panel__label">03 / Histórico</p>
                <h2 className="panel__title" id="h-historico-sprints">Sprints cerrados</h2>
              </div>
              <span className="tag tag--muted">{closed.length} cerrados</span>
            </div>
            <div className="panel__body panel__body--flush">
              {closed.length === 0 ? (
                <div className="empty">
                  <p className="empty__title">Aún no hay sprints cerrados.</p>
                  <p className="empty__text">Los sprints cerrados quedan disponibles como histórico de solo lectura.</p>
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <caption className="sr-only">Histórico de sprints cerrados del equipo {membership.teamName}</caption>
                    <thead>
                      <tr>
                        <th scope="col">Sprint</th>
                        <th scope="col">Inicio</th>
                        <th scope="col">Fin</th>
                        <th scope="col">Cerrado</th>
                        <th scope="col">Acción</th>
                      </tr>
                    </thead>
                    <tbody>
                      {closed.map((sprint) => (
                        <tr key={sprint.id}>
                          <td className="strong">Sprint {sprint.number}</td>
                          <td className="mono small">{formatDateOnly(sprint.startOn)}</td>
                          <td className="mono small">{sprint.endOn ? formatDateOnly(sprint.endOn) : 'Sin fecha de fin'}</td>
                          <td className="mono small">{formatDateTime(sprint.closedAt)}</td>
                          <td className="cell-actions">
                            <button
                              type="button"
                              className="btn btn--sm"
                              onClick={() => setDialog({ type: 'detail', sprintId: sprint.id })}
                            >
                              Ver detalle
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {dialog?.type === 'create' && (
        <SprintFormDialog
          key="create"
          mode="create"
          sprint={null}
          teamId={teamId}
          onClose={() => setDialog(null)}
          onSaved={handleSaved}
          onStale={handleStale}
          onRefresh={loadSprints}
          authedRequest={authedRequest}
        />
      )}
      {dialog?.type === 'edit' && dialog.sprint && (
        <SprintFormDialog
          key={`edit-${dialog.sprint.id}`}
          mode="edit"
          sprint={dialog.sprint}
          teamId={teamId}
          onClose={() => setDialog(null)}
          onSaved={handleSaved}
          onStale={handleStale}
          onRefresh={loadSprints}
          authedRequest={authedRequest}
        />
      )}
      {dialog?.type === 'temporal-date' && dialog.sprint && (
        <TemporalDateDialog
          key={`temporal-${dialog.sprint.id}`}
          sprint={dialog.sprint}
          teamId={teamId}
          onClose={() => setDialog(null)}
          onSaved={handleSaved}
          onStale={handleStale}
          onRefresh={loadSprints}
          authedRequest={authedRequest}
        />
      )}
      {dialog?.type === 'close' && dialog.sprint && (
        <ConfirmDialog
          title={`Cerrar Sprint ${dialog.sprint.number}`}
          message={closeSprintConfirmText(dialog.sprint, nextSprint)}
          confirmLabel="Cerrar sprint"
          danger
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            try {
              const result = await authedRequest(`/teams/${teamId}/sprints/${dialog.sprint.id}/close`, { method: 'POST' });
              await loadSprints();
              setActionError(null);
              setNotice({ title: `Sprint ${result.closed.number} cerrado.`, text: closeSprintSuccessText(result) });
              setDialog(null);
            } catch (err) {
              await loadSprints();
              throw err;
            }
          }}
        />
      )}
      {dialog?.type === 'detail' && dialog.sprintId && (
        <SprintDetailDialog
          key={`detail-${dialog.sprintId}`}
          teamId={teamId}
          sprintId={dialog.sprintId}
          onClose={() => setDialog(null)}
          authedRequest={authedRequest}
        />
      )}
    </>
  );
}
