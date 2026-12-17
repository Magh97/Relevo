import { useCallback, useEffect, useState } from 'react';
import { useSession } from '../session/SessionContext.jsx';
import { describeError } from '../lib/api.js';
import { validateCategoryNameInput } from '../lib/lead.js';
import { Alert } from '../components/Alert.jsx';
import { Icon } from '../components/Icon.jsx';
import { Modal } from '../components/Modal.jsx';
import { ToastRegion } from '../components/ToastRegion.jsx';

function FieldError({ id, message }) {
  if (!message) return null;
  return (
    <p className="field__error" id={id}>
      <Icon name="alert" />
      {message}
    </p>
  );
}

function RenameGlobalDialog({ category, onClose, onDone, authedRequest }) {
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
      await authedRequest(`/admin/categories/${category.id}`, { method: 'PATCH', body: { name: value } });
      await onDone('Nombre actualizado.');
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
    <Modal open titleId="rename-global-category-title" title="Renombrar categoría global" onClose={onClose}>
      <form onSubmit={handleSubmit} noValidate>
        <div className="dialog__body">
          {error && <Alert tone="error" title={error.title} text={error.text} detail={error.detail} errors={error.errors} />}
          <div className="field">
            <label htmlFor="rename-global-category-name">Nombre de la categoría</label>
            <input
              id="rename-global-category-name"
              name="name"
              type="text"
              className="input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-invalid={fieldError ? 'true' : undefined}
              aria-describedby={fieldError ? 'rename-global-category-error' : 'rename-global-category-hint'}
              required
            />
            {fieldError ? (
              <FieldError id="rename-global-category-error" message={fieldError} />
            ) : (
              <span className="field__hint" id="rename-global-category-hint">Entre 1 y 80 caracteres.</span>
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

export default function AdminCategoriesPage() {
  const { authedRequest } = useSession();
  const [categories, setCategories] = useState([]);
  const [loadState, setLoadState] = useState('loading');
  const [loadError, setLoadError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [toast, setToast] = useState(null);
  const [busyKey, setBusyKey] = useState(null);
  const [dialog, setDialog] = useState(null);

  const [name, setName] = useState('');
  const [nameError, setNameError] = useState('');
  const [createError, setCreateError] = useState(null);
  const [createBusy, setCreateBusy] = useState(false);

  const loadCategories = useCallback(async () => {
    try {
      const list = await authedRequest('/admin/categories');
      setCategories(Array.isArray(list) ? list : []);
      setLoadState('ready');
      setLoadError(null);
    } catch (err) {
      if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
      setLoadError(describeError(err));
      setLoadState((current) => (current === 'ready' ? 'ready' : 'error'));
    }
  }, [authedRequest]);

  useEffect(() => {
    setLoadState('loading');
    setLoadError(null);
    setDialog(null);
    setToast(null);
    setActionError(null);
    loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    if (!toast) return undefined;
    const id = window.setTimeout(() => setToast(null), 7000);
    return () => window.clearTimeout(id);
  }, [toast]);

  const handleCreate = async (event) => {
    event.preventDefault();
    const { value, error: validationError } = validateCategoryNameInput(name);
    if (validationError) {
      setNameError(validationError);
      setCreateError(null);
      return;
    }
    setNameError('');
    setCreateError(null);
    setActionError(null);
    setCreateBusy(true);
    try {
      await authedRequest('/admin/categories', { method: 'POST', body: { name: value } });
      setName('');
      setToast(`Categoría global «${value}» creada.`);
      await loadCategories();
    } catch (err) {
      if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
      if (err?.code === 'VALIDATION_ERROR' && err.errors?.length) {
        const item = err.errors.find((entry) => entry.field === 'name');
        if (item) setNameError(item.message);
      }
      setCreateError(describeError(err));
    } finally {
      setCreateBusy(false);
    }
  };

  const handleToggle = async (category) => {
    setActionError(null);
    setBusyKey(category.id);
    try {
      await authedRequest(`/admin/categories/${category.id}`, {
        method: 'PATCH',
        body: { isActive: !category.isActive },
      });
      setToast(category.isActive ? 'Categoría global desactivada. Las tarjetas existentes la conservan.' : 'Categoría global reactivada.');
      await loadCategories();
    } catch (err) {
      if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
      setActionError(describeError(err));
      await loadCategories();
    } finally {
      setBusyKey(null);
    }
  };

  const handleDone = useCallback(async (message) => {
    setDialog(null);
    setToast(message);
    await loadCategories();
  }, [loadCategories]);

  const handleRetry = () => {
    setLoadState('loading');
    setLoadError(null);
    loadCategories();
  };

  return (
    <div className="admin-page">
      <div className="page-head">
        <div>
          <p className="label">Consola de administración</p>
          <h1>Categorías globales</h1>
          <p>Catálogo global de categorías. Se pueden crear, renombrar y activar o desactivar; nunca se borran. Cada equipo decide después qué globales activa.</p>
        </div>
      </div>

      <ToastRegion message={toast} />

      {actionError && (
        <div className="lead-notice">
          <Alert tone="error" title={actionError.title} text={actionError.text} detail={actionError.detail} errors={actionError.errors} />
          <button type="button" className="btn btn--sm" onClick={() => setActionError(null)}>Cerrar aviso</button>
        </div>
      )}

      {loadState === 'loading' && <p role="status" aria-live="polite" className="placeholder-note">Cargando categorías globales…</p>}
      {loadState === 'error' && loadError && (
        <div className="lead-notice">
          <Alert tone="error" title={loadError.title} text={loadError.text} detail={loadError.detail} errors={loadError.errors} />
          <button type="button" className="btn" onClick={handleRetry}>Reintentar</button>
        </div>
      )}

      {loadState === 'ready' && (
        <div className="grid-12">
          <section className="panel panel--primary span-8" aria-labelledby="h-catalogo-global">
            <div className="panel__head">
              <div className="panel__titles">
                <p className="panel__label">01 / Catálogo</p>
                <h2 className="panel__title" id="h-catalogo-global">Catálogo global</h2>
              </div>
              <span className="tag tag--muted">{categories.length} categorías</span>
            </div>
            <div className="panel__body panel__body--flush">
              {categories.length === 0 ? (
                <div className="empty">
                  <p className="empty__title">No hay categorías globales.</p>
                  <p className="empty__text">Cree una categoría global para que los equipos puedan activarla.</p>
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <caption className="sr-only">Categorías globales del catálogo y su estado</caption>
                    <thead>
                      <tr>
                        <th scope="col">Categoría</th>
                        <th scope="col">Estado</th>
                        <th scope="col">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {categories.map((category) => {
                        const busy = busyKey === category.id;
                        return (
                          <tr key={category.id}>
                            <td className="strong">{category.name}</td>
                            <td>
                              <span className={`tag ${category.isActive ? 'tag--ok' : 'tag--muted'}`}>
                                {category.isActive ? 'Activa' : 'Inactiva'}
                              </span>
                            </td>
                            <td className="cell-actions">
                              <div className="row">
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
                                  onClick={() => handleToggle(category)}
                                  disabled={busy}
                                  aria-busy={busy || undefined}
                                >
                                  {busy ? 'Procesando…' : category.isActive ? 'Desactivar' : 'Reactivar'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div className="panel__foot">
              Las categorías no se borran. Desactivar una categoría global no elimina las tarjetas que la usan; los equipos que ya la tenían activa conservan la categoría en sus tarjetas existentes.
            </div>
          </section>

          <section className="panel panel--primary span-4" aria-labelledby="h-nueva-global">
            <div className="panel__head">
              <div className="panel__titles">
                <p className="panel__label">02 / Alta</p>
                <h2 className="panel__title" id="h-nueva-global">Nueva categoría global</h2>
              </div>
            </div>
            <form className="panel__body" onSubmit={handleCreate} noValidate>
              {createError && (
                <Alert tone="error" title={createError.title} text={createError.text} detail={createError.detail} errors={createError.errors} />
              )}
              <div className="field">
                <label htmlFor="new-global-category-name">Nombre</label>
                <input
                  id="new-global-category-name"
                  name="name"
                  type="text"
                  className="input"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  aria-invalid={nameError ? 'true' : undefined}
                  aria-describedby={nameError ? 'new-global-category-error' : 'new-global-category-hint'}
                  required
                />
                {nameError ? (
                  <FieldError id="new-global-category-error" message={nameError} />
                ) : (
                  <span className="field__hint" id="new-global-category-hint">Entre 1 y 80 caracteres. Si el nombre ya existe, la API responde 409.</span>
                )}
              </div>
              <div className="form-actions">
                <button type="submit" className="btn btn--primary" disabled={createBusy} aria-busy={createBusy || undefined}>
                  {createBusy ? 'Creando…' : 'Crear categoría global'}
                </button>
              </div>
            </form>
            <div className="panel__foot">
              Queda disponible para que cada lead la active en su equipo. No aparece en un equipo hasta que su lead la activa.
            </div>
          </section>
        </div>
      )}

      {dialog?.type === 'rename' && dialog.category && (
        <RenameGlobalDialog
          key={dialog.category.id}
          category={dialog.category}
          onClose={() => setDialog(null)}
          onDone={handleDone}
          authedRequest={authedRequest}
        />
      )}
    </div>
  );
}
