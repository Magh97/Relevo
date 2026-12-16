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
import BoardPage from './BoardPage.jsx';
import RequestsPage from './RequestsPage.jsx';
import SprintsPage from './SprintsPage.jsx';
import MembersPage from './MembersPage.jsx';
import CategoriesPage from './CategoriesPage.jsx';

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
        {sectionId === 'board' ? (
          <BoardPage teamId={teamId} membership={membership} />
        ) : sectionId === 'requests' ? (
          <RequestsPage teamId={teamId} membership={membership} />
        ) : sectionId === 'sprints' ? (
          <SprintsPage teamId={teamId} membership={membership} />
        ) : sectionId === 'members' ? (
          <MembersPage teamId={teamId} membership={membership} />
        ) : sectionId === 'categories' ? (
          <CategoriesPage teamId={teamId} membership={membership} />
        ) : (
          <PlaceholderPage label={`Equipo · ${membership.teamName}`} title={section.label} />
        )}
      </main>
    </div>
  );
}
