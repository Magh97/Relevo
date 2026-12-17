import { useEffect, useRef, useState } from 'react';
import { Link } from '../router/Router.jsx';
import { useInstallation } from '../session/InstallationContext.jsx';
import { apiRequest, describeError } from '../lib/api.js';
import {
  mapServerFieldErrors,
  normalizeBaseUrl,
  normalizeEmail,
  validateAccount,
  validateAllSetupFields,
  validateSetupToken,
} from '../lib/setup.js';
import { Icon } from '../components/Icon.jsx';

const STEPS = [
  { num: '01', short: 'Bienvenida', title: 'Bienvenida y comprobaciones' },
  { num: '02', short: 'Clave de instalación', title: 'Clave de instalación' },
  { num: '03', short: 'Administrador', title: 'Cuenta de administrador' },
  { num: '04', short: 'Dirección', title: 'Dirección de la instancia' },
  { num: '05', short: 'Resumen', title: 'Resumen y confirmar' },
];

export function SetupBrand() {
  return (
    <p className="setup-brand">
      <svg
        className="setup-brand__mark"
        viewBox="0 0 32 32"
        width="20"
        height="20"
        aria-hidden="true"
        focusable="false"
      >
        <rect x="4" y="4" width="14" height="14" fill="#1E293B" />
        <rect x="14" y="14" width="14" height="14" fill="#0F4C5C" />
      </svg>
      <span>Relevo · Tablero de equipo</span>
    </p>
  );
}

function SetupFooter() {
  return (
    <footer className="auth-foot setup-foot">
      <span>Relevo · Tablero de equipo</span>
      <span>Configuración inicial única de la instancia.</span>
    </footer>
  );
}

function InfoAlert({ id, icon = 'info', children }) {
  return (
    <div className="alert alert--info" id={id}>
      <span className="alert__icon" aria-hidden="true">
        <Icon name={icon} />
      </span>
      <div className="alert__body">{children}</div>
    </div>
  );
}

function SetupErrorAlert({ alertRef, title, text, detail, children }) {
  return (
    <div ref={alertRef} className="alert alert--error" role="alert" tabIndex={-1}>
      <span className="alert__icon" aria-hidden="true">
        <Icon name="alert" className="icon icon--lg" />
      </span>
      <div className="alert__body">
        {title && <p className="alert__title">{title}</p>}
        {text && <p className="alert__text">{text}</p>}
        {detail && <p className="alert__detail">Detalle: {detail}</p>}
        {children && <div className="setup-alert__actions">{children}</div>}
      </div>
    </div>
  );
}

export function SetupLoadingState() {
  return (
    <main id="contenido" className="auth-page setup-page">
      <div className="setup-card">
        <SetupBrand />
        <h1 className="setup-title">Configuración inicial</h1>
        <p role="status" aria-live="polite">Consultando el estado de la instalación…</p>
        <div className="setup-skeleton" aria-hidden="true">
          <div className="setup-sk-line" />
          <div className="setup-sk-line" />
          <div className="setup-sk-line setup-sk-line--short" />
        </div>
      </div>
      <SetupFooter />
    </main>
  );
}

export function SetupErrorState({ onRetry }) {
  const alertRef = useRef(null);

  useEffect(() => {
    alertRef.current?.focus();
  }, []);

  return (
    <main id="contenido" className="auth-page setup-page">
      <div className="setup-card">
        <SetupBrand />
        <h1 className="setup-title">Configuración inicial</h1>
        <SetupErrorAlert
          alertRef={alertRef}
          title="No se pudo consultar el estado de la instalación."
          text="Verifique que el servicio esté disponible e intente nuevamente."
        >
          <button type="button" className="btn" onClick={onRetry}>
            <Icon name="refresh" />
            Reintentar
          </button>
        </SetupErrorAlert>
      </div>
      <SetupFooter />
    </main>
  );
}

