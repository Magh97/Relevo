import { useEffect } from 'react';
import { matchRoute } from './router/routes.js';
import { useRouter } from './router/Router.jsx';
import { useSession } from './session/SessionContext.jsx';
import { readRememberedTeam, resolveInitialPath } from './lib/navigation.js';
import { IconSprite } from './components/Icon.jsx';
import { LoadingScreen } from './components/LoadingScreen.jsx';
import LoginPage from './pages/LoginPage.jsx';
import InvitePage from './pages/InvitePage.jsx';
import TeamShell from './pages/TeamShell.jsx';
import AdminShell from './pages/AdminShell.jsx';
import NoTeamsPage from './pages/NoTeamsPage.jsx';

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

export default function App() {
  const session = useSession();
  const router = useRouter();
  const route = matchRoute(router.pathname);

  let content;
  if (session.status === 'loading') {
    content = <LoadingScreen text="Cargando sesión…" />;
  } else if (route.name === 'login') {
    content = <LoginPage />;
  } else if (route.name === 'invite') {
    content = <InvitePage token={route.token} />;
  } else if (route.name === 'root' || route.name === 'unknown') {
    content = <Landing />;
  } else if (route.name === 'no-teams') {
    content = <NoTeamsPage />;
  } else if (route.name === 'admin') {
    content = <AdminShell section={route.section} />;
  } else if (route.name === 'team') {
    content = <TeamShell teamId={route.teamId} segment={route.segment} />;
  } else {
    content = <Landing />;
  }

  return (
    <>
      <IconSprite />
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      {content}
    </>
  );
}
