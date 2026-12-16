import { useCallback, useEffect, useState } from 'react';
import { useSession } from '../session/SessionContext.jsx';
import { describeError } from '../lib/api.js';
import { formatDateTime } from '../lib/board.js';
import {
  invitationStatusMeta,
  memberRemovalConfirmText,
  memberRoleMeta,
} from '../lib/lead.js';
import { Alert } from '../components/Alert.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { Icon } from '../components/Icon.jsx';
import { Modal } from '../components/Modal.jsx';

function StatusTag({ meta }) {
  return (
    <span className={`tag ${meta.tag}`}>
      <Icon name={meta.icon} />
      {meta.label}
    </span>
  );
}

function InvitationCreatedDialog({ created, onClose }) {
  const [copyState, setCopyState] = useState('idle');
  const { invitation, inviteUrl } = created;

  const handleCopy = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Sin API de portapapeles');
      await navigator.clipboard.writeText(inviteUrl);
      setCopyState('copied');
    } catch {
      setCopyState('error');
    }
  };

  return (
    <Modal open titleId="invitation-created-title" title="Invitación creada" onClose={onClose}>
      <div className="dialog__body">
        <Alert
          tone="warn"
          title="Guarde el enlace antes de cerrar"
          text="El enlace no se podrá volver a ver; si se pierde, revoque la invitación y cree otra."
        />
        <dl className="dl mb-4">
          <dt>Invitación para</dt>
          <dd className="mono">{invitation.email}</dd>
          <dt>Estado</dt>
          <dd><StatusTag meta={invitationStatusMeta(invitation.status)} /></dd>
          <dt>Vence</dt>
          <dd className="mono small">{formatDateTime(invitation.expiresAt)}</dd>
        </dl>
        <div className="field">
          <label htmlFor="invite-url">Enlace de invitación</label>
          <div className="invite-url">
            <input
              id="invite-url"
              type="text"
              className="input"
              readOnly
              value={inviteUrl}
              onFocus={(event) => event.target.select()}
            />
            <button type="button" className="btn" onClick={handleCopy}>
              <Icon name="copy" />
              Copiar enlace
            </button>
          </div>
          {copyState === 'copied' && (
            <span className="copy-status" role="status" aria-live="polite">Enlace copiado</span>
          )}
          {copyState === 'error' && (
            <span className="copy-status copy-status--error" role="alert">
              No fue posible copiar automáticamente. Seleccione el enlace y cópielo manualmente.
            </span>
          )}
        </div>
      </div>
      <div className="dialog__foot">
        <button type="button" className="btn btn--primary" onClick={onClose}>Cerrar</button>
      </div>
    </Modal>
  );
}

