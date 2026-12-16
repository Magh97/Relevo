import { useCallback, useEffect, useState } from 'react';
import { useSession } from '../session/SessionContext.jsx';
import { describeError } from '../lib/api.js';
import { formatDateTime } from '../lib/board.js';
import { requestStatusMeta } from '../lib/lead.js';
import { Alert } from '../components/Alert.jsx';
import { Icon } from '../components/Icon.jsx';

export default function LeadRequestsTray({ teamId, membership }) {
  const { authedRequest } = useSession();
  const [requests, setRequests] = useState([]);
  const [memberEmails, setMemberEmails] = useState({});
  const [loadState, setLoadState] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyKey, setBusyKey] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [requestList, memberList] = await Promise.all([
        authedRequest(`/teams/${teamId}/category-requests`),
        authedRequest(`/teams/${teamId}/members`).catch(() => []),
      ]);
      setRequests(Array.isArray(requestList) ? requestList : []);
      const emails = {};
      for (const member of Array.isArray(memberList) ? memberList : []) {
        emails[member.userId] = member.email;
      }
      setMemberEmails(emails);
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
    setRequests([]);
    setMemberEmails({});
    setNotice(null);
    setActionError(null);
    loadData();
  }, [loadData]);

  const handleApprove = async (request) => {
    setActionError(null);
    setNotice(null);
    setBusyKey(`approve:${request.id}`);
    try {
      await authedRequest(`/teams/${teamId}/category-requests/${request.id}/approve`, { method: 'POST' });
      setNotice({
        title: 'Solicitud aprobada.',
        text: `Se creó la categoría «${request.name}» en el equipo.`,
      });
      await loadData();
    } catch (err) {
      if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
      if (err?.code === 'CATEGORY_NAME_DUPLICATE') {
        setActionError({
          title: 'Ya existe una categoría con ese nombre en el equipo; la solicitud sigue pendiente.',
          text: 'Puede rechazarla o pedir al miembro que elija otro nombre.',
          detail: describeError(err).detail,
        });
      } else {
        setActionError(describeError(err));
      }
      await loadData();
    } finally {
      setBusyKey(null);
    }
  };

  const handleReject = async (request) => {
    setActionError(null);
    setNotice(null);
    setBusyKey(`reject:${request.id}`);
    try {
      await authedRequest(`/teams/${teamId}/category-requests/${request.id}/reject`, { method: 'POST' });
      setNotice({
        title: 'Solicitud rechazada.',
        text: `La solicitud «${request.name}» fue rechazada.`,
      });
      await loadData();
    } catch (err) {
      if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
      setActionError(describeError(err));
      await loadData();
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <p className="label">Equipo · {membership.teamName}</p>
          <h1>Solicitudes de categoría</h1>
          <p>Revise las solicitudes de categoría de los miembros y apruébelas o recházelas. Aprobar una solicitud crea la categoría en el equipo.</p>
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

      {loadState === 'loading' && <p role="status" aria-live="polite" className="placeholder-note">Cargando solicitudes…</p>}
      {loadState === 'error' && loadError && (
        <div className="lead-notice">
          <Alert tone="error" title={loadError.title} text={loadError.text} detail={loadError.detail} errors={loadError.errors} />
          <button type="button" className="btn" onClick={() => { setLoadState('loading'); setLoadError(null); loadData(); }}>Reintentar</button>
        </div>
      )}

      {loadState === 'ready' && (
        <section className="panel panel--primary" aria-labelledby="h-bandeja">
          <div className="panel__head">
            <div className="panel__titles">
              <p className="panel__label">Bandeja</p>
              <h2 className="panel__title" id="h-bandeja">Solicitudes del equipo</h2>
            </div>
            <span className="tag tag--muted">{requests.length} solicitudes</span>
          </div>
          <div className="panel__body panel__body--flush">
            {requests.length === 0 ? (
              <div className="empty">
                <p className="empty__title">No hay solicitudes pendientes.</p>
                <p className="empty__text">Las solicitudes nuevas de los miembros aparecerán aquí.</p>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <caption className="sr-only">Solicitudes de categoría del equipo {membership.teamName}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Categoría</th>
                      <th scope="col">Solicitante</th>
                      <th scope="col">Enviada</th>
                      <th scope="col">Estado</th>
                      <th scope="col">Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requests.map((request) => {
                      const meta = requestStatusMeta(request.status);
                      const approveBusy = busyKey === `approve:${request.id}`;
                      const rejectBusy = busyKey === `reject:${request.id}`;
                      const rowBusy = busyKey === `approve:${request.id}` || busyKey === `reject:${request.id}`;
                      return (
                        <tr key={request.id}>
                          <td>
                            <span className="strong">{request.name}</span>
                            <div className="small muted">{request.reason ?? 'Sin motivo indicado.'}</div>
                          </td>
                          <td className="mono small">{memberEmails[request.requestedBy] ?? request.requestedBy}</td>
                          <td className="mono small">{formatDateTime(request.createdAt)}</td>
                          <td>
                            <span className={`tag ${meta.tag}`}>
                              <Icon name={meta.icon} />
                              {meta.label}
                            </span>
                            {request.resolvedAt && (
                              <div className="small muted mono">{formatDateTime(request.resolvedAt)}</div>
                            )}
                          </td>
                          <td className="cell-actions">
                            {request.status === 'pending' ? (
                              <div className="row-actions">
                                <button
                                  type="button"
                                  className="btn btn--sm btn--primary"
                                  onClick={() => handleApprove(request)}
                                  disabled={rowBusy}
                                  aria-busy={approveBusy || undefined}
                                >
                                  {approveBusy ? 'Aprobando…' : 'Aprobar'}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn--sm"
                                  onClick={() => handleReject(request)}
                                  disabled={rowBusy}
                                  aria-busy={rejectBusy || undefined}
                                >
                                  {rejectBusy ? 'Rechazando…' : 'Rechazar'}
                                </button>
                              </div>
                            ) : (
                              <span className="small muted">Resuelta</span>
                            )}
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
            Aprobar una solicitud crea la categoría del equipo activa. Si el nombre ya existe, la solicitud sigue pendiente.
          </div>
        </section>
      )}
    </>
  );
}
