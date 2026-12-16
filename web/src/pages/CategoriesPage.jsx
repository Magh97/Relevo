import { useCallback, useEffect, useState } from 'react';
import { useSession } from '../session/SessionContext.jsx';
import { describeError } from '../lib/api.js';
import { groupCategories, validateCategoryNameInput } from '../lib/lead.js';
import { Alert } from '../components/Alert.jsx';
import { Icon } from '../components/Icon.jsx';
import { Modal } from '../components/Modal.jsx';

function RenameCategoryDialog({ category, teamId, onClose, onSaved, authedRequest }) {
  const [name, setName] = useState(category.name);
  const [fieldError, setFieldError] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const { value, error: validationError } = validateCategoryNameInput(name);
    if (validationError) {
      setFieldError(validationError);
      return;
    }
    setFieldError('');
    setError(null);
    setBusy(true);
    try {
      await authedRequest(`/teams/${teamId}/categories/${category.id}`, { method: 'PATCH', body: { name: value } });
      await onSaved({ title: 'Categoría renombrada.', text: 'El nuevo nombre ya está disponible en el equipo.' });
    } catch (err) {
      if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
      if (err?.code === 'VALIDATION_ERROR' && err.errors?.length) {
        const item = err.errors.find((entry) => entry.field === 'name');
        if (item) setFieldError(item.message);
      }
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open titleId="rename-category-title" title="Renombrar categoría" onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate>
        <div className="dialog__body">
          {error && <Alert tone="error" title={error.title} text={error.text} detail={error.detail} errors={error.errors} />}
          <div className="field">
            <label htmlFor="rename-category-name">Nombre de la categoría</label>
            <input
              id="rename-category-name"
              name="name"
              type="text"
              className="input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-invalid={fieldError ? 'true' : undefined}
              aria-describedby={fieldError ? 'rename-category-name-error' : 'rename-category-name-hint'}
              required
            />
            {fieldError ? (
              <p className="field__error" id="rename-category-name-error">
                <Icon name="alert" />
                {fieldError}
              </p>
            ) : (
              <span className="field__hint" id="rename-category-name-hint">Entre 1 y 80 caracteres.</span>
            )}
          </div>
        </div>
        <div className="dialog__foot">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="submit" className="btn btn--primary" disabled={busy} aria-busy={busy || undefined}>
            {busy ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function CategoriesPage({ teamId, membership }) {
  const { authedRequest } = useSession();
  const [categories, setCategories] = useState([]);
  const [loadState, setLoadState] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [busyKey, setBusyKey] = useState(null);
  const [dialog, setDialog] = useState(null);

  const [newName, setNewName] = useState('');
  const [newNameError, setNewNameError] = useState('');
  const [createError, setCreateError] = useState(null);
  const [createBusy, setCreateBusy] = useState(false);

  const loadCategories = useCallback(async () => {
    try {
      const list = await authedRequest(`/teams/${teamId}/categories`);
      setCategories(Array.isArray(list) ? list : []);
      setLoadState('ready');
      setLoadError(null);
    } catch (err) {
      if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
      setLoadError(describeError(err));
      setLoadState((current) => (current === 'ready' ? 'ready' : 'error'));
    }
  }, [teamId, authedRequest]);

  useEffect(() => {
    setLoadState('loading');
    setLoadError(null);
    setCategories([]);
    setDialog(null);
    setNotice(null);
    setActionError(null);
    setNewName('');
    setNewNameError('');
    setCreateError(null);
    loadCategories();
  }, [loadCategories]);

  const handleCreate = async (event) => {
    event.preventDefault();
    const { value, error: validationError } = validateCategoryNameInput(newName);
    if (validationError) {
      setNewNameError(validationError);
      setCreateError(null);
      return;
    }
    setNewNameError('');
    setCreateError(null);
    setNotice(null);
    setActionError(null);
    setCreateBusy(true);
    try {
      await authedRequest(`/teams/${teamId}/categories`, { method: 'POST', body: { name: value } });
      setNewName('');
      setNotice({ title: 'Categoría creada.', text: `La categoría «${value}» ya está disponible en el equipo.` });
      await loadCategories();
    } catch (err) {
      if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
      if (err?.code === 'VALIDATION_ERROR' && err.errors?.length) {
        const item = err.errors.find((entry) => entry.field === 'name');
        if (item) setNewNameError(item.message);
      }
      setCreateError(describeError(err));
    } finally {
      setCreateBusy(false);
    }
  };

  const handleToggleOwn = async (category) => {
    setActionError(null);
    setNotice(null);
    setBusyKey(`own:${category.id}`);
    try {
      await authedRequest(`/teams/${teamId}/categories/${category.id}`, {
        method: 'PATCH',
        body: { isActive: !category.isActive },
      });
      setNotice({
        title: category.isActive ? 'Categoría desactivada.' : 'Categoría activada.',
        text: `La categoría «${category.name}» ahora está ${category.isActive ? 'inactiva' : 'activa'}.`,
      });
      await loadCategories();
    } catch (err) {
      if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
      setActionError(describeError(err));
      await loadCategories();
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleGlobal = async (category) => {
    setActionError(null);
    setNotice(null);
    setBusyKey(`global:${category.id}`);
    try {
      if (category.activated) {
        await authedRequest(`/teams/${teamId}/global-categories/${category.id}`, { method: 'DELETE' });
        setNotice({ title: 'Categoría global desactivada.', text: `«${category.name}» ya no está activada para el equipo.` });
      } else {
        await authedRequest(`/teams/${teamId}/global-categories/${category.id}`, { method: 'PUT' });
        setNotice({ title: 'Categoría global activada.', text: `«${category.name}» quedó activada para el equipo.` });
      }
      await loadCategories();
    } catch (err) {
      if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
      setActionError(describeError(err));
      await loadCategories();
    } finally {
      setBusyKey(null);
    }
  };

  const handleRenamed = async (noticeData) => {
    setDialog(null);
    setActionError(null);
    setNotice(noticeData);
    await loadCategories();
  };

  const { own, globals } = groupCategories(categories);

  return (
    <>
      <div className="page-head">
        <div>
          <p className="label">Equipo · {membership.teamName}</p>
          <h1>Categorías</h1>
          <p>Gestione las categorías propias del equipo y active las categorías globales disponibles.</p>
        </div>
      </div>

      {actionError && (
        <div className="lead-notice">
          <Alert tone="error" title={actionError.title} text={actionError.text} detail={actionError.detail} errors={actionError.errors} />
          <button type="button" className="btn btn--sm" onClick={() => setActionError(null)}>Cerrar aviso</button>
        </div>
      )}
      {notice && (
        <div className="lead-notice">
          <Alert tone="ok" title={notice.title} text={notice.text} />
          <button type="button" className="btn btn--sm" onClick={() => setNotice(null)}>Cerrar aviso</button>
        </div>
      )}

      {loadState === 'loading' && <p role="status" aria-live="polite" className="placeholder-note">Cargando categorías…</p>}
      {loadState === 'error' && loadError && (
        <div className="lead-notice">
          <Alert tone="error" title={loadError.title} text={loadError.text} detail={loadError.detail} errors={loadError.errors} />
          <button type="button" className="btn" onClick={() => { setLoadState('loading'); setLoadError(null); loadCategories(); }}>Reintentar</button>
        </div>
      )}

      {loadState === 'ready' && (
        <div className="grid-12">
          <section className="panel panel--primary span-6" aria-labelledby="h-own-categories">
            <div className="panel__head">
              <div className="panel__titles">
                <p className="panel__label">01 / Equipo</p>
                <h2 className="panel__title" id="h-own-categories">Propias del equipo</h2>
              </div>
              <span className="tag tag--muted">{own.length} categorías</span>
            </div>
            <div className="panel__body">
              {createError && (
                <Alert tone="error" title={createError.title} text={createError.text} detail={createError.detail} errors={createError.errors} />
              )}
              <form onSubmit={handleCreate} noValidate>
                <div className="field">
                  <label htmlFor="new-category-name">Nombre de la nueva categoría</label>
                  <input
                    id="new-category-name"
                    name="name"
                    type="text"
                    className="input"
                    value={newName}
                    onChange={(event) => setNewName(event.target.value)}
                    aria-invalid={newNameError ? 'true' : undefined}
                    aria-describedby={newNameError ? 'new-category-name-error' : 'new-category-name-hint'}
                    required
                  />
                  {newNameError ? (
                    <p className="field__error" id="new-category-name-error">
                      <Icon name="alert" />
                      {newNameError}
                    </p>
                  ) : (
                    <span className="field__hint" id="new-category-name-hint">Entre 1 y 80 caracteres.</span>
                  )}
                </div>
                <div className="form-actions">
                  <button type="submit" className="btn btn--primary" disabled={createBusy} aria-busy={createBusy || undefined}>
                    {createBusy ? 'Creando…' : 'Crear categoría'}
                  </button>
                </div>
              </form>
            </div>
            <div className="panel__body panel__body--flush">
              {own.length === 0 ? (
                <div className="empty">
                  <p className="empty__title">No hay categorías propias del equipo.</p>
                  <p className="empty__text">Cree una categoría para clasificar las tarjetas del equipo.</p>
                </div>
              ) : (
                <div className="category-list">
                  {own.map((category) => {
                    const busy = busyKey === `own:${category.id}`;
                    return (
                      <div className="category-row" key={category.id}>
                        <div className="category-row__main">
                          <span className="category-row__name">{category.name}</span>
                          <div className="category-row__tags">
                            <span className={`tag ${category.isActive ? 'tag--ok' : 'tag--muted'}`}>
                              {category.isActive ? 'Activa' : 'Inactiva'}
                            </span>
                          </div>
                        </div>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn--sm"
                            onClick={() => setDialog({ type: 'rename', category })}
                            disabled={busy}
                          >
                            Renombrar
                          </button>
                          <button
                            type="button"
                            className="btn btn--sm"
                            onClick={() => handleToggleOwn(category)}
                            disabled={busy}
                            aria-busy={busy || undefined}
                          >
                            {busy ? 'Guardando…' : category.isActive ? 'Desactivar' : 'Activar'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="panel__foot">
              Las categorías del equipo nunca se borran; solo se renombran o se activan y desactivan.
            </div>
          </section>

          <section className="panel panel--primary span-6" aria-labelledby="h-global-categories">
            <div className="panel__head">
              <div className="panel__titles">
                <p className="panel__label">02 / Catálogo global</p>
                <h2 className="panel__title" id="h-global-categories">Categorías globales</h2>
              </div>
              <span className="tag tag--muted">{globals.length} categorías</span>
            </div>
            <div className="panel__body panel__body--flush">
              {globals.length === 0 ? (
                <div className="empty">
                  <p className="empty__title">No hay categorías globales registradas.</p>
                  <p className="empty__text">Un administrador puede crear categorías globales en la consola de administración.</p>
                </div>
              ) : (
                <div className="category-list">
                  {globals.map((category) => {
                    const busy = busyKey === `global:${category.id}`;
                    const inactiveActivated = !category.isActive && category.activated;
                    return (
                      <div className="category-row" key={category.id}>
                        <div className="category-row__main">
                          <span className="category-row__name">{category.name}</span>
                          <div className="category-row__tags">
                            <span className={`tag ${category.isActive ? 'tag--ok' : 'tag--muted'}`}>
                              {category.isActive ? 'Activa' : 'Inactiva'}
                            </span>
                            <span className={`tag ${category.activated ? 'tag--info' : 'tag--muted'}`}>
                              {category.activated ? 'Activada en el equipo' : 'No activada'}
                            </span>
                            <span className={`tag ${category.available ? 'tag--ok' : 'tag--warn'}`}>
                              {category.available ? 'Disponible' : 'No disponible'}
                            </span>
                          </div>
                          {inactiveActivated && (
                            <span className="field__hint">
                              La categoría global está inactiva; no se ofrece al equipo aunque esté activada.
                            </span>
                          )}
                        </div>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn--sm"
                            onClick={() => handleToggleGlobal(category)}
                            disabled={busy}
                            aria-busy={busy || undefined}
                          >
                            {busy ? 'Procesando…' : category.activated ? 'Desactivar para el equipo' : 'Activar para el equipo'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="panel__foot">
              Una categoría global inactiva no está disponible para el equipo aunque esté activada.
            </div>
          </section>
        </div>
      )}

      {dialog?.type === 'rename' && dialog.category && (
        <RenameCategoryDialog
          key={dialog.category.id}
          category={dialog.category}
          teamId={teamId}
          onClose={() => setDialog(null)}
          onSaved={handleRenamed}
          authedRequest={authedRequest}
        />
      )}
    </>
  );
}
