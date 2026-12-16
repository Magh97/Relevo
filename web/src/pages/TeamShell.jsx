import { useEffect } from 'react';
import { useRouter } from '../router/Router.jsx';
import { useSession } from '../session/SessionContext.jsx';
import {
  TEAM_SECTIONS,
  readRememberedTeam,
  rememberTeam,
  resolveInitialPath,
  sectionFromSegment,
  teamPath,
  teamSections,
} from '../lib/navigation.js';
import { TopBar } from '../components/TopBar.jsx';
import { PlaceholderPage } from '../components/PlaceholderPage.jsx';
import { EmulationBand } from '../components/EmulationBand.jsx';
import { LoadingScreen } from '../components/LoadingScreen.jsx';

export default function TeamShell({ teamId, segment }) {
  const session = useSession();
  const { navigate } = useRouter();
  const me = session.me;
  const sectionId = sectionFromSegment(segment);
  const membership = me?.memberships?.find((item) => item.teamId === teamId);
  const allowed = Boolean(membership && sectionId && teamSections(membership.role).some((item) => item.id === sectionId));

  let redirectTo = null;
  if (!me) {
    redirectTo = '/login';
  } else if (me.isAdmin && me.memberships.length === 0) {
    redirectTo = '/admin';
  } else if (!membership) {
    redirectTo = resolveInitialPath(me, readRememberedTeam());
  } else if (!allowed) {
    redirectTo = teamPath(teamId, 'board');
  }

  useEffect(() => {
    if (redirectTo) navigate(redirectTo, { replace: true });
  }, [redirectTo, navigate]);

  useEffect(() => {
    if (membership) rememberTeam(teamId);
  }, [membership, teamId]);

  if (redirectTo || !membership || !allowed) {
    return <LoadingScreen text="Redirigiendo…" />;
  }

  const section = TEAM_SECTIONS[sectionId];
  const handleTeamChange = (nextTeamId) => {
    rememberTeam(nextTeamId);
    navigate(teamPath(nextTeamId, 'board'));
  };

  return (
    <div className={me.emulation ? 'has-emulation' : undefined}>
      <EmulationBand emulation={me.emulation} onExit={() => session.closeEmulation()} />
      <TopBar
        me={me}
        membership={membership}
        sectionId={sectionId}
        onTeamChange={handleTeamChange}
        onLogout={() => session.logout()}
      />
      <main id="contenido" className="page">
        <PlaceholderPage
          label={`Equipo · ${membership.teamName}`}
          title={section.label}
          note={sectionId === 'board'
            ? 'El tablero del equipo se implementará en una próxima iteración.'
            : undefined}
        />
      </main>
    </div>
  );
}
