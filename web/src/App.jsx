import { useEffect } from 'react';
import { matchRoute } from './router/routes.js';
import { useRouter } from './router/Router.jsx';
import { SessionProvider, useSession } from './session/SessionContext.jsx';
import { useInstallation } from './session/InstallationContext.jsx';
import { readRememberedTeam, resolveInitialPath } from './lib/navigation.js';
import { IconSprite } from './components/Icon.jsx';
import { LoadingScreen } from './components/LoadingScreen.jsx';
import LoginPage from './pages/LoginPage.jsx';
import InvitePage from './pages/InvitePage.jsx';
import SetupPage, { SetupErrorState, SetupLoadingState } from './pages/SetupPage.jsx';
import TeamShell from './pages/TeamShell.jsx';
import AdminShell from './pages/AdminShell.jsx';
import NoTeamsPage from './pages/NoTeamsPage.jsx';

const DEFAULT_TITLE = 'Relevo — Tablero de equipo';
const SETUP_TITLE = 'Configuración inicial · Relevo';

function Redirect({ to }) {
  const { navigate } = useRouter();
  useEffect(() => {
    navigate(to, { replace: true });
  }, [navigate, to]);
  return <LoadingScreen text="Redirigiendo…" />;
}

function Landing() {
  const session = useSession();
  if (session.status === 'anonymous') return <Redirect to="/login" />;
  if (session.status === 'authenticated' && session.me) {
    return <Redirect to={resolveInitialPath(session.me, readRememberedTeam())} />;
  }
  return <LoadingScreen text="Cargando sesión…" />;
}

function AppRoutes({ route }) {
  const session = useSession();

  if (session.status === 'loading') {
    return <LoadingScreen text="Cargando sesión…" />;
  }
  if (route.name === 'login') {
    return <LoginPage />;
  }
  if (route.name === 'invite') {
    return <InvitePage token={route.token} />;
  }
  if (route.name === 'root' || route.name === 'unknown') {
    return <Landing />;
  }
  if (route.name === 'no-teams') {
    return <NoTeamsPage />;
  }
  if (route.name === 'admin') {
    return <AdminShell section={route.section} />;
  }
  if (route.name === 'team') {
    return <TeamShell teamId={route.teamId} segment={route.segment} />;
  }
  return <Landing />;
}

export default function App() {
  const installation = useInstallation();
  const router = useRouter();
  const route = matchRoute(router.pathname);

  useEffect(() => {
    document.title = route.name === 'setup' ? SETUP_TITLE : DEFAULT_TITLE;
  }, [route.name]);

  let content;
  if (installation.status === 'loading') {
    content = <SetupLoadingState />;
  } else if (installation.status === 'error') {
    content = <SetupErrorState onRetry={installation.retry} />;
  } else if (!installation.initialized) {
    content = route.name === 'setup' ? <SetupPage /> : <Redirect to="/setup" />;
  } else if (route.name === 'setup') {
    content = <SetupPage alreadyInitialized />;
  } else {
    content = (
      <SessionProvider>
        <AppRoutes route={route} />
      </SessionProvider>
    );
  }

  return (
    <>
      <IconSprite />
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      {content}
    </>
  );
}
