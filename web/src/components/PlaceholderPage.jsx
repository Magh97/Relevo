export function PlaceholderPage({ label, title, note }) {
  return (
    <>
      <div className="page-head">
        <div>
          {label && <p className="label">{label}</p>}
          <h1>{title}</h1>
          <p className="placeholder-note">{note || 'Esta sección se implementará en una próxima iteración.'}</p>
        </div>
      </div>
      <section className="panel panel--primary" aria-labelledby="placeholder-title">
        <div className="panel__head">
          <div className="panel__titles">
            <p className="panel__label">Próxima iteración</p>
            <h2 className="panel__title" id="placeholder-title">{title}</h2>
          </div>
          <span className="tag tag--muted">Pendiente</span>
        </div>
        <div className="panel__body">
          <p className="placeholder-note">
            El contenido de esta sección estará disponible en una próxima iteración.
          </p>
        </div>
      </section>
    </>
  );
}
