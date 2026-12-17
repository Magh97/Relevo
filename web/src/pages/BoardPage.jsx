import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from '../session/SessionContext.jsx';
import { useRouter } from '../router/Router.jsx';
import { describeError } from '../lib/api.js';
import { isBoardReadOnly } from '../lib/admin.js';
import {
  COLUMNS,
  activeMembers,
  allowedCardActions,
  cardsByColumn,
  categoryOptions,
  columnLabel,
  formatDateOnly,
  formatDateTime,
  formatSprintEnd,
  formatUpdatedAgo,
  memberOptions,
  moveTargets,
} from '../lib/board.js';
import { Alert } from '../components/Alert.jsx';
import { Combobox } from '../components/Combobox.jsx';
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

function CardFormDialog({
  mode,
  card,
  teamId,
  role,
  categories,
  members,
  onClose,
  onSaved,
  handleError,
  authedRequest,
}) {
  const active = activeMembers(members);
  const categoryAvailable = card?.categoryId
    ? categories.some((item) => item.id === card.categoryId && item.available === true)
    : false;
  const assigneeAvailable = card?.assigneeId
    ? active.some((item) => item.userId === card.assigneeId)
    : false;

  const [title, setTitle] = useState(card?.title ?? '');
  const [description, setDescription] = useState(card?.description ?? '');
  const [categoryId, setCategoryId] = useState(mode === 'edit' && card?.categoryId && categoryAvailable ? card.categoryId : '');
  const [assigneeId, setAssigneeId] = useState(mode === 'edit' && role === 'lead' && card?.assigneeId && assigneeAvailable ? card.assigneeId : '');
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const errors = {};
    const trimmedTitle = title.trim();
    if (!trimmedTitle) errors.title = 'El título es obligatorio.';
    else if (trimmedTitle.length > 120) errors.title = 'El título no puede superar 120 caracteres.';
    setFieldErrors(errors);
    setError(null);
    if (Object.keys(errors).length > 0) return;

    const body = { title: trimmedTitle };
    if (mode === 'create') {
      if (description.trim() !== '') body.description = description;
      if (categoryId) body.categoryId = categoryId;
      if (role === 'lead' && assigneeId) body.assigneeId = assigneeId;
    } else {
      body.description = description.trim() === '' ? null : description;
      body.categoryId = categoryId || null;
      if (role === 'lead') body.assigneeId = assigneeId || null;
    }

    setBusy(true);
    try {
      if (mode === 'create') {
        await authedRequest(`/teams/${teamId}/cards`, { method: 'POST', body });
      } else {
        await authedRequest(`/cards/${card.id}`, { method: 'PATCH', body });
      }
      await onSaved();
    } catch (err) {
      if (err?.code === 'VALIDATION_ERROR' && err.errors?.length) {
        const next = {};
        for (const item of err.errors) {
          if (item.field) next[item.field] = item.message;
        }
        setFieldErrors((current) => ({ ...current, ...next }));
      }
      await handleError(err, setError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open titleId="card-form-title" title={mode === 'create' ? 'Nueva tarjeta' : 'Editar tarjeta'} onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate>
        <div className="dialog__body">
          {error && <Alert tone="error" title={error.title} text={error.text} detail={error.detail} errors={error.errors} />}
          <div className="field">
            <label htmlFor="card-title">Título</label>
            <input
              id="card-title"
              name="title"
              type="text"
              className="input"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              aria-invalid={fieldErrors.title ? 'true' : undefined}
              aria-describedby={fieldErrors.title ? 'card-title-error' : 'card-title-hint'}
              required
            />
            {fieldErrors.title ? (
              <FieldError id="card-title-error" message={fieldErrors.title} />
            ) : (
              <span className="field__hint" id="card-title-hint">Entre 1 y 120 caracteres.</span>
            )}
          </div>
          <div className="field">
            <label htmlFor="card-description">Descripción (opcional)</label>
            <textarea
              id="card-description"
              name="description"
              className="textarea"
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
          <div className="field">
            <Combobox
              id="card-category"
              label="Categoría"
              options={categoryOptions(categories)}
              value={categoryId}
              onChange={(value) => setCategoryId(value)}
              placeholder="Sin categoría"
            />
            {mode === 'edit' && card?.categoryId && !categoryAvailable && (
              <span className="field__hint">
                La categoría actual ya no está disponible; elija otra o «Sin categoría».
              </span>
            )}
          </div>
          {role === 'lead' && (
            <div className="field">
              <Combobox
                id="card-assignee"
                label="Responsable"
                options={memberOptions(members)}
                value={assigneeId}
                onChange={(value) => setAssigneeId(value)}
                placeholder="Sin responsable"
              />
              <span className="field__hint">Sólo se muestran miembros activos del equipo.</span>
            </div>
          )}
        </div>
        <div className="dialog__foot">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="submit" className="btn btn--primary" disabled={busy} aria-busy={busy || undefined}>
            {busy ? (mode === 'create' ? 'Creando tarjeta…' : 'Guardando cambios…') : (mode === 'create' ? 'Crear tarjeta' : 'Guardar cambios')}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function MoveDialog({ card, initialTarget, onClose, onSubmit, handleError }) {
  const targets = moveTargets(card);
  const [needsReason, setNeedsReason] = useState(initialTarget === 'blocked' && card.column !== 'blocked');
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (payload) => {
    setError(null);
    setBusy(true);
    try {
      await onSubmit(payload);
    } catch (err) {
      await handleError(err, setError);
    } finally {
      setBusy(false);
    }
  };

  const handleTarget = (target) => {
    if (target === 'blocked') {
      setNeedsReason(true);
      setReasonError('');
      return;
    }
    submit({ column: target });
  };

  const handleBlockSubmit = async (event) => {
    event.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setReasonError('Escriba el motivo del bloqueo.');
      return;
    }
    setReasonError('');
    await submit({ column: 'blocked', reason: trimmed });
  };

  return (
    <Modal open titleId="move-title" title={needsReason ? 'Bloquear tarjeta' : 'Mover tarjeta'} onClose={onClose}>
      <div className="dialog__body">
        {error && <Alert tone="error" title={error.title} text={error.text} detail={error.detail} errors={error.errors} />}
        {needsReason ? (
          <form onSubmit={handleBlockSubmit} noValidate>
            <p className="muted mb-3">Indique el motivo del bloqueo. La tarjeta se moverá a Blocked y recordará su columna actual.</p>
            <div className="field">
              <label htmlFor="move-reason">Motivo del bloqueo (obligatorio)</label>
              <textarea
                id="move-reason"
                name="reason"
                className="textarea"
                rows={3}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                aria-invalid={reasonError ? 'true' : undefined}
                aria-describedby={reasonError ? 'move-reason-error' : undefined}
                required
              />
              <FieldError id="move-reason-error" message={reasonError} />
            </div>
            <div className="form-actions">
              <button type="button" className="btn" onClick={() => setNeedsReason(false)} disabled={busy}>Cancelar</button>
              <button type="submit" className="btn btn--primary" disabled={busy} aria-busy={busy || undefined}>
                {busy ? 'Bloqueando…' : 'Confirmar bloqueo'}
              </button>
            </div>
          </form>
        ) : (
          <>
            {targets.length === 0 ? (
              <p className="placeholder-note">No hay movimientos disponibles para esta tarjeta.</p>
            ) : (
              <>
                {card.column === 'blocked' && (
                  <p className="muted mb-3">
                    La tarjeta está bloqueada. Al desbloquearla vuelve a {columnLabel(card.previousColumn)}.
                  </p>
                )}
                <div className="dialog__actions">
                  {targets.map((target) => (
                    <button
                      key={target}
                      type="button"
                      className="btn"
                      onClick={() => handleTarget(target)}
                      disabled={busy}
                    >
                      {card.column === 'blocked'
                        ? `Desbloquear → ${columnLabel(target)}`
                        : `Mover a ${columnLabel(target)}`}
                    </button>
                  ))}
                </div>
              </>
            )}
            <div className="form-actions">
              <button type="button" className="btn btn--ghost" onClick={onClose} disabled={busy}>Cerrar</button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

function ReassignDialog({ card, members, onClose, onSubmit, handleError }) {
  const active = activeMembers(members);
  const initial = active.some((item) => item.userId === card.assigneeId) ? card.assigneeId : '';
  const [assigneeId, setAssigneeId] = useState(initial);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ assigneeId: assigneeId || null });
    } catch (err) {
      await handleError(err, setError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open titleId="reassign-title" title="Reasignar tarjeta" onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate>
        <div className="dialog__body">
          {error && <Alert tone="error" title={error.title} text={error.text} detail={error.detail} errors={error.errors} />}
          <div className="field">
            <Combobox
              id="reassign-assignee"
              label="Responsable"
              options={memberOptions(members)}
              value={assigneeId}
              onChange={(value) => setAssigneeId(value)}
              placeholder="Sin responsable"
            />
            <span className="field__hint">Sólo se muestran miembros activos del equipo.</span>
          </div>
        </div>
        <div className="dialog__foot">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="submit" className="btn btn--primary" disabled={busy} aria-busy={busy || undefined}>
            {busy ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function CardDetailDialog({
  card,
  role,
  readOnly = false,
  onClose,
  onEdit,
  onMove,
  onBlock,
  onReassign,
  onUnblock,
  handleError,
}) {
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const actions = allowedCardActions(card);

  const handleUnblockClick = async () => {
    setError(null);
    setBusy(true);
    try {
      await onUnblock();
    } catch (err) {
      await handleError(err, setError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open titleId="detail-title" title="Detalle de tarjeta" onClose={onClose}>
      <div className="dialog__body">
        {error && <Alert tone="error" title={error.title} text={error.text} detail={error.detail} errors={error.errors} />}
        <h3 className="card-detail__title">{card.title}</h3>
        <p className="card-detail__description">{card.description || 'Sin descripción.'}</p>
        {card.column === 'blocked' && (
          <div className="card__flags">
            <span className="tag tag--blocked">
              <Icon name="lock" />
              Bloqueada
            </span>
          </div>
        )}
        <dl className="dl">
          <dt>Columna</dt>
          <dd>{columnLabel(card.column)}</dd>
          <dt>Categoría</dt>
          <dd>{card.categoryName ?? 'Sin categoría'}</dd>
          <dt>Responsable</dt>
          <dd>{card.assigneeEmail ?? 'Sin responsable'}</dd>
          {card.column === 'blocked' && (
            <>
              <dt>Motivo</dt>
              <dd>{card.blockedReason}</dd>
              <dt>Vuelve a</dt>
              <dd>{columnLabel(card.previousColumn)}</dd>
            </>
          )}
          <dt>Creada</dt>
          <dd className="mono small">{formatDateTime(card.createdAt)}</dd>
          <dt>Actualizada</dt>
          <dd className="mono small">{formatDateTime(card.updatedAt)}</dd>
        </dl>
      </div>
      <div className="dialog__foot dialog__foot--wrap">
        {!readOnly && (
          <>
            <button type="button" className="btn" onClick={onEdit} disabled={busy}>Editar</button>
            <button type="button" className="btn" onClick={onMove} disabled={busy}>Mover a…</button>
            {actions.canUnblock && (
              <button type="button" className="btn" onClick={handleUnblockClick} disabled={busy || !card.previousColumn} aria-busy={busy || undefined}>
                {busy ? 'Desbloqueando…' : `Desbloquear → ${columnLabel(card.previousColumn)}`}
              </button>
            )}
            {actions.canBlock && (
              <button type="button" className="btn" onClick={onBlock} disabled={busy}>Bloquear tarjeta</button>
            )}
            {role === 'lead' && (
              <button type="button" className="btn" onClick={onReassign} disabled={busy}>Reasignar</button>
            )}
          </>
        )}
        <button type="button" className="btn btn--ghost" onClick={onClose} disabled={busy}>Cerrar</button>
      </div>
    </Modal>
  );
}

export default function BoardPage({ teamId, membership }) {
  const session = useSession();
  const { navigate } = useRouter();
  const { authedRequest } = session;
  const [board, setBoard] = useState(null);
  const [boardState, setBoardState] = useState('loading');
  const [boardError, setBoardError] = useState(null);
  const [connectionWarning, setConnectionWarning] = useState(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [nowTick, setNowTick] = useState(Date.now());
  const [categories, setCategories] = useState([]);
  const [members, setMembers] = useState([]);
  const [dialog, setDialog] = useState(null);
  const [actionNotice, setActionNotice] = useState(null);
  const hasBoardRef = useRef(false);

  const fetchBoard = useCallback(async () => {
    try {
      const data = await authedRequest(`/teams/${teamId}/board`);
      hasBoardRef.current = true;
      setBoard(data);
      setBoardState('ready');
      setBoardError(null);
      setConnectionWarning(null);
      setLastUpdatedAt(Date.now());
      setNowTick(Date.now());
    } catch (err) {
      if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
      const described = describeError(err);
      if (!hasBoardRef.current) {
        setBoardState('error');
        setBoardError(described);
      } else {
        setConnectionWarning(described);
      }
    }
  }, [teamId, authedRequest]);

  useEffect(() => {
    hasBoardRef.current = false;
    setBoard(null);
    setBoardState('loading');
    setBoardError(null);
    setConnectionWarning(null);
    setLastUpdatedAt(null);
    setDialog(null);
    setActionNotice(null);
    fetchBoard();

    const pollId = window.setInterval(() => {
      if (!document.hidden) fetchBoard();
    }, 30000);
    const handleVisibility = () => {
      if (!document.hidden) fetchBoard();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(pollId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [teamId, fetchBoard]);

  useEffect(() => {
    const tickId = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(tickId);
  }, []);

  const readOnly = isBoardReadOnly({ me: session.me, board });

  useEffect(() => {
    if (readOnly) {
      setCategories([]);
      setMembers([]);
      return undefined;
    }
    let active = true;
    (async () => {
      try {
        const list = await authedRequest(`/teams/${teamId}/categories`);
        if (active) setCategories(Array.isArray(list) ? list : []);
      } catch {
        if (active) setCategories([]);
      }
      if (membership.role === 'lead') {
        try {
          const list = await authedRequest(`/teams/${teamId}/members`);
          if (active) setMembers(Array.isArray(list) ? list : []);
        } catch {
          if (active) setMembers([]);
        }
      } else if (active) {
        setMembers([]);
      }
    })();
    return () => {
      active = false;
    };
  }, [teamId, membership.role, readOnly, authedRequest]);

  useEffect(() => {
    if (dialog?.cardId && board && !board.cards.some((item) => item.id === dialog.cardId)) {
      setDialog(null);
    }
  }, [board, dialog]);

  const handleSaved = useCallback(async () => {
    setDialog(null);
    setActionNotice(null);
    await fetchBoard();
  }, [fetchBoard]);

  const handleDialogError = useCallback(async (err, setError) => {
    if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
    const described = describeError(err);
    if (err?.code === 'SPRINT_CLOSED' || err?.status === 404) {
      setDialog(null);
      setActionNotice(described);
      await fetchBoard();
    } else if (setError) {
      setError(described);
    }
  }, [fetchBoard]);

  const handleRetry = () => {
    setBoardState('loading');
    setBoardError(null);
    fetchBoard();
  };

  const role = board?.role ?? membership.role;
  const secondsAgo = lastUpdatedAt ? Math.max(0, Math.floor((nowTick - lastUpdatedAt) / 1000)) : 0;
  const activeCard = dialog?.cardId && board ? board.cards.find((item) => item.id === dialog.cardId) : null;

  return (
    <>
      <div className="page-head">
        <div>
          <p className="label">Equipo · {membership.teamName}</p>
          <h1>Tablero</h1>
          {board?.sprint && (
            <div className="board-head__meta" role="group" aria-label="Datos del sprint">
              <span className="sprint-fact">
                <span className="label">Sprint activo</span>
                <strong>Sprint {board.sprint.number}</strong>
              </span>
              <span className="sprint-fact">
                <span className="label">Inicio</span>
                <span className="mono">{formatDateOnly(board.sprint.startOn)}</span>
              </span>
              <span className="sprint-fact">
                <span className="label">Fecha de fin</span>
                <span className="mono">{board.sprint.endOn ? formatDateOnly(board.sprint.endOn) : 'Sin fecha de fin'}</span>
              </span>
              <span className="sprint-fact">
                <span className="label">Zona horaria</span>
                <span className="mono">{membership.timezone}</span>
              </span>
              {role === 'lead' && board.nextSprint && (
                <span className="sprint-fact">
                  <span className="label">Próximo sprint</span>
                  <strong>Sprint {board.nextSprint.number}</strong>
                  <span className="mono">
                    {formatDateOnly(board.nextSprint.startOn)} – {formatSprintEnd(board.nextSprint.endOn)}
                  </span>
                </span>
              )}
              <span className="tag tag--muted">
                {role === 'lead' ? 'Todas las tarjetas del equipo' : 'Sólo sus tarjetas'}
              </span>
              {readOnly && (
                <span className="tag tag--info">
                  <Icon name="eye" />
                  Solo lectura
                </span>
              )}
            </div>
          )}
        </div>
        <div className="page-head__actions">
          <span className="refresh" role="status" aria-live="polite">
            <span className={`led ${connectionWarning ? 'led--warn' : 'led--ok'}`} aria-hidden="true"></span>
            <span>
              {connectionWarning
                ? 'Sin conexión…'
                : lastUpdatedAt
                  ? formatUpdatedAgo(secondsAgo)
                  : 'Actualizando…'}
            </span>
          </span>
          {board?.sprint && !readOnly && (
            <button type="button" className="btn btn--primary" onClick={() => setDialog({ type: 'create' })}>
              <Icon name="plus" />
              Nueva tarjeta
            </button>
          )}
        </div>
      </div>

      {readOnly && board && (
        <div className="board-notice">
          <Alert
            tone="info"
            title={`Está viendo el tablero como ${session.me?.emulation?.targetEmail ?? board.emulation?.targetEmail ?? 'la cuenta emulada'} (${role === 'lead' ? 'Lead' : 'Member'}).`}
            text="La emulación es de solo lectura: no hay controles de escritura. Para volver a la consola use «Salir de emulación» en la banda superior."
          />
        </div>
      )}

      {actionNotice && (
        <div className="board-notice">
          <Alert tone="error" title={actionNotice.title} text={actionNotice.text} detail={actionNotice.detail} errors={actionNotice.errors} />
          <button type="button" className="btn btn--sm" onClick={() => setActionNotice(null)}>Cerrar aviso</button>
        </div>
      )}

      {connectionWarning && board && (
        <div className="board-notice">
          <Alert
            tone="warn"
            title="Sin conexión…"
            text="Se mantiene el último tablero cargado. Se reintentará automáticamente."
            detail={connectionWarning.detail}
          />
          <button type="button" className="btn btn--sm" onClick={() => fetchBoard()}>Reintentar</button>
        </div>
      )}

      {boardState === 'loading' && (
        <p role="status" aria-live="polite" className="placeholder-note">Cargando el tablero…</p>
      )}

      {boardState === 'error' && boardError && (
        <div className="board-notice">
          {session.me?.emulation && boardError.status === 404 ? (
            <>
              <Alert
                tone="error"
                title={`${session.me.emulation.targetEmail} no pertenece a ese equipo.`}
                text="Elija otro equipo en la consola o salga de la emulación para continuar."
                detail={boardError.detail}
              />
              <button type="button" className="btn" onClick={() => navigate('/admin')}>
                Volver a la consola
              </button>
            </>
          ) : (
            <>
              <Alert tone="error" title={boardError.title} text={boardError.text} detail={boardError.detail} errors={boardError.errors} />
              <button type="button" className="btn" onClick={handleRetry}>Reintentar</button>
            </>
          )}
        </div>
      )}

      {boardState === 'ready' && board && (
        !board.sprint ? (
          <div className="empty board-empty-state">
            <p className="empty__title">No hay sprint activo.</p>
            <p className="empty__text">Cuando el lead inicie un sprint, las tarjetas aparecerán aquí.</p>
          </div>
        ) : (
          <div className="board" aria-label={`Tablero del equipo ${membership.teamName}`}>
            {COLUMNS.map((column) => {
              const cards = cardsByColumn(board.cards, column.key);
              return (
                <section
                  key={column.key}
                  className={`column${column.key === 'blocked' ? ' column--blocked' : ''}`}
                  aria-labelledby={`column-${column.key}`}
                >
                  <div className="column__head">
                    <h2 className="column__title" id={`column-${column.key}`}>{column.label}</h2>
                    <span
                      className={`led ${column.key === 'completed' ? 'led--ok' : column.key === 'blocked' ? 'led--warn' : 'led--muted'}`}
                      aria-hidden="true"
                    ></span>
                    <span className="column__count">
                      {cards.length} <span className="sr-only">tarjetas</span>
                    </span>
                  </div>
                  <div className="column__body">
                    {cards.length === 0 ? (
                      <div className="empty empty--in-column">
                        <p className="empty__title">Sin tarjetas en esta columna.</p>
                        <p className="empty__text">Cree una tarjeta o mueva una aquí.</p>
                      </div>
                    ) : (
                      cards.map((card) => (
                        <article
                          key={card.id}
                          className={`card${card.column === 'blocked' ? ' card--blocked' : ''}`}
                        >
                          <div className="card__top">
                            <h3 className="card__title">
                              <button
                                type="button"
                                className="card__open"
                                onClick={() => setDialog({ type: 'detail', cardId: card.id })}
                              >
                                {card.title}
                              </button>
                            </h3>
                            {card.categoryName && <span className="tag">{card.categoryName}</span>}
                          </div>
                          <p className="card__meta">
                            <span>Responsable: {card.assigneeEmail ?? 'Sin responsable'}</span>
                          </p>
                          {card.column === 'blocked' && (
                            <>
                              <div className="card__flags">
                                <span className="tag tag--blocked">
                                  <Icon name="lock" />
                                  Bloqueada
                                </span>
                              </div>
                              <p className="card__reason">{card.blockedReason}</p>
                            </>
                          )}
                        </article>
                      ))
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )
      )}

      {dialog?.type === 'create' && (
        <CardFormDialog
          key="create"
          mode="create"
          card={null}
          teamId={teamId}
          role={role}
          categories={categories}
          members={members}
          onClose={() => setDialog(null)}
          onSaved={handleSaved}
          handleError={handleDialogError}
          authedRequest={authedRequest}
        />
      )}

      {dialog?.type === 'detail' && activeCard && (
        <CardDetailDialog
          key={`detail-${activeCard.id}`}
          card={activeCard}
          role={role}
          readOnly={readOnly}
          onClose={() => setDialog(null)}
          onEdit={() => setDialog({ type: 'edit', cardId: activeCard.id })}
          onMove={() => setDialog({ type: 'move', cardId: activeCard.id })}
          onBlock={() => setDialog({ type: 'move', cardId: activeCard.id, initialTarget: 'blocked' })}
          onReassign={() => setDialog({ type: 'reassign', cardId: activeCard.id })}
          onUnblock={async () => {
            await authedRequest(`/cards/${activeCard.id}/move`, {
              method: 'POST',
              body: { column: activeCard.previousColumn },
            });
            await handleSaved();
          }}
          handleError={handleDialogError}
        />
      )}

      {dialog?.type === 'edit' && activeCard && (
        <CardFormDialog
          key={`edit-${activeCard.id}`}
          mode="edit"
          card={activeCard}
          teamId={teamId}
          role={role}
          categories={categories}
          members={members}
          onClose={() => setDialog(null)}
          onSaved={handleSaved}
          handleError={handleDialogError}
          authedRequest={authedRequest}
        />
      )}

      {dialog?.type === 'move' && activeCard && (
        <MoveDialog
          key={`move-${activeCard.id}-${dialog.initialTarget ?? 'menu'}`}
          card={activeCard}
          initialTarget={dialog.initialTarget}
          onClose={() => setDialog(null)}
          onSubmit={async (payload) => {
            await authedRequest(`/cards/${activeCard.id}/move`, { method: 'POST', body: payload });
            await handleSaved();
          }}
          handleError={handleDialogError}
        />
      )}

      {dialog?.type === 'reassign' && activeCard && (
        <ReassignDialog
          key={`reassign-${activeCard.id}`}
          card={activeCard}
          members={members}
          onClose={() => setDialog(null)}
          onSubmit={async (payload) => {
            await authedRequest(`/cards/${activeCard.id}`, { method: 'PATCH', body: payload });
            await handleSaved();
          }}
          handleError={handleDialogError}
        />
      )}
    </>
  );
}
