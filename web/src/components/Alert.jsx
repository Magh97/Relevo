import { Icon } from './Icon.jsx';

export function Alert({ tone = 'error', title, text, detail, errors = [] }) {
  const role = tone === 'error' || tone === 'warn' ? 'alert' : 'status';
  const errorText = errors
    .map((item) => [item.field, item.message].filter(Boolean).join(': '))
    .filter(Boolean)
    .join(' · ');

  return (
    <div className={`alert alert--${tone}`} role={role} tabIndex={role === 'alert' ? -1 : undefined}>
      <span className="alert__icon" aria-hidden="true">
        <Icon name="alert" className="icon icon--lg" />
      </span>
      <div className="alert__body">
        {title && <p className="alert__title">{title}</p>}
        {text && <p className="alert__text">{text}</p>}
        {errorText && <p className="alert__detail">{errorText}</p>}
        {detail && <p className="alert__detail">Detalle: {detail}</p>}
      </div>
    </div>
  );
}
