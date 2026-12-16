import { useCallback, useEffect, useState } from 'react';
import { useSession } from '../session/SessionContext.jsx';
import { describeError } from '../lib/api.js';
import { formatDateTime } from '../lib/board.js';
import { Alert } from '../components/Alert.jsx';
import { Icon } from '../components/Icon.jsx';

const REQUEST_STATUS = {
  pending: { label: 'Pendiente', tag: 'tag--warn', icon: 'clock' },
  approved: { label: 'Aprobada', tag: 'tag--ok', icon: 'check' },
  rejected: { label: 'Rechazada', tag: 'tag--err', icon: 'x' },
};

function StatusTag({ status }) {
  const meta = REQUEST_STATUS[status] ?? { label: status, tag: 'tag--muted', icon: 'clock' };
  return (
    <span className={`tag ${meta.tag}`}>
      <Icon name={meta.icon} />
      {meta.label}
    </span>
  );
}

export default function RequestsPage({ teamId, membership }) {
  const { authedRequest } = useSession();
  const isLead = membership.role !== 'member';

  const [requests, setRequests] = useState([]);
  const [listState, setListState] = useState('loading');
  const [listError, setListError] = useState(null);
  const [name, setName] = useState('');
  const [reason, setReason] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadRequests = useCallback(async () => {
    try {
      const list = await authedRequest(`/teams/${teamId}/category-requests`);
      setRequests(Array.isArray(list) ? list : []);
      setListState('ready');
      setListError(null);
    } catch (err) {
      if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
      const described = describeError(err);
      setListError(described);
      setListState((current) => (current === 'ready' ? 'ready' : 'error'));
    }
  }, [teamId, authedRequest]);

  useEffect(() => {
    if (isLead) return undefined;
    setListState('loading');
    setListError(null);
    setRequests([]);
    setFormError(null);
    setNotice(null);
    loadRequests();
    return undefined;
  }, [isLead, loadRequests]);

  if (isLead) {
    return (
      <>
        <div className="page-head">
          <div>
            <p className="label">Equipo · {membership.teamName}</p>
            <h1>Solicitudes</h1>
            <p className="placeholder-note">La bandeja del lead llega en P-15.</p>
          </div>
        </div>
        <section className="panel panel--primary" aria-labelledby="lead-requests-title">
          <div className="panel__head">
            <div className="panel__titles">
              <p className="panel__label">Próxima iteración</p>
              <h2 className="panel__title" id="lead-requests-title">Bandeja de solicitudes</h2>
            </div>
            <span className="tag tag--muted">Pendiente</span>
          </div>
          <div className="panel__body">
            <p className="placeholder-note">La bandeja del lead llega en P-15.</p>
          </div>
        </section>
      </>
    );
  }

  const handleRetryList = () => {
    setListState('loading');
    setListError(null);
    loadRequests();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const errors = {};
    const trimmedName = name.trim();
    if (!trimmedName) errors.name = 'El nombre de la categoría es obligatorio.';
    else if (trimmedName.length > 80) errors.name = 'El nombre no puede superar 80 caracteres.';
    const trimmedReason = reason.trim();
    if (trimmedReason.length > 500) errors.reason = 'El motivo no puede superar 500 caracteres.';
    setFieldErrors(errors);
    setFormError(null);
    setNotice(null);
    if (Object.keys(errors).length > 0) return;

    const body = { name: trimmedName };
    if (trimmedReason) body.reason = trimmedReason;

    setBusy(true);
    try {
      await authedRequest(`/teams/${teamId}/category-requests`, { method: 'POST', body });
      setName('');
      setReason('');
      setFieldErrors({});
      setNotice({ title: 'Solicitud enviada.', text: 'Queda pendiente de revisión por el lead.' });
      await loadRequests();
    } catch (err) {
      if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
      if (err?.code === 'VALIDATION_ERROR' && err.errors?.length) {
        const next = {};
        for (const item of err.errors) {
          if (item.field) next[item.field] = item.message;
        }
        setFieldErrors((current) => ({ ...current, ...next }));
      }
      setFormError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <p className="label">Equipo · {membership.teamName}</p>
          <h1>Solicitudes de categoría</h1>
          <p>Pida una categoría para el equipo. El lead la revisa y decide; la solicitud no bloquea la creación de tarjetas.</p>
        </div>
      </div>

      <div className="grid-12">
        <section className="panel panel--primary span-4" aria-labelledby="h-solicitar">
          <div className="panel__head">
            <div className="panel__titles">
              <p className="panel__label">01 / Nueva</p>
              <h2 className="panel__title" id="h-solicitar">Solicitar categoría</h2>
            </div>
          </div>
          <form className="panel__body" onSubmit={handleSubmit} noValidate>
            {formError && (
              <Alert tone="error" title={formError.title} text={formError.text} detail={formError.detail} errors={formError.errors} />
            )}
            {notice && <Alert tone="ok" title={notice.title} text={notice.text} />}
            <div className="field">
              <label htmlFor="request-name">Nombre de la categoría</label>
              <input
                id="request-name"
                name="name"
                type="text"
                className="input"
                value={name}
                onChange={(event) => setName(event.target.value)}
                aria-invalid={fieldErrors.name ? 'true' : undefined}
                aria-describedby={fieldErrors.name ? 'request-name-error' : undefined}
                required
              />
              {fieldErrors.name && (
                <p className="field__error" id="request-name-error">
                  <Icon name="alert" />
                  {fieldErrors.name}
                </p>
              )}
            </div>
            <div className="field">
              <label htmlFor="request-reason">Motivo (opcional)</label>
              <textarea
                id="request-reason"
                name="reason"
                className="textarea"
                rows={3}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                aria-invalid={fieldErrors.reason ? 'true' : undefined}
                aria-describedby={fieldErrors.reason ? 'request-reason-error' : 'request-reason-hint'}
              />
              {fieldErrors.reason ? (
                <p className="field__error" id="request-reason-error">
                  <Icon name="alert" />
                  {fieldErrors.reason}
                </p>
              ) : (
                <span className="field__hint" id="request-reason-hint">
                  Cuente para qué la necesita; ayuda al lead a decidir. Máximo 500 caracteres.
                </span>
              )}
            </div>
            <div className="form-actions">
              <button type="submit" className="btn btn--primary" disabled={busy} aria-busy={busy || undefined}>
                {busy ? 'Enviando…' : 'Enviar solicitud'}
              </button>
            </div>
          </form>
        </section>

        <section className="panel panel--primary span-8" aria-labelledby="h-mias">
          <div className="panel__head">
            <div className="panel__titles">
              <p className="panel__label">02 / Seguimiento</p>
              <h2 className="panel__title" id="h-mias">Mis solicitudes</h2>
            </div>
            <span className="tag tag--muted">{requests.length} solicitudes</span>
          </div>
          <div className="panel__body panel__body--flush">
            {listState === 'loading' && (
              <p role="status" aria-live="polite" className="panel__body placeholder-note">Cargando solicitudes…</p>
            )}
            {listState === 'error' && listError && (
              <div className="panel__body board-notice">
                <Alert tone="error" title={listError.title} text={listError.text} detail={listError.detail} errors={listError.errors} />
                <button type="button" className="btn" onClick={handleRetryList}>Reintentar</button>
              </div>
            )}
            {listState === 'ready' && listError && (
              <div className="panel__body board-notice">
                <Alert tone="warn" title="No fue posible actualizar las solicitudes." text="Se muestra la última lista cargada." detail={listError.detail} />
                <button type="button" className="btn btn--sm" onClick={() => loadRequests()}>Reintentar</button>
              </div>
            )}
            {listState === 'ready' && requests.length === 0 ? (
              <div className="empty">
                <p className="empty__title">No ha enviado solicitudes de categoría.</p>
                <p className="empty__text">Cuando envíe una, aparecerá aquí con su estado.</p>
              </div>
            ) : listState === 'ready' && requests.length > 0 ? (
              <div className="table-wrap">
                <table className="table">
                  <caption className="sr-only">
                    Solicitudes de categoría enviadas por usted en el equipo {membership.teamName}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Categoría</th>
                      <th scope="col">Estado</th>
                      <th scope="col">Enviada</th>
                      <th scope="col">Resuelta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requests.map((request) => (
                      <tr key={request.id}>
                        <td>
                          <span className="strong">{request.name}</span>
                          <div className="small muted">{request.reason ?? 'Sin motivo indicado.'}</div>
                        </td>
                        <td><StatusTag status={request.status} /></td>
                        <td className="mono small">{formatDateTime(request.createdAt)}</td>
                        <td className="mono small">{request.resolvedAt ? formatDateTime(request.resolvedAt) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
          <div className="panel__foot">
            Las solicitudes no vencen. El estado se actualiza cuando el lead la resuelve.
          </div>
        </section>
      </div>
    </>
  );
}
