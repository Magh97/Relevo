export function matchRoute(pathname) {
  let path = pathname || '/';
  if (path.length > 1 && path.endsWith('/')) path = path.replace(/\/+$/, '');

  if (path === '/') return { name: 'root' };
  if (path === '/login') return { name: 'login' };
  if (path === '/setup') return { name: 'setup' };
  if (path === '/sin-equipos') return { name: 'no-teams' };

  const inviteMatch = /^\/invite\/([^/]+)$/.exec(path);
  if (inviteMatch) {
    return { name: 'invite', token: decodeURIComponent(inviteMatch[1]) };
  }

  if (path === '/admin') return { name: 'admin', section: 'equipos' };
  const adminMatch = /^\/admin\/([^/]+)$/.exec(path);
  if (adminMatch) {
    return { name: 'admin', section: decodeURIComponent(adminMatch[1]) };
  }

  const teamMatch = /^\/t\/([^/]+)(?:\/([^/]+))?$/.exec(path);
  if (teamMatch) {
    return {
      name: 'team',
      teamId: decodeURIComponent(teamMatch[1]),
      segment: teamMatch[2] ? decodeURIComponent(teamMatch[2]) : '',
    };
  }

  return { name: 'unknown', path };
}
