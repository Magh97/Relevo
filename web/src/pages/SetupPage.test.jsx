import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App.jsx';
import { RouterProvider } from '../router/Router.jsx';
import { InstallationProvider } from '../session/InstallationContext.jsx';
import { createFetchMock, jsonResponse, problemResponse } from '../test/setupFetch.js';

const TOKEN = 'clave-instalacion-secreta';
const PASSWORD = 'contrasena-segura-1';
const EMAIL = 'Admin@Ejemplo.Test';

function renderApp(path, fetchMock) {
  window.history.replaceState({}, '', path);
  vi.stubGlobal('fetch', fetchMock);
  return render(
    <RouterProvider>
      <InstallationProvider>
        <App />
      </InstallationProvider>
    </RouterProvider>,
  );
}

function requestedUrls(fetchMock) {
  return fetchMock.mock.calls.map(([url]) => String(url));
}

function inputByLabel(label) {
  return screen.getByLabelText(label, { selector: 'input' });
}

async function reachSummary(user, { token = TOKEN, email = EMAIL, password = PASSWORD, confirm = password, baseUrl } = {}) {
  await user.click(screen.getByRole('button', { name: 'Comenzar' }));
  await user.type(inputByLabel('Clave de instalación'), token);
  await user.click(screen.getByRole('button', { name: 'Continuar' }));

  await user.type(inputByLabel('Correo electrónico'), email);
  await user.type(inputByLabel('Contraseña'), password);
  await user.type(inputByLabel('Confirmar contraseña'), confirm);
  await user.click(screen.getByRole('button', { name: 'Continuar' }));

  if (baseUrl !== undefined) {
    const input = inputByLabel('Dirección de la instancia');
    await user.clear(input);
    await user.type(input, baseUrl);
  }
  await user.click(screen.getByRole('button', { name: 'Continuar' }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  document.title = 'Relevo — Tablero de equipo';
  window.history.replaceState({}, '', '/');
});

describe('bootstrap del estado de instalación', () => {
  it.each(['/', '/login', '/invite/token-1', '/t/team-1', '/admin'])
    ('con initialized:false redirige %s a /setup sin llamar /api/me', async (path) => {
      const fetchMock = createFetchMock({ setupStatus: { initialized: false } });
      renderApp(path, fetchMock);

      await waitFor(() => expect(window.location.pathname).toBe('/setup'));
      await screen.findByRole('button', { name: 'Comenzar' });
      expect(screen.getByRole('heading', { level: 1, name: 'Configuración inicial' })).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledWith('/api/setup/status', expect.objectContaining({
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
      }));
      expect(requestedUrls(fetchMock)).not.toContain('/api/me');
    });

  it('muestra la instalación ya completa en /setup con initialized:true y enlaza a /login', async () => {
    const user = userEvent.setup();
    const fetchMock = createFetchMock({ setupStatus: { initialized: true } });
    renderApp('/setup', fetchMock);

    expect(await screen.findByRole('heading', { level: 1, name: 'La instalación ya está completa' })).toBeInTheDocument();
    expect(document.title).toBe('Configuración inicial · Relevo');
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    expect(requestedUrls(fetchMock)).not.toContain('/api/me');

    const link = screen.getByRole('link', { name: 'Ir a iniciar sesión' });
    expect(link).toHaveAttribute('href', '/login');
    await user.click(link);

    await waitFor(() => expect(window.location.pathname).toBe('/login'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(document.title).toBe('Relevo — Tablero de equipo');
  });

  it('muestra error con Reintentar si falla la red y continúa al reintentar con éxito', async () => {
    const user = userEvent.setup();
    const fetchMock = createFetchMock({
      setupStatusResponses: [
        new TypeError('Failed to fetch'),
        jsonResponse(200, { initialized: true }),
      ],
    });
    renderApp('/login', fetchMock);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('No se pudo consultar el estado de la instalación.');
    expect(alert).toHaveTextContent('Verifique que el servicio esté disponible e intente nuevamente.');
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Iniciar sesión' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(requestedUrls(fetchMock).filter((url) => url === '/api/setup/status')).toHaveLength(2);
  });

  it('trata un 503 de /api/setup/status como estado de error con Reintentar', async () => {
    const fetchMock = createFetchMock({
      setupStatusResponses: [
        problemResponse(503, 'SERVICE_UNAVAILABLE', 'Servicio no disponible', 'No disponible.'),
      ],
    });
    renderApp('/setup', fetchMock);

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo consultar el estado de la instalación.');
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    expect(document.title).toBe('Configuración inicial · Relevo');
  });
});

describe('SetupPage · flujo guiado', () => {
  it('recorre los 5 pasos, envía el payload correcto y muestra éxito con enlace a /login', async () => {
    const user = userEvent.setup();
    let resolveComplete;
    const completeHandler = vi.fn(() => new Promise((resolve) => {
      resolveComplete = resolve;
    }));
    const fetchMock = createFetchMock({
      setupStatus: { initialized: false },
      completeHandler,
    });
    renderApp('/setup', fetchMock);

    await screen.findByRole('button', { name: 'Comenzar' });
    expect(screen.getByRole('heading', { level: 1, name: 'Configuración inicial' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(document.title).toBe('Configuración inicial · Relevo');
    expect(screen.getAllByText('Relevo · Tablero de equipo').length).toBeGreaterThan(0);
    expect(document.querySelector('.setup-brand__mark')).toBeInTheDocument();
    expect(screen.getByText(/la API respondió/)).toBeInTheDocument();
    expect(screen.getByText(/Docker Compose/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Comenzar' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Clave de instalación' })).toBeInTheDocument();
    expect(screen.getAllByText(/docker compose logs api/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Sin la clave no se puede completar la instalación/)).toBeInTheDocument();

    const tokenInput = inputByLabel('Clave de instalación');
    expect(tokenInput).toHaveAttribute('type', 'password');
    expect(tokenInput).toHaveAttribute('autocomplete', 'off');
    await user.type(tokenInput, TOKEN);
    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(screen.getByRole('heading', { level: 2, name: 'Cuenta de administrador' })).toBeInTheDocument();
    expect(screen.getByText(/No es miembro de ningún equipo/)).toBeInTheDocument();
    await user.type(inputByLabel('Correo electrónico'), EMAIL);
    await user.type(inputByLabel('Contraseña'), PASSWORD);
    await user.type(inputByLabel('Confirmar contraseña'), PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(screen.getByRole('heading', { level: 2, name: 'Dirección de la instancia' })).toBeInTheDocument();
    const baseUrlInput = inputByLabel('Dirección de la instancia');
    expect(baseUrlInput).toHaveValue(window.location.origin);
    expect(screen.getAllByText(/COOKIE_SECURE=true/).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(screen.getByRole('heading', { level: 2, name: 'Resumen y confirmar' })).toBeInTheDocument();
    expect(screen.getByText('admin@ejemplo.test')).toBeInTheDocument();
    expect(screen.getByText(window.location.origin)).toBeInTheDocument();
    expect(screen.queryByText(PASSWORD)).not.toBeInTheDocument();
    expect(screen.queryByText(TOKEN)).not.toBeInTheDocument();
    expect(screen.queryByText(/definida/i)).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain(PASSWORD);
    expect(document.body.textContent).not.toContain(TOKEN);

    const submit = screen.getByRole('button', { name: 'Completar instalación' });
    expect(submit).toHaveAttribute('type', 'submit');
    await user.click(submit);

    const busyButton = screen.getByRole('button', { name: 'Completando instalación…' });
    expect(busyButton).toBeDisabled();
    expect(busyButton).toHaveAttribute('aria-busy', 'true');
    expect(completeHandler).toHaveBeenCalledTimes(1);
    const [url, options] = completeHandler.mock.calls[0];
    expect(url).toBe('/api/setup/complete');
    expect(options.method).toBe('POST');
    expect(options.credentials).toBe('same-origin');
    expect(options.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(options.body)).toEqual({
      setupToken: TOKEN,
      email: 'admin@ejemplo.test',
      password: PASSWORD,
      baseUrl: window.location.origin,
    });

    await act(async () => {
      resolveComplete(jsonResponse(201, { ok: true }));
    });

    expect(await screen.findByRole('heading', { name: 'Instalación completada' })).toBeInTheDocument();
    expect(screen.getByText('Inicie sesión con la cuenta de administrador.')).toBeInTheDocument();
    const loginLink = screen.getByRole('link', { name: 'Ir a iniciar sesión' });
    expect(loginLink).toHaveAttribute('href', '/login');
    expect(screen.queryByRole('form')).not.toBeInTheDocument();

    await user.click(loginLink);
    await waitFor(() => expect(window.location.pathname).toBe('/login'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(requestedUrls(fetchMock)).not.toContain('/api/auth/login');
    expect(document.title).toBe('Relevo — Tablero de equipo');
  });

  it('valida cliente token, correo, contraseña y confirmación sin avanzar ni enviar', async () => {
    const user = userEvent.setup();
    const completeHandler = vi.fn();
    const fetchMock = createFetchMock({
      setupStatus: { initialized: false },
      completeHandler,
    });
    renderApp('/setup', fetchMock);

    await screen.findByRole('button', { name: 'Comenzar' });
    await user.click(screen.getByRole('button', { name: 'Comenzar' }));

    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    const tokenInput = inputByLabel('Clave de instalación');
    expect(tokenInput).toHaveAttribute('aria-invalid', 'true');
    expect(tokenInput.getAttribute('aria-describedby')).toContain('setup-token-error');
    expect(screen.getByText('La clave de instalación es obligatoria.')).toBeInTheDocument();
    expect(tokenInput).toHaveFocus();
    expect(screen.getByRole('heading', { level: 2, name: 'Clave de instalación' })).toBeInTheDocument();

    await user.type(tokenInput, TOKEN);
    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    await user.type(inputByLabel('Correo electrónico'), 'admin@ejemplo');
    await user.type(inputByLabel('Contraseña'), 'corta');
    await user.type(inputByLabel('Confirmar contraseña'), 'otra-cosa');
    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    const emailInput = inputByLabel('Correo electrónico');
    const passwordInput = inputByLabel('Contraseña');
    const confirmInput = inputByLabel('Confirmar contraseña');
    expect(emailInput).toHaveAttribute('aria-invalid', 'true');
    expect(passwordInput).toHaveAttribute('aria-invalid', 'true');
    expect(confirmInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('El formato del correo electrónico no es válido.')).toBeInTheDocument();
    expect(screen.getByText('La contraseña debe tener al menos 12 caracteres.')).toBeInTheDocument();
    expect(screen.getByText(/Las contraseñas no coinciden/)).toBeInTheDocument();
    expect(emailInput).toHaveFocus();
    expect(screen.getByRole('heading', { level: 2, name: 'Cuenta de administrador' })).toBeInTheDocument();

    await user.clear(emailInput);
    await user.type(emailInput, 'admin@ejemplo.test');
    await user.clear(passwordInput);
    await user.type(passwordInput, PASSWORD);
    await user.clear(confirmInput);
    await user.type(confirmInput, PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Dirección de la instancia' })).toBeInTheDocument();
    expect(completeHandler).not.toHaveBeenCalled();
  }, 15000);

  it('valida cliente la URL absoluta http/https sin ruta, query ni credenciales', async () => {
    const user = userEvent.setup();
    const completeHandler = vi.fn();
    const fetchMock = createFetchMock({
      setupStatus: { initialized: false },
      completeHandler,
    });
    renderApp('/setup', fetchMock);

    await screen.findByRole('button', { name: 'Comenzar' });
    await user.click(screen.getByRole('button', { name: 'Comenzar' }));
    await user.type(inputByLabel('Clave de instalación'), TOKEN);
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    await user.type(inputByLabel('Correo electrónico'), 'admin@ejemplo.test');
    await user.type(inputByLabel('Contraseña'), PASSWORD);
    await user.type(inputByLabel('Confirmar contraseña'), PASSWORD);
    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    const baseUrlInput = inputByLabel('Dirección de la instancia');
    const replaceUrl = async (value) => {
      await user.clear(baseUrlInput);
      await user.paste(value);
    };

    await replaceUrl('https://relevo.ejemplo.test/ruta');
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(baseUrlInput).toHaveAttribute('aria-invalid', 'true');
    expect(baseUrlInput).toHaveFocus();
    expect(screen.getByText('La dirección no puede incluir una ruta.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Dirección de la instancia' })).toBeInTheDocument();

    await replaceUrl('ftp://relevo.ejemplo.test');
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByText(/La dirección no es válida/)).toBeInTheDocument();

    await replaceUrl('https://user:pass@relevo.ejemplo.test');
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByText('La dirección no puede incluir credenciales.')).toBeInTheDocument();

    await replaceUrl('https://relevo.ejemplo.test/?x=1');
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByText(/La dirección no es válida/)).toBeInTheDocument();

    await replaceUrl('https://relevo.ejemplo.test/');
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Resumen y confirmar' })).toBeInTheDocument();
    expect(screen.getByText('https://relevo.ejemplo.test')).toBeInTheDocument();
    expect(completeHandler).not.toHaveBeenCalled();
  }, 15000);

  it('no muestra contraseña ni clave en el resumen y conserva los datos al volver', async () => {
    const user = userEvent.setup();
    const fetchMock = createFetchMock({ setupStatus: { initialized: false } });
    renderApp('/setup', fetchMock);
    await screen.findByRole('button', { name: 'Comenzar' });

    await reachSummary(user, { baseUrl: 'https://relevo.ejemplo.test' });
    expect(screen.getByRole('heading', { level: 2, name: 'Resumen y confirmar' })).toBeInTheDocument();
    expect(document.body.textContent).not.toContain(PASSWORD);
    expect(document.body.textContent).not.toContain(TOKEN);
    expect(screen.queryByText(/Contraseña:/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Volver' }));
    expect(inputByLabel('Dirección de la instancia')).toHaveValue('https://relevo.ejemplo.test');
    await user.click(screen.getByRole('button', { name: 'Volver' }));
    expect(inputByLabel('Correo electrónico')).toHaveValue(EMAIL);
    expect(inputByLabel('Contraseña')).toHaveValue(PASSWORD);
  });

  it('muestra la clave inválida como alerta enfocada y permite volver al paso 02 con foco en el campo', async () => {
    const user = userEvent.setup();
    const completeHandler = vi.fn().mockResolvedValue(
      problemResponse(403, 'SETUP_TOKEN_INVALID', 'Clave de instalación inválida', 'La clave es inválida.'),
    );
    const fetchMock = createFetchMock({
      setupStatus: { initialized: false },
      completeHandler,
    });
    renderApp('/setup', fetchMock);
    await screen.findByRole('button', { name: 'Comenzar' });

    await reachSummary(user, { baseUrl: 'https://relevo.ejemplo.test' });
    await user.click(screen.getByRole('button', { name: 'Completar instalación' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('La clave de instalación no es válida o ya venció.');
    expect(alert).toHaveTextContent('Revise los registros del servicio e intente nuevamente.');
    expect(alert).toHaveFocus();
    expect(screen.getByRole('heading', { level: 2, name: 'Resumen y confirmar' })).toBeInTheDocument();

    const control = screen.getByRole('button', { name: 'Ir al paso 02 · Clave de instalación' });
    await user.click(control);

    expect(screen.getByRole('heading', { level: 2, name: 'Clave de instalación' })).toBeInTheDocument();
    const tokenInput = inputByLabel('Clave de instalación');
    await waitFor(() => expect(tokenInput).toHaveFocus());
    expect(tokenInput).toHaveValue(TOKEN);
    expect(tokenInput).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('La clave de instalación no es válida o ya venció.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(inputByLabel('Correo electrónico')).toHaveValue(EMAIL);
    expect(inputByLabel('Contraseña')).toHaveValue(PASSWORD);
  });

  it('mapea 422 por campo y lleva al paso del primer error', async () => {
    const user = userEvent.setup();
    const completeHandler = vi.fn().mockResolvedValue(
      problemResponse(422, 'VALIDATION_ERROR', 'Los datos proporcionados no son válidos.', 'Revise los campos.', [
        { field: 'email', message: 'El email no tiene un formato válido.' },
        { field: 'password', message: 'La contraseña debe tener al menos 12 caracteres.' },
        { field: 'baseUrl', message: 'La dirección no puede incluir una ruta.' },
      ]),
    );
    const fetchMock = createFetchMock({
      setupStatus: { initialized: false },
      completeHandler,
    });
    renderApp('/setup', fetchMock);
    await screen.findByRole('button', { name: 'Comenzar' });

    await reachSummary(user, { baseUrl: 'https://relevo.ejemplo.test' });
    await user.click(screen.getByRole('button', { name: 'Completar instalación' }));

    expect(await screen.findByRole('heading', { level: 2, name: 'Cuenta de administrador' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Revise los campos marcados e intente nuevamente.');
    expect(screen.getByText('El email no tiene un formato válido.')).toBeInTheDocument();
    expect(screen.getByText('La contraseña debe tener al menos 12 caracteres.')).toBeInTheDocument();
    expect(inputByLabel('Correo electrónico')).toHaveAttribute('aria-invalid', 'true');
    expect(inputByLabel('Correo electrónico')).toHaveValue(EMAIL);
    expect(inputByLabel('Contraseña')).toHaveValue(PASSWORD);
    expect(completeHandler).toHaveBeenCalledTimes(1);
  });

  it('mapea 422 de dirección al paso 04 y muestra resumen si no hay detalle', async () => {
    const user = userEvent.setup();
    const completeHandler = vi.fn()
      .mockResolvedValueOnce(
        problemResponse(422, 'VALIDATION_ERROR', 'Los datos proporcionados no son válidos.', 'Revise.', [
          { field: 'baseUrl', message: 'La dirección no puede incluir una ruta.' },
        ]),
      )
      .mockResolvedValueOnce(
        problemResponse(422, 'VALIDATION_ERROR', 'Los datos proporcionados no son válidos.', 'Revise.'),
      );
    const fetchMock = createFetchMock({
      setupStatus: { initialized: false },
      completeHandler,
    });
    renderApp('/setup', fetchMock);
    await screen.findByRole('button', { name: 'Comenzar' });

    await reachSummary(user, { baseUrl: 'https://relevo.ejemplo.test' });
    await user.click(screen.getByRole('button', { name: 'Completar instalación' }));

    expect(await screen.findByRole('heading', { level: 2, name: 'Dirección de la instancia' })).toBeInTheDocument();
    expect(screen.getByText('La dirección no puede incluir una ruta.')).toBeInTheDocument();
    expect(inputByLabel('Dirección de la instancia')).toHaveAttribute('aria-invalid', 'true');

    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    await user.click(screen.getByRole('button', { name: 'Completar instalación' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Revise los campos marcados e intente nuevamente.');
    expect(screen.getByRole('heading', { level: 2, name: 'Resumen y confirmar' })).toBeInTheDocument();
  });

  it('muestra el 429 como alerta y deshabilita el envío sin reintentar', async () => {
    const user = userEvent.setup();
    const completeHandler = vi.fn().mockResolvedValue(
      problemResponse(429, 'RATE_LIMITED', 'Demasiados intentos', 'Espere un minuto.'),
    );
    const fetchMock = createFetchMock({
      setupStatus: { initialized: false },
      completeHandler,
    });
    renderApp('/setup', fetchMock);
    await screen.findByRole('button', { name: 'Comenzar' });

    await reachSummary(user, { baseUrl: 'https://relevo.ejemplo.test' });
    await user.click(screen.getByRole('button', { name: 'Completar instalación' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Demasiados intentos.');
    expect(alert).toHaveTextContent('Espere un minuto antes de volver a intentar.');
    expect(alert).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Completar instalación' })).toBeDisabled();
    expect(completeHandler).toHaveBeenCalledTimes(1);
  });

  it('un 409 reemplaza el formulario por la pantalla de instalación ya completa', async () => {
    const user = userEvent.setup();
    const completeHandler = vi.fn().mockResolvedValue(
      problemResponse(409, 'SETUP_ALREADY_COMPLETED', 'Instalación ya completada', 'La instancia ya fue configurada.'),
    );
    const fetchMock = createFetchMock({
      setupStatus: { initialized: false },
      completeHandler,
    });
    renderApp('/setup', fetchMock);
    await screen.findByRole('button', { name: 'Comenzar' });

    await reachSummary(user, { baseUrl: 'https://relevo.ejemplo.test' });
    await user.click(screen.getByRole('button', { name: 'Completar instalación' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'La instalación ya está completa' })).toBeInTheDocument();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    expect(screen.queryByText(PASSWORD)).not.toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Ir a iniciar sesión' });
    expect(link).toHaveAttribute('href', '/login');

    await user.click(link);
    await waitFor(() => expect(window.location.pathname).toBe('/login'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(completeHandler).toHaveBeenCalledTimes(1);
  });

  it('ante error de red muestra alerta genérica y permite reintentar conservando los datos', async () => {
    const user = userEvent.setup();
    const completeHandler = vi.fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(jsonResponse(201, { ok: true }));
    const fetchMock = createFetchMock({
      setupStatus: { initialized: false },
      completeHandler,
    });
    renderApp('/setup', fetchMock);
    await screen.findByRole('button', { name: 'Comenzar' });

    await reachSummary(user, { baseUrl: 'https://relevo.ejemplo.test/' });
    await user.click(screen.getByRole('button', { name: 'Completar instalación' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('No se pudo completar la instalación.');
    expect(alert).toHaveTextContent('Verifique que el servicio esté disponible e intente nuevamente.');
    expect(screen.getByRole('heading', { level: 2, name: 'Resumen y confirmar' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('heading', { name: 'Instalación completada' })).toBeInTheDocument();
    expect(completeHandler).toHaveBeenCalledTimes(2);
    const firstPayload = JSON.parse(completeHandler.mock.calls[0][1].body);
    const secondPayload = JSON.parse(completeHandler.mock.calls[1][1].body);
    expect(secondPayload).toEqual(firstPayload);
    expect(secondPayload).toEqual({
      setupToken: TOKEN,
      email: 'admin@ejemplo.test',
      password: PASSWORD,
      baseUrl: 'https://relevo.ejemplo.test',
    });
  });
});
