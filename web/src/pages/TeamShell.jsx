import { useEffect, useState } from 'react';
import { Link, useRouter } from '../router/Router.jsx';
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
import { Icon } from '../components/Icon.jsx';
import { UserMenu } from '../components/UserMenu.jsx';
import { nativeTimeZone } from '../lib/date.js';
import BoardPage from './BoardPage.jsx';
import RequestsPage from './RequestsPage.jsx';
import SprintsPage from './SprintsPage.jsx';
import MembersPage from './MembersPage.jsx';
import CategoriesPage from './CategoriesPage.jsx';

export default function TeamShell({ teamId, segment }) {
  const session = useSession();
  const { navigate } = useRouter();
  const { authedRequest } = session;
  const me = session.me;
  const sectionId = sectionFromSegment(segment);
  const membership = me?.memberships?.find((item) => item.teamId === teamId);
  const isEmulatingAdmin = Boolean(me?.isAdmin && me?.emulation);
  const [emulatedTeam, setEmulatedTeam] = useState(null);

  useEffect(() => {
    if (!isEmulatingAdmin) {
      setEmulatedTeam(null);
      return undefined;
    }
    let active = true;
    (async () => {
      try {
        const list = await authedRequest('/admin/teams');
        if (active) {
          setEmulatedTeam((Array.isArray(list) ? list : []).find((item) => item.id === teamId) ?? null);
        }
      } catch {
        if (active) setEmulatedTeam(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [isEmulatingAdmin, teamId, authedRequest]);

  const membershipForShell = membership ?? (isEmulatingAdmin ? {
    teamId,
    teamName: emulatedTeam?.name ?? 'Equipo',
    timezone: emulatedTeam?.timezone ?? nativeTimeZone(),
    role: 'member',
  } : null);
  const allowed = Boolean(
    membershipForShell
    && sectionId
    && (isEmulatingAdmin
      ? sectionId === 'board'
      : teamSections(membershipForShell.role).some((item) => item.id === sectionId)),
  );

  let redirectTo = null;
  if (!me) {
    redirectTo = '/login';
  } else if (isEmulatingAdmin) {
    if (sectionId !== 'board') redirectTo = teamPath(teamId, 'board');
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

  if (redirectTo || !membershipForShell || !allowed) {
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
      {isEmulatingAdmin ? (
        <header className="topbar">
          <Link className="wordmark" to="/admin">Tablero</Link>
          <span className="tag tag--muted">{membershipForShell.teamName}</span>
          <span className="tag tag--info">
            <Icon name="eye" />
            Solo lectura
          </span>
          <div className="topbar__right">
            <UserMenu email={me.email} onLogout={() => session.logout()} />
          </div>
        </header>
      ) : (
        <TopBar
          me={me}
          membership={membershipForShell}
          sectionId={sectionId}
          onTeamChange={handleTeamChange}
          onLogout={() => session.logout()}
        />
      )}
      <main id="contenido" className="page">
        {sectionId === 'board' ? (
          <BoardPage teamId={teamId} membership={membershipForShell} />
        ) : sectionId === 'requests' ? (
          <RequestsPage teamId={teamId} membership={membershipForShell} />
        ) : sectionId === 'sprints' ? (
          <SprintsPage teamId={teamId} membership={membershipForShell} />
        ) : sectionId === 'members' ? (
          <MembersPage teamId={teamId} membership={membershipForShell} />
        ) : sectionId === 'categories' ? (
          <CategoriesPage teamId={teamId} membership={membershipForShell} />
        ) : (
          <PlaceholderPage label={`Equipo · ${membershipForShell.teamName}`} title={section.label} />
        )}
      </main>
    </div>
  );
}
