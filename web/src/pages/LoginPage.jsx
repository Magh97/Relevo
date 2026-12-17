import { useEffect, useState } from 'react';
import { useRouter } from '../router/Router.jsx';
import { useSession } from '../session/SessionContext.jsx';
import { describeError } from '../lib/api.js';
import { resolveInitialPath } from '../lib/navigation.js';
import { Alert } from '../components/Alert.jsx';
import { Icon } from '../components/Icon.jsx';

export default function LoginPage() {
  const { navigate } = useRouter();
  const session = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (session.status === 'authenticated' && session.me) {
      navigate(resolveInitialPath(session.me), { replace: true });
    }
  }, [session.status, session.me, navigate]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const errors = {};
    if (!email.trim()) errors.email = 'El correo electrónico es obligatorio.';
    if (!password) errors.password = 'La contraseña es obligatoria.';
    setFieldErrors(errors);
    setError(null);
    if (Object.keys(errors).length > 0) return;

    setBusy(true);
    try {
      const me = await session.login(email.trim(), password);
      navigate(resolveInitialPath(me), { replace: true });
    } catch (err) {
      setError(describeError(err));
      if (err?.code === 'VALIDATION_ERROR' && err.errors?.length) {
        const nextErrors = {};
        for (const item of err.errors) {
          if (item.field) nextErrors[item.field] = item.message;
        }
        setFieldErrors(nextErrors);
      }
    } finally {
      setBusy(false);
    }
  };

  if (session.status === 'authenticated') return null;

  return (
    <main id="contenido" className="auth-page">
      <div className="auth-card">
        <p className="auth-card__brand">Relevo · Tablero de equipo</p>
        <h1 className="display">Iniciar sesión</h1>
        <p className="lead">Ingrese con su correo y contraseña.</p>

        {error && (
          <Alert tone="error" title={error.title} text={error.text} detail={error.detail} errors={error.errors} />
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="login-email">Correo electrónico</label>
            <input
              id="login-email"
              name="email"
              type="email"
              className="input"
              autoComplete="username"
              inputMode="email"
              placeholder="nombre@ejemplo.test"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={fieldErrors.email ? 'true' : undefined}
              aria-describedby={fieldErrors.email ? 'login-email-error' : 'login-email-hint'}
              required
            />
            {fieldErrors.email ? (
              <p className="field__error" id="login-email-error">
                <Icon name="alert" />
                {fieldErrors.email}
              </p>
            ) : (
              <span className="field__hint" id="login-email-hint">
                El correo con el que fue invitado o su cuenta de administración.
              </span>
            )}
          </div>
          <div className="field">
            <label htmlFor="login-password">Contraseña</label>
            <input
              id="login-password"
              name="password"
              type="password"
              className="input"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-invalid={fieldErrors.password ? 'true' : undefined}
              aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
              required
            />
            {fieldErrors.password && (
              <p className="field__error" id="login-password-error">
                <Icon name="alert" />
                {fieldErrors.password}
              </p>
            )}
          </div>
          <div className="form-actions">
            <button type="submit" className="btn btn--primary" disabled={busy} aria-busy={busy || undefined}>
              {busy ? 'Ingresando…' : 'Iniciar sesión'}
            </button>
          </div>
        </form>

        <p className="small muted login-hint">
          Si olvidó su contraseña, solicite el restablecimiento a un administrador.
        </p>
      </div>

      <footer className="auth-foot">
        <span>Relevo · Tablero de equipo</span>
        <span>Acceso restringido a cuentas autorizadas.</span>
      </footer>
    </main>
  );
}
