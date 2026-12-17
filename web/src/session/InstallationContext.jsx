import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

const InstallationContext = createContext(null);

export const SETUP_STATUS_ERROR_MESSAGE =
  'No se pudo consultar el estado de la instalación. Verifique que el servicio esté disponible e intente nuevamente.';

/** Consulta pública GET /api/setup/status (mismo origen, sin caché). */
export async function fetchSetupStatus({ signal } = {}) {
  let response;
  try {
    response = await fetch('/api/setup/status', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new Error('SETUP_STATUS_NETWORK_ERROR');
  }

  if (!response.ok) {
    throw new Error(`SETUP_STATUS_HTTP_${response.status}`);
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('SETUP_STATUS_INVALID_RESPONSE');
  }

  if (!data || typeof data.initialized !== 'boolean') {
    throw new Error('SETUP_STATUS_INVALID_RESPONSE');
  }

  return data.initialized;
}

export function InstallationProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', initialized: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let active = true;

    setState((current) => ({ ...current, status: 'loading', error: null }));

    (async () => {
      try {
        const initialized = await fetchSetupStatus({ signal: controller?.signal });
        if (!active || requestIdRef.current !== requestId) return;
        setState({ status: 'ready', initialized, error: null });
      } catch (error) {
        if (error?.name === 'AbortError') return;
        if (!active || requestIdRef.current !== requestId) return;
        setState({ status: 'error', initialized: null, error });
      }
    })();

    return () => {
      active = false;
      controller?.abort();
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);

  const markInitialized = useCallback(() => {
    requestIdRef.current += 1;
    setState({ status: 'ready', initialized: true, error: null });
  }, []);

  const value = useMemo(() => ({
    status: state.status,
    initialized: state.initialized,
    error: state.error,
    retry,
    markInitialized,
  }), [state.status, state.initialized, state.error, retry, markInitialized]);

  return <InstallationContext.Provider value={value}>{children}</InstallationContext.Provider>;
}

export function useInstallation() {
  const context = useContext(InstallationContext);
  if (!context) throw new Error('useInstallation debe usarse dentro de InstallationProvider');
  return context;
}
