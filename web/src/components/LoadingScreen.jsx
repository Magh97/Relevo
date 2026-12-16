export function LoadingScreen({ text = 'Cargando…' }) {
  return (
    <main id="contenido" className="loading-screen" role="status" aria-live="polite">
      <span>{text}</span>
    </main>
  );
}
