import { useRef, useState } from 'react';
import { describeError } from '../lib/api.js';
import { Alert } from './Alert.jsx';
import { Modal } from './Modal.jsx';

/**
 * Diálogo de confirmación: foco inicial en Cancelar, Esc cierra, devuelve foco.
 * `danger` usa btn--danger sólo para acciones destructivas (cerrar sprint, dar de baja).
 */
export function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  danger = false,
  onConfirm,
  onClose,
}) {
  const cancelRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const handleConfirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
    } catch (err) {
      if (err?.status === 401 && err?.code === 'AUTH_REQUIRED') return;
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open titleId="confirm-title" title={title} onClose={onClose} initialFocusRef={cancelRef}>
      <div className="dialog__body">
        {error && <Alert tone="error" title={error.title} text={error.text} detail={error.detail} errors={error.errors} />}
        <p className="placeholder-note">{message}</p>
      </div>
      <div className="dialog__foot">
        <button ref={cancelRef} type="button" className="btn" onClick={onClose} disabled={busy}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className={`btn ${danger ? 'btn--danger' : 'btn--primary'}`}
          onClick={handleConfirm}
          disabled={busy}
          aria-busy={busy || undefined}
        >
          {busy ? 'Procesando…' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
