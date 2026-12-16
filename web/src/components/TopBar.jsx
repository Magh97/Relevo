import { Link } from '../router/Router.jsx';
import { ROLE_LABELS, teamPath, teamSections } from '../lib/navigation.js';
import { Combobox } from './Combobox.jsx';
import { UserMenu } from './UserMenu.jsx';

export function TopBar({ me, membership, sectionId, onTeamChange, onLogout }) {
  const options = me.memberships.map((item) => ({
    value: item.teamId,
    label: `${item.teamName} · ${ROLE_LABELS[item.role] ?? item.role}`,
    searchText: `${item.teamName} ${item.role}`,
  }));

  return (
    <header className="topbar">
      <Link className="wordmark" to="/">Tablero</Link>
      <div className="team-switch">
        <Combobox
          id="team-switch"
          ariaLabel="Equipo"
          options={options}
          value={membership.teamId}
          onChange={onTeamChange}
          className="combo--header"
          inputClassName="combo__input--header"
          placeholder="Seleccione un equipo"
        />
      </div>
      <nav className="mainnav" aria-label="Navegación principal">
        {teamSections(membership.role).map((item) => (
          <Link
            key={item.id}
            to={teamPath(membership.teamId, item.id)}
            aria-current={item.id === sectionId ? 'page' : undefined}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="topbar__right">
        <UserMenu email={me.email} onLogout={onLogout} />
      </div>
    </header>
  );
}
