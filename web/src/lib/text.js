export function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function filterOptions(options, query) {
  const q = normalizeText(query);
  if (!q) return options;
  return options.filter((option) => {
    const haystack = normalizeText(`${option.label ?? ''} ${option.subtitle ?? ''} ${option.searchText ?? ''}`);
    return haystack.includes(q);
  });
}

export function moveActiveIndex(currentIndex, key, length) {
  if (length <= 0) return -1;
  if (key === 'Home') return 0;
  if (key === 'End') return length - 1;
  if (key === 'ArrowDown') {
    if (currentIndex < 0) return 0;
    return (currentIndex + 1) % length;
  }
  if (key === 'ArrowUp') {
    if (currentIndex < 0) return length - 1;
    return (currentIndex - 1 + length) % length;
  }
  return currentIndex;
}
