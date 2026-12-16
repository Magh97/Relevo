import { useCallback, useEffect, useState } from 'react';
import { apiRequest, describeError } from '../lib/api.js';
import { normalizeText } from '../lib/text.js';
import { resolveInitialPath, teamPath } from '../lib/navigation.js';
import { useSession } from '../session/SessionContext.jsx';
import { useRouter } from '../router/Router.jsx';
import { Alert } from '../components/Alert.jsx';
import { Icon } from '../components/Icon.jsx';
import { Link } from '../router/Router.jsx';

const STATUS_LABELS = {
  pending: 'Pendiente',
  accepted: 'Aceptada',
  revoked: 'Revocada',
  expired: 'Vencida',
};

const STATUS_MESSAGES = {
  expired: {
    title: 'La invitación venció.',
    text: 'Solicite una nueva invitación al lead del equipo.',
  },
  revoked: {
    title: 'La invitación fue revocada.',
    text: 'Solicite una nueva invitación al lead del equipo.',
  },
  accepted: {
    title: 'La invitación ya fue utilizada.',
    text: 'El enlace es de un solo uso. Si ya pertenece al equipo, inicie sesión.',
  },
};

function formatExpiration(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value ?? '');
  const formatted = new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(date);
  return `${formatted} UTC`;
}