function SetupAlreadyCompleted() {
  const headingRef = useRef(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <main id="contenido" className="auth-page setup-page">
      <div className="setup-card">
        <SetupBrand />
        <h1 ref={headingRef} tabIndex={-1} className="setup-title">La instalación ya está completa</h1>
        <p className="setup-lead">
          Esta instancia de Relevo ya fue configurada. La configuración inicial se realiza una sola
          vez y no puede repetirse desde esta página.
        </p>
        <div className="setup-complete">
          <Link className="btn btn--primary" to="/login">Ir a iniciar sesión</Link>
        </div>
      </div>
      <SetupFooter />
    </main>
  );
}

function FieldError({ id, message }) {
  return (
    <p className="field__error" id={id}>
      <Icon name="alert" />
      <span>{message}</span>
    </p>
  );
}

function describedBy(...ids) {
  const value = ids.filter(Boolean).join(' ');
  return value || undefined;
}

export default function SetupPage({ alreadyInitialized = false }) {
  const installation = useInstallation();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(() => ({
    setupToken: '',
    email: '',
    password: '',
    passwordConfirm: '',
    baseUrl: typeof window !== 'undefined' ? window.location.origin : '',
  }));
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalError, setGeneralError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [rateLimited, setRateLimited] = useState(false);
  const [success, setSuccess] = useState(false);
  const [completed, setCompleted] = useState(false);

  const titleRef = useRef(null);
  const stepHeadingRef = useRef(null);
  const alertRef = useRef(null);
  const tokenInputRef = useRef(null);
  const emailInputRef = useRef(null);
  const passwordInputRef = useRef(null);
  const confirmInputRef = useRef(null);
  const baseUrlInputRef = useRef(null);
  const successHeadingRef = useRef(null);
  const focusTokenOnStepRef = useRef(false);
  const stepMountedRef = useRef(false);

  useEffect(() => {
    if (!alreadyInitialized) titleRef.current?.focus();
  }, [alreadyInitialized]);

  useEffect(() => {
    if (!stepMountedRef.current) {
      stepMountedRef.current = true;
      return;
    }
    if (step === 2 && focusTokenOnStepRef.current) {
      focusTokenOnStepRef.current = false;
      tokenInputRef.current?.focus();
      return;
    }
    stepHeadingRef.current?.focus();
  }, [step]);

  useEffect(() => {
    if (generalError && alertRef.current) {
      alertRef.current.focus();
    }
  }, [generalError, step]);

  useEffect(() => {
    if (success) successHeadingRef.current?.focus();
  }, [success]);

  useEffect(() => {
    if (!rateLimited) return undefined;
    const timer = setTimeout(() => setRateLimited(false), 60000);
    return () => clearTimeout(timer);
  }, [rateLimited]);

  if (alreadyInitialized || completed) {
    return <SetupAlreadyCompleted />;
  }

  if (success) {
    return (
      <main id="contenido" className="auth-page setup-page">
        <div className="setup-card">
          <SetupBrand />
          <h1 className="setup-title">Configuración inicial</h1>
          <div className="setup-success" role="status" aria-labelledby="setup-success-title">
            <div className="setup-success__head">
              <Icon name="check" className="icon icon--lg" />
              <h2 id="setup-success-title" ref={successHeadingRef} tabIndex={-1} className="setup-success__title">
                Instalación completada
              </h2>
            </div>
            <p>Inicie sesión con la cuenta de administrador.</p>
            <Link
              className="btn btn--primary"
              to="/login"
              onClick={() => installation.markInitialized()}
            >
              Ir a iniciar sesión
            </Link>
          </div>
        </div>
        <SetupFooter />
      </main>
    );
  }

  const updateField = (name, value) => {
    setForm((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => {
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
    if (name === 'setupToken' && generalError?.kind === 'token') {
      setGeneralError(null);
    }
  };

  const continueFromToken = () => {
    const error = validateSetupToken(form.setupToken);
    if (error) {
      setFieldErrors((current) => ({ ...current, setupToken: error }));
      tokenInputRef.current?.focus();
      return;
    }
    setFieldErrors((current) => {
      const next = { ...current };
      delete next.setupToken;
      return next;
    });
    setGeneralError(null);
    setStep(3);
  };

  const continueFromAccount = () => {
    const errors = validateAccount(form);
    setFieldErrors((current) => {
      const next = { ...current };
      for (const key of ['email', 'password', 'passwordConfirm']) delete next[key];
      return { ...next, ...errors };
    });
    if (errors.email) {
      emailInputRef.current?.focus();
      return;
    }
    if (errors.password) {
      passwordInputRef.current?.focus();
      return;
    }
    if (errors.passwordConfirm) {
      confirmInputRef.current?.focus();
      return;
    }
    setGeneralError(null);
    setStep(4);
  };

  const continueFromBaseUrl = () => {
    const { normalized, error } = normalizeBaseUrl(form.baseUrl);
    if (error) {
      setFieldErrors((current) => ({ ...current, baseUrl: error }));
      baseUrlInputRef.current?.focus();
      return;
    }
    setForm((current) => ({ ...current, baseUrl: normalized }));
    setFieldErrors((current) => {
      const next = { ...current };
      delete next.baseUrl;
      return next;
    });
    setGeneralError(null);
    setStep(5);
  };

  const goToStep = (target) => {
    if (busy) return;
    setGeneralError(null);
    setStep(target);
  };

  const goToTokenStep = () => {
    focusTokenOnStepRef.current = true;
    setGeneralError(null);
    setStep(2);
  };

  const submitSetup = async () => {
    if (busy || rateLimited) return;

    const { errors, normalizedBaseUrl } = validateAllSetupFields(form);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setGeneralError(null);
      if (errors.setupToken) {
        focusTokenOnStepRef.current = true;
        setStep(2);
      } else if (errors.email || errors.password || errors.passwordConfirm) {
        setStep(3);
      } else if (errors.baseUrl) {
        setStep(4);
      }
      return;
    }

    setBusy(true);
    setGeneralError(null);
    try {
      await apiRequest('/setup/complete', {
        method: 'POST',
        body: {
          setupToken: form.setupToken.trim(),
          email: normalizeEmail(form.email),
          password: form.password,
          baseUrl: normalizedBaseUrl,
        },
      });
      setSuccess(true);
    } catch (err) {
      const status = err?.status ?? 0;
      const code = err?.code;
      const described = describeError(err);

      if (status === 409) {
        installation.markInitialized();
        setCompleted(true);
      } else if (status === 403 || code === 'SETUP_TOKEN_INVALID') {
        const message = 'La clave de instalación no es válida o ya venció.';
        setFieldErrors({ setupToken: message });
        setGeneralError({
          kind: 'token',
          title: message,
          text: 'Revise los registros del servicio e intente nuevamente.',
          detail: described.detail,
        });
        setStep(5);
      } else if (status === 422 || code === 'VALIDATION_ERROR') {
        const mapped = mapServerFieldErrors(err.errors);
        if (Object.keys(mapped).length > 0) {
          setFieldErrors(mapped);
          setGeneralError({
            kind: 'validation',
            title: 'Revise los campos marcados e intente nuevamente.',
            text: 'No se creó la cuenta de administrador ni se modificó la configuración.',
            detail: described.detail,
          });
          let target = 4;
          if (mapped.setupToken) target = 2;
          else if (mapped.email || mapped.password || mapped.passwordConfirm) target = 3;
          setStep(target);
        } else {
          setGeneralError({
            kind: 'validation',
            title: 'Revise los campos marcados e intente nuevamente.',
            text: described.text || 'No se creó la cuenta de administrador ni se modificó la configuración.',
            detail: described.detail,
          });
        }
      } else if (status === 429 || code === 'RATE_LIMITED') {
        setRateLimited(true);
        setGeneralError({
          kind: 'rate-limit',
          title: 'Demasiados intentos.',
          text: 'Espere un minuto antes de volver a intentar.',
          detail: described.detail,
        });
      } else {
        setGeneralError({
          kind: 'generic',
          title: 'No se pudo completar la instalación.',
          text: 'Verifique que el servicio esté disponible e intente nuevamente.',
          detail: described.detail,
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleFormSubmit = (event) => {
    event.preventDefault();
    if (busy) return;
    if (step === 2) continueFromToken();
    else if (step === 3) continueFromAccount();
    else if (step === 4) continueFromBaseUrl();
    else if (step === 5) submitSetup();
  };

  const current = STEPS[step - 1];
  const emailNormalized = normalizeEmail(form.email);

  const generalErrorAlert = generalError ? (
    <SetupErrorAlert
      alertRef={alertRef}
      title={generalError.title}
      text={generalError.text}
      detail={generalError.detail}
    >
      {generalError.kind === 'token' && (
        <button type="button" className="btn" onClick={goToTokenStep}>
          Ir al paso 02 · Clave de instalación
        </button>
      )}
      {generalError.kind === 'generic' && (
        <button type="button" className="btn" onClick={submitSetup} disabled={busy}>
          <Icon name="refresh" />
          Reintentar
        </button>
      )}
    </SetupErrorAlert>
  ) : null;

  return (
    <main id="contenido" className="auth-page setup-page">
      <div className="setup-card">
        <header>
          <SetupBrand />
          <h1 ref={titleRef} id="setup-title" tabIndex={-1} className="setup-title">Configuración inicial</h1>
          <p className="setup-lead">
            Complete la configuración inicial de la instancia. Este proceso se realiza una sola vez;
            al completarlo, Relevo queda listo para iniciar sesión.
          </p>
        </header>

        <nav className="setup-steps" aria-label="Pasos de la configuración inicial">
          <ol>
            {STEPS.map((item, index) => {
              const position = index + 1;
              const isDone = position < step;
              const isCurrent = position === step;
              return (
                <li
                  key={item.num}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={isDone ? 'is-done' : undefined}
                >
                  <span className="setup-steps__num">{item.num}</span>
                  <span className="setup-steps__label">{item.short}</span>
                </li>
              );
            })}
          </ol>
        </nav>
        <p className="sr-only" role="status" aria-live="polite">
          Paso {step} de 5: {current.title}
        </p>

        <form className="setup-form" onSubmit={handleFormSubmit} noValidate aria-labelledby="setup-title">
          <section className="setup-step" aria-labelledby="setup-step-title">
            <div className="setup-step__head">
              <span className="setup-step__num" aria-hidden="true">{current.num}</span>
              <h2
                id="setup-step-title"
                ref={stepHeadingRef}
                tabIndex={-1}
                className="setup-step__title"
              >
                {current.title}
              </h2>
            </div>

            {step === 1 && (
              <>
                <p className="setup-step__text">
                  Esta es la configuración inicial única de la instancia. Se realiza una sola vez;
                  al completarla, Relevo queda listo para usar.
                </p>
                <div className="setup-step__body">
                  <h3 className="setup-step__sub">Qué se configura</h3>
                  <ul className="setup-list">
                    <li>
                      <span>
                        <strong>Cuenta de administrador:</strong> administra equipos, cuentas y
                        permisos. No es miembro de ningún equipo.
                      </span>
                    </li>
                    <li>
                      <span>
                        <strong>Dirección de la instancia:</strong> la URL con la que se accede a
                        Relevo; se usa para los enlaces de invitación y la validación de origen.
                      </span>
                    </li>
                  </ul>

                  <InfoAlert>
                    <p className="alert__text">
                      La base de datos ya está conectada por Docker Compose. No se solicitan datos de
                      conexión ni credenciales de base de datos.
                    </p>
                  </InfoAlert>

                  <h3 className="setup-step__sub">Comprobaciones</h3>
                  <ul className="setup-checks">
                    <li>
                      <Icon name="check" />
                      <span>
                        <strong>Servicio disponible</strong>{' '}
                        <span className="small muted">— la API respondió.</span>
                      </span>
                    </li>
                  </ul>
                </div>
                <div className="form-actions">
                  <button type="button" className="btn btn--primary" onClick={() => setStep(2)}>
                    Comenzar
                  </button>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <p className="setup-step__text">
                  Copie la clave de instalación desde los registros del servicio. Se muestra una sola
                  vez al arrancar la API.
                </p>
                {generalErrorAlert}
                <div className="setup-step__body">
                  <div className="field">
                    <label htmlFor="setup-token">Clave de instalación</label>
                    <input
                      ref={tokenInputRef}
                      id="setup-token"
                      name="setupToken"
                      type="password"
                      className="input mono"
                      autoComplete="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      placeholder="••••••••"
                      value={form.setupToken}
                      onChange={(event) => updateField('setupToken', event.target.value)}
                      aria-invalid={fieldErrors.setupToken ? 'true' : undefined}
                      aria-describedby={describedBy(
                        'setup-token-hint',
                        'setup-token-note',
                        fieldErrors.setupToken ? 'setup-token-error' : null,
                      )}
                      required
                    />
                    <p className="field__hint" id="setup-token-hint">
                      La clave aparece una sola vez en los registros del servicio. Ejecute{' '}
                      <code className="setup-code">docker compose logs api</code> y copie la línea
                      «Clave de instalación».
                    </p>
                    {fieldErrors.setupToken && (
                      <FieldError id="setup-token-error" message={fieldErrors.setupToken} />
                    )}
                  </div>

                  <InfoAlert id="setup-token-note" icon="key">
                    <p className="alert__text">
                      Sin la clave no se puede completar la instalación. Si reinicia el servicio antes
                      de completar, se genera una clave nueva.
                    </p>
                  </InfoAlert>
                </div>
                <div className="form-actions">
                  <button type="submit" className="btn btn--primary">Continuar</button>
                  <button type="button" className="btn btn--ghost" onClick={() => goToStep(1)}>
                    Volver
                  </button>
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <p className="setup-step__text">
                  Esta cuenta administra equipos, cuentas y permisos. No es miembro de ningún equipo.
                </p>
                {generalErrorAlert}
                <div className="setup-step__body">
                  <div className="field">
                    <label htmlFor="setup-email">Correo electrónico</label>
                    <input
                      ref={emailInputRef}
                      id="setup-email"
                      name="email"
                      type="email"
                      className="input"
                      autoComplete="email"
                      inputMode="email"
                      spellCheck={false}
                      placeholder="admin@ejemplo.test"
                      value={form.email}
                      onChange={(event) => updateField('email', event.target.value)}
                      aria-invalid={fieldErrors.email ? 'true' : undefined}
                      aria-describedby={describedBy(
                        'setup-email-hint',
                        fieldErrors.email ? 'setup-email-error' : null,
                      )}
                      required
                    />
                    <p className="field__hint" id="setup-email-hint">
                      Se usa para iniciar sesión. Se guarda en minúsculas.
                    </p>
                    {fieldErrors.email && (
                      <FieldError id="setup-email-error" message={fieldErrors.email} />
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor="setup-password">Contraseña</label>
                    <input
                      ref={passwordInputRef}
                      id="setup-password"
                      name="password"
                      type="password"
                      className="input"
                      autoComplete="new-password"
                      minLength={12}
                      value={form.password}
                      onChange={(event) => updateField('password', event.target.value)}
                      aria-invalid={fieldErrors.password ? 'true' : undefined}
                      aria-describedby={describedBy(
                        'setup-password-hint',
                        fieldErrors.password ? 'setup-password-error' : null,
                      )}
                      required
                    />
                    <p className="field__hint" id="setup-password-hint">Al menos 12 caracteres.</p>
                    {fieldErrors.password && (
                      <FieldError id="setup-password-error" message={fieldErrors.password} />
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor="setup-password-confirm">Confirmar contraseña</label>
                    <input
                      ref={confirmInputRef}
                      id="setup-password-confirm"
                      name="passwordConfirm"
                      type="password"
                      className="input"
                      autoComplete="new-password"
                      minLength={12}
                      value={form.passwordConfirm}
                      onChange={(event) => updateField('passwordConfirm', event.target.value)}
                      aria-invalid={fieldErrors.passwordConfirm ? 'true' : undefined}
                      aria-describedby={describedBy(
                        'setup-password-confirm-hint',
                        fieldErrors.passwordConfirm ? 'setup-password-confirm-error' : null,
                      )}
                      required
                    />
                    <p className="field__hint" id="setup-password-confirm-hint">
                      Escriba de nuevo la contraseña para confirmarla.
                    </p>
                    {fieldErrors.passwordConfirm && (
                      <FieldError
                        id="setup-password-confirm-error"
                        message={fieldErrors.passwordConfirm}
                      />
                    )}
                  </div>
                </div>
                <div className="form-actions">
                  <button type="submit" className="btn btn--primary">Continuar</button>
                  <button type="button" className="btn btn--ghost" onClick={() => goToStep(2)}>
                    Volver
                  </button>
                </div>
              </>
            )}

            {step === 4 && (
              <>
                <p className="setup-step__text">Indique la URL pública de esta instancia.</p>
                {generalErrorAlert}
                <div className="setup-step__body">
                  <div className="field">
                    <label htmlFor="setup-base-url">Dirección de la instancia</label>
                    <input
                      ref={baseUrlInputRef}
                      id="setup-base-url"
                      name="baseUrl"
                      type="url"
                      className="input mono"
                      autoComplete="url"
                      spellCheck={false}
                      value={form.baseUrl}
                      onChange={(event) => updateField('baseUrl', event.target.value)}
                      aria-invalid={fieldErrors.baseUrl ? 'true' : undefined}
                      aria-describedby={describedBy(
                        'setup-base-url-hint',
                        'setup-base-url-note',
                        fieldErrors.baseUrl ? 'setup-base-url-error' : null,
                      )}
                      required
                    />
                    <p className="field__hint" id="setup-base-url-hint">
                      Es la URL con la que se accede a Relevo. Se usa para los enlaces de invitación y
                      la validación de origen. Escríbala sin ruta, parámetros ni barra final.
                    </p>
                    {fieldErrors.baseUrl && (
                      <FieldError id="setup-base-url-error" message={fieldErrors.baseUrl} />
                    )}
                  </div>

                  <InfoAlert id="setup-base-url-note">
                    <p className="alert__text">
                      Si usa HTTPS detrás de un proxy, configure{' '}
                      <code className="setup-code">COOKIE_SECURE=true</code> en el servicio.
                    </p>
                  </InfoAlert>
                </div>
                <div className="form-actions">
                  <button type="submit" className="btn btn--primary">Continuar</button>
                  <button type="button" className="btn btn--ghost" onClick={() => goToStep(3)}>
                    Volver
                  </button>
                </div>
              </>
            )}

            {step === 5 && (
              <>
                <p className="setup-step__text">
                  Revise los datos antes de confirmar. La contraseña y la clave de instalación no se
                  muestran en el resumen.
                </p>
                {generalErrorAlert}
                <div className="setup-step__body">
                  <dl className="setup-summary">
                    <div>
                      <dt>Correo electrónico</dt>
                      <dd>{emailNormalized}</dd>
                    </div>
                    <div>
                      <dt>Dirección de la instancia</dt>
                      <dd className="mono">{form.baseUrl}</dd>
                    </div>
                  </dl>

                  <InfoAlert>
                    <p className="alert__text">
                      Al confirmar se crea la cuenta de administrador y se cierra la configuración
                      inicial. Después podrá iniciar sesión.
                    </p>
                  </InfoAlert>
                </div>
                <div className="form-actions">
                  <button
                    type="submit"
                    className="btn btn--primary"
                    disabled={busy || rateLimited}
                    aria-busy={busy ? 'true' : undefined}
                  >
                    {busy ? 'Completando instalación…' : 'Completar instalación'}
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => goToStep(4)}
                    disabled={busy}
                  >
                    Volver
                  </button>
                </div>
              </>
            )}
          </section>
        </form>
      </div>
      <SetupFooter />
    </main>
  );
}
