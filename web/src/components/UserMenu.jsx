import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from './Icon.jsx';

export function UserMenu({ email, onLogout }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const rootRef = useRef(null);
  const popoverId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const handlePointer = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };
    const handleKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const handleLogout = async () => {
    setBusy(true);
    try {
      await onLogout();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="user-menu" ref={rootRef}>
      <button
        type="button"
        className="btn btn--ghost"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={popoverId}
        onClick={() => setOpen((value) => !value)}
      >
        <span>{email}</span>
        <Icon name="chevron" />
      </button>
      <div className="popover popover--right" id={popoverId} role="menu" aria-label="Cuenta" hidden={!open}>
        <p className="popover__label">Sesión iniciada</p>
        <p className="popover__meta mono small">{email}</p>
        <button
          type="button"
          className="popover__item"
          role="menuitem"
          onClick={handleLogout}
          disabled={busy}
          aria-busy={busy || undefined}
        >
          <Icon name="logout" />
          <span>{busy ? 'Cerrando sesión…' : 'Cerrar sesión'}</span>
        </button>
      </div>
    </div>
  );
}
