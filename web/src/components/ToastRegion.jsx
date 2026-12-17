export function ToastRegion({ message }) {
  if (!message) return null;
  return (
    <div className="toast-region" role="status" aria-live="polite">
      <div className="toast">{message}</div>
    </div>
  );
}
