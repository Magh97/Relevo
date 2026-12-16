import { useState } from 'react';
import { Icon } from './Icon.jsx';

export function EmulationBand({ emulation, onExit }) {
  const [busy, setBusy] = useState(false);
  if (!emulation) return null;

  const handleExit = async () => {
    setBusy(true);
    try {
      await onExit();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="emulation-band" role="status">
      <Icon name="eye" />
      <span className="emulation-band__text">Emulando a {emulation.targetEmail} — solo lectura</span>
      <span className="emulation-band__note">La emulación es de solo lectura.</span>
      <div className="emulation-band__actions">
        <button type="button" className="btn btn--sm btn--on-dark" onClick={handleExit} disabled={busy} aria-busy={busy || undefined}>
          {busy ? 'Saliendo…' : 'Salir de emulación'}
        </button>
      </div>
    </div>
  );
}