function AcceptButton({ token, invitation, onAccepted }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const handleAccept = async () => {
    setError(null);
    setBusy(true);
    try {
      const me = await apiRequest(`/invitations/${encodeURIComponent(token)}/accept`, {
        method: 'POST',
        body: {},
      });
      onAccepted(me);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {error && <Alert tone="error" title={error.title} text={error.text} detail={error.detail} errors={error.errors} />}
      <div className="form-actions">
        <button type="button" className="btn btn--primary" onClick={handleAccept} disabled={busy} aria-busy={busy || undefined}>
          {busy ? 'Uniéndose…' : `Unirse a ${invitation.teamName}`}
        </button>
      </div>
    </>
  );
}

function NewAccountForm({ token, onAccepted }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const errors = {};
    if (!password) errors.password = 'La contraseña es obligatoria.';
    else if (password.length < 12) errors.password = 'La contraseña debe tener al menos 12 caracteres.';
    if (!confirm) errors.confirm = 'Repita la contraseña.';
    else if (password && password !== confirm) errors.confirm = 'Las contraseñas no coinciden.';
    setFieldErrors(errors);
    setError(null);
    if (Object.keys(errors).length > 0) return;

    setBusy(true);
    try {
      const me = await apiRequest(`/invitations/${encodeURIComponent(token)}/accept`, {
        method: 'POST',
        body: { password },
      });
      onAccepted(me);
    } catch (err) {
      setError(describeError(err));
      if (err?.code === 'VALIDATION_ERROR' && err.errors?.length) {
        const nextErrors = {};
        for (const item of err.errors) {
          if (item.field === 'password') nextErrors.password = item.message;
        }
        setFieldErrors((current) => ({ ...current, ...nextErrors }));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="muted mb-3">
        Este correo no tiene una cuenta. Cree una contraseña para unirse al equipo.
      </p>
      {error && <Alert tone="error" title={error.title} text={error.text} detail={error.detail} errors={error.errors} />}
      <form onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="invite-password">Contraseña</label>
          <input
            id="invite-password"
            name="password"
            type="password"
            className="input"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={fieldErrors.password ? 'true' : undefined}
            aria-describedby={fieldErrors.password ? 'invite-password-error' : 'invite-password-hint'}
            required
          />
          {fieldErrors.password ? (
            <p className="field__error" id="invite-password-error">
              <Icon name="alert" />
              {fieldErrors.password}
            </p>
          ) : (
            <span className="field__hint" id="invite-password-hint">Mínimo 12 caracteres.</span>
          )}
        </div>
        <div className="field">
          <label htmlFor="invite-password-confirm">Repetir contraseña</label>
          <input
            id="invite-password-confirm"
            name="password2"
            type="password"
            className="input"
            autoComplete="new-password"
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            aria-invalid={fieldErrors.confirm ? 'true' : undefined}
            aria-describedby={fieldErrors.confirm ? 'invite-password-confirm-error' : undefined}
            required
          />
          {fieldErrors.confirm && (
            <p className="field__error" id="invite-password-confirm-error">
              <Icon name="alert" />
              {fieldErrors.confirm}
            </p>
          )}
        </div>
        <div className="form-actions">
          <button type="submit" className="btn btn--primary" disabled={busy} aria-busy={busy || undefined}>
            {busy ? 'Creando cuenta…' : 'Crear cuenta y unirme'}
          </button>
        </div>
      </form>
    </>
  );
}

function ExistingLoginForm({ token, invitation, onAccepted }) {
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!password) {
      setFieldError('La contraseña es obligatoria.');
      return;
    }
    setFieldError('');
    setError(null);
    setBusy(true);
    try {
      await apiRequest('/auth/login', {
        method: 'POST',
        body: { email: invitation.email, password },
      });
      const accepted = await apiRequest(`/invitations/${encodeURIComponent(token)}/accept`, {
        method: 'POST',
        body: {},
      });
      onAccepted(accepted);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="muted mb-3">
        Este correo ya tiene una cuenta. Inicie sesión para unirse al equipo {invitation.teamName}.
      </p>
      {error && <Alert tone="error" title={error.title} text={error.text} detail={error.detail} errors={error.errors} />}
      <form onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="invite-login-email">Correo electrónico</label>
          <input
            id="invite-login-email"
            type="email"
            className="input mono"
            value={invitation.email}
            readOnly
            aria-describedby="invite-login-email-hint"
          />
          <span className="field__hint" id="invite-login-email-hint">
            La invitación corresponde a este correo.
          </span>
        </div>
        <div className="field">
          <label htmlFor="invite-login-password">Contraseña</label>
          <input
            id="invite-login-password"
            name="password"
            type="password"
            className="input"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={fieldError ? 'true' : undefined}
            aria-describedby={fieldError ? 'invite-login-password-error' : undefined}
            required
          />
          {fieldError && (
            <p className="field__error" id="invite-login-password-error">
              <Icon name="alert" />
              {fieldError}
            </p>
          )}
        </div>
        <div className="form-actions">
          <button type="submit" className="btn btn--primary" disabled={busy} aria-busy={busy || undefined}>
            {busy ? 'Ingresando…' : 'Iniciar sesión y unirme'}
          </button>
          <Link className="btn btn--ghost" to="/login">Ir al inicio de sesión</Link>
        </div>
      </form>
    </>
  );
}

export default function InvitePage({ token }) {
  const session = useSession();
  const { navigate } = useRouter();
  const [state, setState] = useState({ phase: 'loading', invitation: null, error: null });
  const [loadKey, setLoadKey] = useState(0);

  const load = useCallback(async () => {
    setState({ phase: 'loading', invitation: null, error: null });
    try {
      const invitation = await apiRequest(`/invitations/${encodeURIComponent(token)}`);
      setState({ phase: 'ready', invitation, error: null });
    } catch (err) {
      setState({ phase: 'error', invitation: null, error: describeError(err), notFound: err?.status === 404 });
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load, loadKey]);

  const handleAccepted = (me) => {
    session.setMe(me);
    const memberships = Array.isArray(me?.memberships) ? me.memberships : [];
    const team = memberships.find((item) => item.teamName === state.invitation?.teamName) ?? memberships[0];
    navigate(team ? teamPath(team.teamId, 'board') : resolveInitialPath(me), { replace: true });
  };

  if (state.phase === 'loading') {
    return (
      <main id="contenido" className="auth-page">
        <div className="auth-card">
          <p className="auth-card__brand">Tablero de tareas · Invitación</p>
          <p role="status" aria-live="polite">Cargando invitación…</p>
        </div>
      </main>
    );
  }

  if (state.phase === 'error') {
    const error = state.error;
    const isNotFound = state.notFound;
    return (
      <main id="contenido" className="auth-page">
        <div className="auth-card">
          <p className="auth-card__brand">Tablero de tareas · Invitación</p>
          <h1 className="display">Invitación</h1>
          <Alert
            tone="error"
            title={isNotFound ? 'La invitación no es válida o ya fue utilizada.' : error.title}
            text={isNotFound
              ? 'El enlace es de un solo uso y puede haber vencido. Solicite una nueva invitación al lead del equipo.'
              : error.text}
            detail={error.detail}
          />
          <div className="form-actions">
            <button type="button" className="btn" onClick={() => setLoadKey((value) => value + 1)}>Reintentar</button>
            <Link className="btn btn--primary" to="/login">Ir al inicio de sesión</Link>
          </div>
        </div>
      </main>
    );
  }

  const { invitation } = state;
  const status = invitation.status;
  const sameEmail = session.status === 'authenticated'
    && session.me
    && normalizeText(session.me.email) === normalizeText(invitation.email);

  const membershipForInvitedTeam = sameEmail
    ? session.me.memberships?.find((item) => item.teamName === invitation.teamName)
    : null;

  return (
    <main id="contenido" className="auth-page">
      <div className="auth-card">
        <p className="auth-card__brand">Tablero de tareas · Invitación</p>
        <h1 className="display">Invitación a {invitation.teamName}</h1>
        <p className="lead">Ha sido invitado a unirse al equipo {invitation.teamName}.</p>

        <dl className="dl invite-meta">
          <dt>Invitación para</dt>
          <dd className="mono">{invitation.email}</dd>
          <dt>Estado</dt>
          <dd>
            <span className={`tag ${status === 'pending' ? 'tag--muted' : status === 'expired' ? 'tag--warn' : 'tag--muted'}`}>
              {STATUS_LABELS[status] ?? status}
            </span>
          </dd>
          <dt>Vence</dt>
          <dd className="mono">{formatExpiration(invitation.expiresAt)}</dd>
        </dl>

        {status !== 'pending' ? (
          <>
            <Alert
              tone={status === 'expired' || status === 'revoked' ? 'warn' : 'info'}
              title={STATUS_MESSAGES[status]?.title ?? 'La invitación no está pendiente.'}
              text={STATUS_MESSAGES[status]?.text ?? 'Solicite una nueva invitación al lead del equipo.'}
            />
            <div className="form-actions">
              <Link className="btn btn--primary" to="/login">Ir al inicio de sesión</Link>
            </div>
          </>
        ) : !invitation.accountExists ? (
          <NewAccountForm token={token} onAccepted={handleAccepted} />
        ) : sameEmail ? (
          <>
            {invitation.alreadyMember ? (
              <>
                <Alert
                  tone="info"
                  title="La cuenta ya pertenece a este equipo."
                  text="Puede ingresar al tablero desde la navegación principal."
                />
                <div className="form-actions">
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => navigate(membershipForInvitedTeam ? teamPath(membershipForInvitedTeam.teamId, 'board') : resolveInitialPath(session.me), { replace: true })}
                  >
                    Ir al equipo
                  </button>
                </div>
              </>
            ) : (
              <AcceptButton token={token} invitation={invitation} onAccepted={handleAccepted} />
            )}
          </>
        ) : (
          <>
            {session.status === 'authenticated' && session.me && (
              <Alert
                tone="info"
                title="Sesión iniciada con otro correo."
                text={`Hay una sesión activa con ${session.me.email}. Inicie sesión con ${invitation.email} para aceptar la invitación.`}
              />
            )}
            <ExistingLoginForm token={token} invitation={invitation} onAccepted={handleAccepted} />
          </>
        )}
      </div>

      <footer className="auth-foot">
        <span>Tablero de tareas por estado</span>
        <span>Enlace de un solo uso.</span>
      </footer>
    </main>
  );
}
