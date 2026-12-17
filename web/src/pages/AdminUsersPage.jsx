import { useCallback, useEffect, useState } from 'react';
import { useSession } from '../session/SessionContext.jsx';
import { describeError } from '../lib/api.js';
import { formatDateTime } from '../lib/board.js';
import {
  deactivateUserConfirmText,
  passwordResetConfirmText,
  reactivateUserConfirmText,
  validatePassword,
} from '../lib/admin.js';
import { Alert } from '../components/Alert.jsx';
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

function ResetPasswordDialog({ user, onClose, onDone, authedRequest }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const errors = {};
    const passwordError = validatePassword(password, { label: 'La nueva contraseña' });
    if (passwordError) errors.newPassword = passwordError;
    if (!confirm) errors.confirm = 'Confirme la nueva contraseña.';
    else if (confirm !== password) errors.confirm = 'Las contraseñas no coinciden.';
    setFieldErrors(errors);
    setError(null);
    if (Object.keys(errors).length > 0) return;

    setBusy(true);
    try {
      await authedRequest(`/admin/users/${user.id}/password-reset`, {
        method: 'POST',
        body: { newPassword: password },
      });
      await onDone('Contraseña actualizada. Se cerraron las sesiones de la cuenta.');
    } catch (err) {
      if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
      if (err?.code === 'VALIDATION_ERROR' && err.errors?.length) {
        const next = {};
        for (const item of err.errors) {
          if (item.field === 'newPassword') next.newPassword = item.message;
        }
        setFieldErrors((current) => ({ ...current, ...next }));
      }
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open titleId="reset-password-title" title="Resetear contraseña" onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate>
        <div className="dialog__body">
          {error && <Alert tone="error" title={error.title} text={error.text} detail={error.detail} errors={error.errors} />}
          <Alert tone="warn" title="Se cerrarán las sesiones de la cuenta" text={passwordResetConfirmText(user.email)} />
          <div className="field">
            <label htmlFor="reset-password">Nueva contraseña</label>
            <input
              id="reset-password"
              name="newPassword"
              type="password"
              className="input"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-invalid={fieldErrors.newPassword ? 'true' : undefined}
              aria-describedby={fieldErrors.newPassword ? 'reset-password-error' : 'reset-password-hint'}
              required
            />
            {fieldErrors.newPassword ? (
              <FieldError id="reset-password-error" message={fieldErrors.newPassword} />
            ) : (
              <span className="field__hint" id="reset-password-hint">Mínimo 12 caracteres.</span>
            )}
          </div>
          <div className="field">
            <label htmlFor="reset-password-confirm">Confirmar contraseña</label>
            <input
              id="reset-password-confirm"
              name="confirm"
              type="password"
              className="input"
              autoComplete="new-password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              aria-invalid={fieldErrors.confirm ? 'true' : undefined}
              aria-describedby={fieldErrors.confirm ? 'reset-password-confirm-error' : undefined}
              required
            />
            <FieldError id="reset-password-confirm-error" message={fieldErrors.confirm} />
          </div>
        </div>
        <div className="dialog__foot">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="submit" className="btn btn--danger" disabled={busy} aria-busy={busy || undefined}>
            {busy ? 'Procesando…' : 'Resetear contraseña'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function AdminUsersPage() {
  const { authedRequest } = useSession();
  const [users, setUsers] = useState([]);
  const [loadState, setLoadState] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [toast, setToast] = useState(null);
  const [dialog, setDialog] = useState(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [createError, setCreateError] = useState(null);
  const [createBusy, setCreateBusy] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      const list = await authedRequest('/admin/users');
      setUsers(Array.isArray(list) ? list : []);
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
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (!toast) return undefined;
    const id = window.setTimeout(() => setToast(null), 7000);
    return () => window.clearTimeout(id);
  }, [toast]);

  const handleCreate = async (event) => {
    event.preventDefault();
    const errors = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) errors.email = 'El correo electrónico es obligatorio.';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) errors.email = 'Indique un correo electrónico válido.';
    const passwordError = validatePassword(password);
    if (passwordError) errors.password = passwordError;
    setFieldErrors(errors);
    setCreateError(null);
    if (Object.keys(errors).length > 0) return;

    setCreateBusy(true);
    try {
      await authedRequest('/admin/users', {
        method: 'POST',
        body: { email: trimmedEmail, password, isAdmin },
      });
      setEmail('');
      setPassword('');
      setIsAdmin(false);
      setToast('Cuenta creada.');
      await loadUsers();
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

  const handleDone = useCallback(async (message) => {
    setDialog(null);
    setToast(message);
    await loadUsers();
  }, [loadUsers]);

  const handleRetry = () => {
    setLoadState('loading');
    setLoadError(null);
    loadUsers();
  };

  return (
    <div className="admin-page">
      <div className="page-head">
        <div>
          <p className="label">Consola de administración</p>
          <h1>Cuentas</h1>
          <p>Cree cuentas y actívelas o desactívelas. Desactivar revoca las sesiones; la cuenta no se borra y su trabajo permanece.</p>
        </div>
      </div>

      <ToastRegion message={toast} />

      {loadState === 'loading' && <p role="status" aria-live="polite" className="placeholder-note">Cargando cuentas…</p>}
      {loadState === 'error' && loadError && (
        <div className="lead-notice">
          <Alert tone="error" title={loadError.title} text={loadError.text} detail={loadError.detail} errors={loadError.errors} />
          <button type="button" className="btn" onClick={handleRetry}>Reintentar</button>
        </div>
      )}

      {loadState === 'ready' && (
        <div className="grid-12">
          <section className="panel panel--primary span-8" aria-labelledby="h-admin-cuentas">
            <div className="panel__head">
              <div className="panel__titles">
                <p className="panel__label">01 / Cuentas</p>
                <h2 className="panel__title" id="h-admin-cuentas">Cuentas registradas</h2>
              </div>
              <span className="tag tag--muted">{users.length} cuentas</span>
            </div>
            <div className="panel__body panel__body--flush">
              {users.length === 0 ? (
                <div className="empty">
                  <p className="empty__title">No hay cuentas registradas.</p>
                  <p className="empty__text">Cree una cuenta para incorporar personas al tablero.</p>
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <caption className="sr-only">Cuentas registradas, su estado y acciones de administración</caption>
                    <thead>
                      <tr>
                        <th scope="col">Cuenta</th>
                        <th scope="col">Estado</th>
                        <th scope="col">Administrador</th>
                        <th scope="col">Creada</th>
                        <th scope="col">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((user) => (
                        <tr key={user.id}>
                          <td><span className="strong mono small">{user.email}</span></td>
                          <td>
                            <span className={`tag ${user.isActive ? 'tag--ok' : 'tag--muted'}`}>
                              {user.isActive ? 'Activa' : 'Inactiva'}
                            </span>
                          </td>
                          <td>
                            {user.isAdmin ? <span className="tag tag--info">Admin</span> : <span className="small muted">No</span>}
                          </td>
                          <td className="mono small nowrap">{formatDateTime(user.createdAt)}</td>
                          <td className="cell-actions">
                            {user.isAdmin ? (
                              <span className="small muted">Cuenta de administración.</span>
                            ) : (
                              <div className="row">
                                <button
                                  type="button"
                                  className="btn btn--sm btn--danger"
                                  onClick={() => setDialog({ type: 'reset-password', user })}
                                >
                                  Resetear contraseña
                                </button>
                                {user.isActive ? (
                                  <button
                                    type="button"
                                    className="btn btn--sm btn--danger"
                                    onClick={() => setDialog({ type: 'deactivate', user })}
                                  >
                                    Desactivar cuenta
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    className="btn btn--sm"
                                    onClick={() => setDialog({ type: 'reactivate', user })}
                                  >
                                    Reactivar cuenta
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="panel__foot">
              Las cuentas no se borran: se desactivan. Una cuenta desactivada no puede iniciar sesión; su trabajo y el log de auditoría se conservan. Si la cuenta es Lead principal sin sucesor, no se puede desactivar; si tiene sucesor, el sucesor pasa a ser Lead principal.
            </div>
          </section>

          <section className="panel panel--primary span-4" aria-labelledby="h-crear-cuenta">
            <div className="panel__head">
              <div className="panel__titles">
                <p className="panel__label">02 / Alta</p>
                <h2 className="panel__title" id="h-crear-cuenta">Crear cuenta</h2>
              </div>
            </div>
            <form className="panel__body" onSubmit={handleCreate} noValidate>
              {createError && (
                <Alert tone="error" title={createError.title} text={createError.text} detail={createError.detail} errors={createError.errors} />
              )}
              <div className="field">
                <label htmlFor="new-user-email">Correo electrónico</label>
                <input
                  id="new-user-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  className="input"
                  placeholder="persona@ejemplo.test"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  aria-invalid={fieldErrors.email ? 'true' : undefined}
                  aria-describedby={fieldErrors.email ? 'new-user-email-error' : undefined}
                  required
                />
                <FieldError id="new-user-email-error" message={fieldErrors.email} />
              </div>
              <div className="field">
                <label htmlFor="new-user-password">Contraseña inicial</label>
                <input
                  id="new-user-password"
                  name="password"
                  type="password"
                  className="input"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  aria-invalid={fieldErrors.password ? 'true' : undefined}
                  aria-describedby={fieldErrors.password ? 'new-user-password-error' : 'new-user-password-hint'}
                  required
                />
                {fieldErrors.password ? (
                  <FieldError id="new-user-password-error" message={fieldErrors.password} />
                ) : (
                  <span className="field__hint" id="new-user-password-hint">
                    Mínimo 12 caracteres. Comuníquela por un canal seguro.
                  </span>
                )}
              </div>
              <div className="field">
                <label className="check" htmlFor="new-user-admin">
                  <input
                    id="new-user-admin"
                    name="isAdmin"
                    type="checkbox"
                    checked={isAdmin}
                    onChange={(event) => setIsAdmin(event.target.checked)}
                  />
                  <span>Cuenta de administración (acceso a la consola admin)</span>
                </label>
              </div>
              <div className="form-actions">
                <button type="submit" className="btn btn--primary" disabled={createBusy} aria-busy={createBusy || undefined}>
                  {createBusy ? 'Creando…' : 'Crear cuenta'}
                </button>
              </div>
            </form>
            <div className="panel__foot">
              La cuenta se crea activa y sin equipos. Para incorporarla, asígnela como lead desde Equipos o pida al lead del equipo que la invite.
            </div>
          </section>
        </div>
      )}

      {dialog?.type === 'reset-password' && dialog.user && (
        <ResetPasswordDialog
          key={`reset-${dialog.user.id}`}
          user={dialog.user}
          onClose={() => setDialog(null)}
          onDone={handleDone}
          authedRequest={authedRequest}
        />
      )}
      {dialog?.type === 'deactivate' && dialog.user && (
        <ConfirmDialog
          title={`Desactivar la cuenta de ${dialog.user.email}`}
          message={deactivateUserConfirmText(dialog.user.email)}
          confirmLabel="Desactivar cuenta"
          danger
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            try {
              await authedRequest(`/admin/users/${dialog.user.id}`, {
                method: 'PATCH',
                body: { isActive: false },
              });
              await handleDone('Cuenta desactivada. Se cerraron sus sesiones.');
            } catch (err) {
              await loadUsers();
              throw err;
            }
          }}
        />
      )}
      {dialog?.type === 'reactivate' && dialog.user && (
        <ConfirmDialog
          title={`Reactivar la cuenta de ${dialog.user.email}`}
          message={reactivateUserConfirmText(dialog.user.email)}
          confirmLabel="Reactivar cuenta"
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            try {
              await authedRequest(`/admin/users/${dialog.user.id}`, {
                method: 'PATCH',
                body: { isActive: true },
              });
              await handleDone('Cuenta reactivada.');
            } catch (err) {
              await loadUsers();
              throw err;
            }
          }}
        />
      )}
    </div>
  );
}
