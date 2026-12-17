import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { filterOptions, moveActiveIndex } from '../lib/text.js';
import { Icon } from './Icon.jsx';

/**
 * Combobox accesible (ARIA 1.2) según design-system §9.10:
 * filtrado contains insensible a mayúsculas/acentos, teclado ↓ ↑ Home End Enter Escape Tab,
 * opción activa con aria-activedescendant y "Sin resultados".
 */
export function Combobox({
  id,
  options = [],
  value,
  onChange,
  label,
  ariaLabel,
  placeholder = 'Seleccione una opción',
  disabled = false,
  required = false,
  className = '',
  inputClassName = '',
  allowCustomValue = false,
}) {
  const generatedId = useId();
  const baseId = id || `combo-${generatedId}`;
  const listId = `${baseId}-list`;
  const rootRef = useRef(null);
  const inputRef = useRef(null);

  const selected = options.find((option) => option.value === value) ?? null;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);

  const filtered = useMemo(() => filterOptions(options, query), [options, query]);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointer = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
        setQuery('');
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handlePointer);
    return () => document.removeEventListener('mousedown', handlePointer);
  }, [open]);

  const openList = () => {
    if (disabled) return;
    const initialQuery = allowCustomValue ? (value ?? '') : '';
    const all = filterOptions(options, initialQuery);
    const selectedIndex = all.findIndex((option) => option.value === value);
    setQuery(initialQuery);
    setOpen(true);
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : allowCustomValue ? -1 : all.length ? 0 : -1);
  };

  const closeList = () => {
    setOpen(false);
    setQuery('');
    setActiveIndex(-1);
  };

  const selectOption = (option) => {
    if (!option || option.disabled) return;
    onChange?.(option.value, option);
    closeList();
    inputRef.current?.focus();
  };

  const handleInputChange = (event) => {
    const nextQuery = event.target.value;
    setQuery(nextQuery);
    if (!open) setOpen(true);
    if (allowCustomValue) onChange?.(nextQuery, null);
    const nextFiltered = filterOptions(options, nextQuery);
    setActiveIndex(nextFiltered.length ? 0 : -1);
  };

  const handleKeyDown = (event) => {
    if (disabled) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        openList();
        return;
      }
      setActiveIndex(moveActiveIndex(activeIndex, event.key, filtered.length));
      return;
    }
    if ((event.key === 'Home' || event.key === 'End') && open) {
      event.preventDefault();
      setActiveIndex(moveActiveIndex(activeIndex, event.key, filtered.length));
      return;
    }
    if (event.key === 'Enter') {
      if (open && activeIndex >= 0 && filtered[activeIndex]) {
        event.preventDefault();
        selectOption(filtered[activeIndex]);
      }
      return;
    }
    if (event.key === 'Escape') {
      if (open) {
        event.preventDefault();
        closeList();
      }
      return;
    }
    if (event.key === 'Tab' && open) {
      closeList();
    }
  };

  const handleBlur = (event) => {
    if (open && !rootRef.current?.contains(event.relatedTarget)) {
      closeList();
    }
  };

  const activeOption = open && activeIndex >= 0 ? filtered[activeIndex] : null;
  const displayValue = open ? query : (selected?.label ?? (allowCustomValue ? (value ?? '') : ''));
  const activeDescendant = activeOption ? `${baseId}-opt-${activeIndex}` : undefined;

  return (
    <div className={`combo${disabled ? ' is-disabled' : ''}${className ? ` ${className}` : ''}`} ref={rootRef}>
      {label && (
        <label className="field__label" htmlFor={baseId}>
          {label}
        </label>
      )}
      <input
        ref={inputRef}
        id={baseId}
        type="text"
        className={`input combo__input${inputClassName ? ` ${inputClassName}` : ''}`}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeDescendant}
        aria-label={ariaLabel}
        aria-required={required || undefined}
        autoComplete="off"
        spellCheck="false"
        disabled={disabled}
        required={required}
        placeholder={open && selected ? selected.label : placeholder}
        value={displayValue}
        onChange={handleInputChange}
        onFocus={openList}
        onClick={() => {
          if (!open) openList();
        }}
        onKeyDown={handleKeyDown}
        onBlur={handleBlur}
      />
      <button
        type="button"
        className="combo__toggle"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          if (open) {
            closeList();
          } else {
            inputRef.current?.focus();
            openList();
          }
        }}
      >
        <Icon name="chevron" />
      </button>
      {open && (
        <div className="combo__list" id={listId} role="listbox" aria-label={ariaLabel || label || 'Opciones'}>
          {filtered.length === 0 ? (
            <div className="combo__empty" role="status">
              Sin resultados
            </div>
          ) : (
            filtered.map((option, index) => (
              <div
                key={option.value}
                id={`${baseId}-opt-${index}`}
                role="option"
                aria-selected={option.value === value}
                aria-disabled={option.disabled ? 'true' : undefined}
                className={`combo__option${index === activeIndex ? ' is-active' : ''}${option.disabled ? ' is-disabled' : ''}`}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => {
                  if (!option.disabled) setActiveIndex(index);
                }}
                onClick={() => selectOption(option)}
              >
                <span>{option.label}</span>
                {option.subtitle && <small className="mono">{option.subtitle}</small>}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
