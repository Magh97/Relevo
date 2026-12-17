import { useEffect, useMemo, useState } from 'react';
import { useSession } from '../session/SessionContext.jsx';
import { describeError } from '../lib/api.js';
import { formatDateTime } from '../lib/board.js';
import {
  AUDIT_ENTITY_OPTIONS,
  auditActionLabel,
  auditEntityLabel,
  auditRange,
  buildAuditQuery,
  prettyJson,
} from '../lib/admin.js';
import { Alert } from '../components/Alert.jsx';
import { Combobox } from '../components/Combobox.jsx';
import { Icon } from '../components/Icon.jsx';

const EMPTY_FILTERS = { entity: '', entityId: '', teamId: '', actorId: '', from: '', to: '' };
const PAGE_SIZES = [25, 50, 100, 200];

export default function AdminAuditPage() {
  const { authedRequest } = useSession();
  const [teams, setTeams] = useState([]);
  const [users, setUsers] = useState([]);
  const [draft, setDraft] = useState(EMPTY_FILTERS);
  const [applied, setApplied] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [reloadKey, setReloadKey] = useState(0);
  const [auditState, setAuditState] = useState('loading');
  const [auditError, setAuditError] = useState(null);
  const [data, setData] = useState({ items: [], page: 1, pageSize: 50, total: 0 });
  const [expandedId, setExpandedId] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [teamList, userList] = await Promise.all([
          authedRequest('/admin/teams').catch(() => []),
          authedRequest('/admin/users').catch(() => []),
        ]);
        if (!active) return;
        setTeams(Array.isArray(teamList) ? teamList : []);
        setUsers(Array.isArray(userList) ? userList : []);
      } catch {
        // Los combobox quedan sólo con la opción «Todos».
      }
    })();
    return () => {
      active = false;
    };
  }, [authedRequest]);

  useEffect(() => {
    let active = true;
    setAuditState('loading');
    setAuditError(null);
    (async () => {
      try {
        const query = buildAuditQuery({ ...applied, page, pageSize });
        const result = await authedRequest(`/audit${query}`);
        if (!active) return;
        setData({
          items: Array.isArray(result?.items) ? result.items : [],
          page: result?.page ?? page,
          pageSize: result?.pageSize ?? pageSize,
          total: result?.total ?? 0,
        });
        setAuditState('ready');
      } catch (err) {
        if (!active) return;
        if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
        setAuditError(describeError(err));
        setAuditState('error');
      }
    })();
    return () => {
      active = false;
    };
  }, [applied, page, pageSize, reloadKey, authedRequest]);

  const teamOptions = useMemo(() => [
    { value: '', label: 'Todos los equipos' },
    ...teams.map((team) => ({ value: team.id, label: team.name, searchText: `${team.name} ${team.timezone}` })),
  ], [teams]);

  const actorOptions = useMemo(() => [
    { value: '', label: 'Todos los actores' },
    ...users.map((user) => ({ value: user.id, label: user.email, searchText: user.email })),
  ], [users]);

  const teamNames = useMemo(() => Object.fromEntries(teams.map((team) => [team.id, team.name])), [teams]);
  const pageSizeOptions = useMemo(
    () => PAGE_SIZES.map((size) => ({ value: String(size), label: `${size} por página` })),
    [],
  );

  const handleSubmit = (event) => {
    event.preventDefault();
    setPage(1);
    setExpandedId(null);
    setApplied({ ...draft });
  };

  const handleClear = () => {
    setDraft(EMPTY_FILTERS);
    setApplied({ ...EMPTY_FILTERS });
    setPage(1);
    setExpandedId(null);
  };

  const handlePageSize = (value) => {
    setPageSize(Number(value));
    setPage(1);
    setExpandedId(null);
  };

  const items = data.items;
  const range = auditRange(page, pageSize, data.total, items.length);

  return (
    <div className="admin-page">
      <div className="page-head">
        <div>
          <p className="label">Consola de administración</p>
          <h1>Log de auditoría</h1>
          <p>Registro de todas las mutaciones de datos: actor, equipo, entidad, acción y fecha, con el antes y el después. Sólo lo lee el administrador; nunca incluye contraseñas, hashes, tokens ni identificadores de sesión.</p>
        </div>
      </div>

      <div className="admin-stack">
        <section className="panel" aria-labelledby="h-filtros-auditoria">
          <div className="panel__head">
            <div className="panel__titles">
              <p className="panel__label">01 / Filtros</p>
              <h2 className="panel__title" id="h-filtros-auditoria">Filtrar registros</h2>
            </div>
          </div>
          <form className="panel__body" onSubmit={handleSubmit} noValidate>
            <div className="audit-filters">
              <div className="field">
                <label htmlFor="audit-from">Desde</label>
                <input
                  id="audit-from"
                  name="from"
                  type="date"
                  className="input"
                  value={draft.from}
                  onChange={(event) => setDraft((current) => ({ ...current, from: event.target.value }))}
                />
              </div>
              <div className="field">
                <label htmlFor="audit-to">Hasta</label>
                <input
                  id="audit-to"
                  name="to"
                  type="date"
                  className="input"
                  value={draft.to}
                  onChange={(event) => setDraft((current) => ({ ...current, to: event.target.value }))}
                />
              </div>
              <div className="field">
                <Combobox
                  id="audit-team"
                  label="Equipo"
                  options={teamOptions}
                  value={draft.teamId}
                  onChange={(value) => setDraft((current) => ({ ...current, teamId: value }))}
                  placeholder="Todos los equipos"
                />
              </div>
              <div className="field">
                <Combobox
                  id="audit-entity"
                  label="Entidad"
                  options={AUDIT_ENTITY_OPTIONS}
                  value={draft.entity}
                  onChange={(value) => setDraft((current) => ({ ...current, entity: value }))}
                  placeholder="Todas las entidades"
                />
              </div>
              <div className="field">
                <Combobox
                  id="audit-actor"
                  label="Actor"
                  options={actorOptions}
                  value={draft.actorId}
                  onChange={(value) => setDraft((current) => ({ ...current, actorId: value }))}
                  placeholder="Todos los actores"
                />
              </div>
              <div className="field">
                <label htmlFor="audit-entity-id">ID de entidad</label>
                <input
                  id="audit-entity-id"
                  name="entityId"
                  type="text"
                  className="input"
                  value={draft.entityId}
                  onChange={(event) => setDraft((current) => ({ ...current, entityId: event.target.value }))}
                />
              </div>
              <div className="field">
                <Combobox
                  id="audit-page-size"
                  label="Tamaño de página"
                  options={pageSizeOptions}
                  value={String(pageSize)}
                  onChange={handlePageSize}
                  placeholder="50 por página"
                />
              </div>
              <div className="audit-filters__actions">
                <button type="submit" className="btn btn--primary">Aplicar filtros</button>
                <button type="button" className="btn" onClick={handleClear}>Limpiar filtros</button>
              </div>
            </div>
          </form>
        </section>

        <section className="panel panel--primary" aria-labelledby="h-registros-auditoria">
          <div className="panel__head">
            <div className="panel__titles">
              <p className="panel__label">02 / Registros</p>
              <h2 className="panel__title" id="h-registros-auditoria">Movimientos</h2>
            </div>
            <span className="tag tag--muted">{range.pages ? `Página ${page} de ${range.pages}` : 'Sin registros'}</span>
          </div>
          <div className="panel__body panel__body--flush">
            {auditState === 'loading' && <p role="status" aria-live="polite" className="placeholder-note">Cargando registros…</p>}
            {auditState === 'error' && auditError && (
              <div className="lead-notice">
                <Alert tone="error" title={auditError.title} text={auditError.text} detail={auditError.detail} errors={auditError.errors} />
                <button type="button" className="btn" onClick={() => setReloadKey((value) => value + 1)}>Reintentar</button>
              </div>
            )}
            {auditState === 'ready' && items.length === 0 && (
              <div className="empty">
                <p className="empty__title">No hay registros de auditoría.</p>
                <p className="empty__text">No hay movimientos que coincidan con los filtros aplicados.</p>
              </div>
            )}
            {auditState === 'ready' && items.length > 0 && (
              <div className="table-wrap">
                <table className="table">
                  <caption className="sr-only">Registros del log de auditoría ordenados del más reciente al más antiguo</caption>
                  <thead>
                    <tr>
                      <th scope="col">Fecha</th>
                      <th scope="col">Actor</th>
                      <th scope="col">Equipo</th>
                      <th scope="col">Entidad</th>
                      <th scope="col">ID de entidad</th>
                      <th scope="col">Acción</th>
                      <th scope="col">Detalle</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((entry) => {
                      const expanded = expandedId === entry.id;
                      return (
                        <FragmentRow
                          key={entry.id}
                          entry={entry}
                          expanded={expanded}
                          teamNames={teamNames}
                          onToggle={() => setExpandedId(expanded ? null : entry.id)}
                        />
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div className="pager">
            <span className="pager__info">
              {data.total > 0
                ? `Mostrando ${range.start}–${range.end} de ${data.total}`
                : 'Mostrando 0 de 0'}
            </span>
            <button
              type="button"
              className="btn btn--sm"
              disabled={!range.hasPrev || auditState === 'loading'}
              onClick={() => {
                setExpandedId(null);
                setPage((current) => Math.max(1, current - 1));
              }}
            >
              Anterior
            </button>
            <button
              type="button"
              className="btn btn--sm"
              disabled={!range.hasNext || auditState === 'loading'}
              onClick={() => {
                setExpandedId(null);
                setPage((current) => current + 1);
              }}
            >
              Siguiente
            </button>
          </div>
          <div className="panel__foot">
            Toda mutación de datos queda registrada. Los valores sensibles (contraseñas, hashes, tokens, IDs de sesión) nunca entran al log.
          </div>
        </section>
      </div>
    </div>
  );
}

function FragmentRow({ entry, expanded, teamNames, onToggle }) {
  return (
    <>
      <tr>
        <td className="mono small nowrap">{formatDateTime(entry.occurredAt)}</td>
        <td className="mono small">{entry.actorEmail ?? 'Sistema'}</td>
        <td>{entry.teamId ? (teamNames[entry.teamId] ?? entry.teamId) : '—'}</td>
        <td>
          <span className="strong">{auditEntityLabel(entry.entity)}</span>
          <div className="mono small muted">{entry.entity}</div>
        </td>
        <td className="mono small">{entry.entityId}</td>
        <td>
          <span className="tag tag--muted">{auditActionLabel(entry.action)}</span>
        </td>
        <td className="cell-actions">
          <button
            type="button"
            className="btn btn--sm"
            onClick={onToggle}
            aria-expanded={expanded}
            aria-controls={`audit-detail-${entry.id}`}
          >
            <Icon name={expanded ? 'x' : 'list'} />
            {expanded ? 'Ocultar detalle' : 'Ver detalle'}
          </button>
        </td>
      </tr>
      {expanded && (
        <tr className="audit-detail" id={`audit-detail-${entry.id}`}>
          <td colSpan={7}>
            <div className="diff">
              <div className="diff__panel">
                <h4>Antes</h4>
                <pre>{prettyJson(entry.before)}</pre>
              </div>
              <div className="diff__panel">
                <h4>Después</h4>
                <pre>{prettyJson(entry.after)}</pre>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
