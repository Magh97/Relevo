import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../lib/api.js';
import { useRouter } from '../router/Router.jsx';

const SessionContext = createContext(null);

export function SessionProvider({ children }) {
  const { navigate } = useRouter();
  const [state, setState] = useState({ status: 'loading', me: null });

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const me = await apiRequest('/me');
        if (active) setState({ status: 'authenticated', me });
      } catch {
        if (active) setState({ status: 'anonymous', me: null });
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const setMe = useCallback((me) => {
    setState({ status: 'authenticated', me });
  }, []);

  const login = useCallback(async (email, password) => {
    const me = await apiRequest('/auth/login', { method: 'POST', body: { email, password } });
    setState({ status: 'authenticated', me });
    return me;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // La sesión se limpia localmente aunque el servidor ya la hubiera vencido.
    }
    setState({ status: 'anonymous', me: null });
    navigate('/login', { replace: true });
  }, [navigate]);

  const authedRequest = useCallback(async (path, options) => {
    try {
      return await apiRequest(path, options);
    } catch (error) {
      if (error?.status === 401 && error?.code === 'AUTH_REQUIRED') {
        setState({ status: 'anonymous', me: null });
        navigate('/login', { replace: true });
      }
      throw error;
    }
  }, [navigate]);

  const closeEmulation = useCallback(async () => {
    const emulation = state.me?.emulation;
    if (!emulation) return;
    await authedRequest(`/admin/emulations/${emulation.id}`, { method: 'DELETE' });
    const me = await apiRequest('/me');
    setState({ status: 'authenticated', me });
  }, [state.me, authedRequest]);

  const value = useMemo(() => ({
    status: state.status,
    me: state.me,
    login,
    logout,
    setMe,
    authedRequest,
    closeEmulation,
  }), [state.status, state.me, login, logout, setMe, authedRequest, closeEmulation]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession debe usarse dentro de SessionProvider');
  return context;
}