export default function MembersPage({ teamId, membership }) {
  const { authedRequest } = useSession();
  const [members, setMembers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [loadState, setLoadState] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [createdInvitation, setCreatedInvitation] = useState(null);

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [inviteError, setInviteError] = useState(null);
  const [inviteBusy, setInviteBusy] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [memberList, invitationList] = await Promise.all([
        authedRequest(`/teams/${teamId}/members`),
        authedRequest(`/teams/${teamId}/invitations`),
      ]);
      setMembers(Array.isArray(memberList) ? memberList : []);
      setInvitations(Array.isArray(invitationList) ? invitationList : []);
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
    setMembers([]);
    setInvitations([]);
    setDialog(null);
    setCreatedInvitation(null);
    setNotice(null);
    setActionError(null);
    setEmail('');
    setEmailError('');
    setInviteError(null);
    loadData();
  }, [loadData]);

  const handleInvite = async (event) => {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setEmailError('El correo electrónico es obligatorio.');
      setInviteError(null);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailError('Ingrese un correo electrónico válido.');
      setInviteError(null);
      return;
    }
    setEmailError('');
    setInviteError(null);
    setNotice(null);
    setActionError(null);
    setInviteBusy(true);
    try {
      const created = await authedRequest(`/teams/${teamId}/invitations`, {
        method: 'POST',
        body: { email: trimmed },
      });
      setEmail('');
      setCreatedInvitation(created);
      await loadData();
    } catch (err) {
      if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
      if (err?.code === 'VALIDATION_ERROR' && err.errors?.length) {
        const item = err.errors.find((entry) => entry.field === 'email');
        if (item) setEmailError(item.message);
      }
      setInviteError(describeError(err));
      if (['INVITATION_PENDING', 'ALREADY_MEMBER'].includes(err?.code)) {
        await loadData();
      }
    } finally {
      setInviteBusy(false);
    }
  };

  const handleRetry = () => {
    setLoadState('loading');
    setLoadError(null);
    loadData();
  };

  return (
    <>
      <div className="page-head">
        <div>
          <p className="label">Equipo · {membership.teamName}</p>
          <h1>Miembros</h1>
          <p>Gestione las invitaciones y los miembros del equipo. Los leads se administran desde la consola de administración.</p>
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

      {loadState === 'loading' && <p role="status" aria-live="polite" className="placeholder-note">Cargando miembros e invitaciones…</p>}
      {loadState === 'error' && loadError && (
        <div className="lead-notice">
          <Alert tone="error" title={loadError.title} text={loadError.text} detail={loadError.detail} errors={loadError.errors} />
          <button type="button" className="btn" onClick={handleRetry}>Reintentar</button>
        </div>
      )}

      {loadState === 'ready' && (
        <div className="section-stack">
          <div className="grid-12">
            <section className="panel panel--primary span-8" aria-labelledby="h-roster">
              <div className="panel__head">
                <div className="panel__titles">
                  <p className="panel__label">01 / Roster</p>
                  <h2 className="panel__title" id="h-roster">Miembros del equipo</h2>
                </div>
                <span className="tag tag--muted">{members.length} cuentas</span>
              </div>
              <div className="panel__body panel__body--flush">
                <div className="table-wrap">
                  <table className="table">
                    <caption className="sr-only">Miembros del equipo {membership.teamName}</caption>
                    <thead>
                      <tr>
                        <th scope="col">Cuenta</th>
                        <th scope="col">Rol</th>
                        <th scope="col">Acción</th>
                      </tr>
                    </thead>
                    <tbody>
                      {members.map((member) => {
                        const roleMeta = memberRoleMeta(member);
                        return (
                          <tr key={member.userId}>
                            <td>
                              <span className="strong">{member.email}</span>
                              {!member.isActive && (
                                <span className="tag tag--warn tag--sm">Cuenta inactiva</span>
                              )}
                            </td>
                            <td>
                              <span className={`tag ${roleMeta.tag}`}>
                                <Icon name={roleMeta.icon} />
                                {roleMeta.label}
                              </span>
                            </td>
                            <td className="cell-actions">
                              {member.role === 'member' ? (
                                <button
                                  type="button"
                                  className="btn btn--sm btn--danger"
                                  onClick={() => setDialog({ type: 'remove-member', member })}
                                >
                                  Dar de baja
                                </button>
                              ) : (
                                <span className="small muted">Se gestiona en Administración</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="panel__foot">
                Los leads se gestionan desde administración. Las cuentas inactivas no pueden asignarse como responsables.
              </div>
            </section>

            <section className="panel panel--primary span-4" aria-labelledby="h-invitar">
              <div className="panel__head">
                <div className="panel__titles">
                  <p className="panel__label">02 / Invitación</p>
                  <h2 className="panel__title" id="h-invitar">Invitar miembro</h2>
                </div>
              </div>
              <form className="panel__body" onSubmit={handleInvite} noValidate>
                {inviteError && (
                  <Alert tone="error" title={inviteError.title} text={inviteError.text} detail={inviteError.detail} errors={inviteError.errors} />
                )}
                <div className="field">
                  <label htmlFor="invite-email">Correo electrónico</label>
                  <input
                    id="invite-email"
                    name="email"
                    type="email"
                    inputMode="email"
                    className="input"
                    placeholder="nombre@ejemplo.test"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    aria-invalid={emailError ? 'true' : undefined}
                    aria-describedby={emailError ? 'invite-email-error' : 'invite-email-hint'}
                    required
                  />
                  {emailError ? (
                    <p className="field__error" id="invite-email-error">
                      <Icon name="alert" />
                      {emailError}
                    </p>
                  ) : (
                    <span className="field__hint" id="invite-email-hint">
                      Se creará un enlace de un solo uso válido por 7 días.
                    </span>
                  )}
                </div>
                <div className="form-actions">
                  <button type="submit" className="btn btn--primary" disabled={inviteBusy} aria-busy={inviteBusy || undefined}>
                    {inviteBusy ? 'Creando invitación…' : 'Crear invitación'}
                  </button>
                </div>
              </form>
              <div className="panel__foot">El enlace de invitación se muestra una sola vez.</div>
            </section>
          </div>

          <section className="panel" aria-labelledby="h-invitaciones">
            <div className="panel__head">
              <div className="panel__titles">
                <p className="panel__label">03 / Seguimiento</p>
                <h2 className="panel__title" id="h-invitaciones">Invitaciones del equipo</h2>
              </div>
              <span className="tag tag--muted">{invitations.length} invitaciones</span>
            </div>
            <div className="panel__body panel__body--flush">
              {invitations.length === 0 ? (
                <div className="empty">
                  <p className="empty__title">No hay invitaciones registradas.</p>
                  <p className="empty__text">Cree una invitación para compartir un enlace de un solo uso.</p>
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <caption className="sr-only">Invitaciones del equipo {membership.teamName}</caption>
                    <thead>
                      <tr>
                        <th scope="col">Correo</th>
                        <th scope="col">Estado</th>
                        <th scope="col">Vence</th>
                        <th scope="col">Acción</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invitations.map((invitation) => (
                        <tr key={invitation.id}>
                          <td className="mono small">{invitation.email}</td>
                          <td><StatusTag meta={invitationStatusMeta(invitation.status)} /></td>
                          <td className="mono small">{formatDateTime(invitation.expiresAt)}</td>
                          <td className="cell-actions">
                            {invitation.status === 'pending' ? (
                              <button
                                type="button"
                                className="btn btn--sm"
                                onClick={() => setDialog({ type: 'revoke-invitation', invitation })}
                              >
                                Revocar
                              </button>
                            ) : (
                              <span className="small muted">—</span>
                            )}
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

      {createdInvitation && (
        <InvitationCreatedDialog
          created={createdInvitation}
          onClose={() => setCreatedInvitation(null)}
        />
      )}

      {dialog?.type === 'remove-member' && dialog.member && (
        <ConfirmDialog
          title="Dar de baja al miembro"
          message={memberRemovalConfirmText(dialog.member)}
          confirmLabel="Dar de baja"
          danger
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            try {
              await authedRequest(`/teams/${teamId}/members/${dialog.member.userId}`, { method: 'DELETE' });
              await loadData();
              setActionError(null);
              setNotice({ title: 'Miembro dado de baja.', text: `${dialog.member.email} salió del equipo.` });
              setDialog(null);
            } catch (err) {
              await loadData();
              throw err;
            }
          }}
        />
      )}

      {dialog?.type === 'revoke-invitation' && dialog.invitation && (
        <ConfirmDialog
          title="Revocar invitación"
          message={`Se revocará la invitación para ${dialog.invitation.email}. El enlace dejará de ser válido.`}
          confirmLabel="Revocar"
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            try {
              await authedRequest(`/teams/${teamId}/invitations/${dialog.invitation.id}`, { method: 'DELETE' });
              await loadData();
              setActionError(null);
              setNotice({ title: 'Invitación revocada.', text: `La invitación para ${dialog.invitation.email} ya no es válida.` });
              setDialog(null);
            } catch (err) {
              await loadData();
              throw err;
            }
          }}
        />
      )}
    </>
  );
}
