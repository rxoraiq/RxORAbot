/**
 * Pure numeric-entry helper for the RxORA in-app keypad.
 * It edits text only; field-specific clinical validation remains in the engine.
 */
export function applyNumericKeypadKey(value, key, options = {}) {
  const integerOnly = Boolean(options.integerOnly);
  const maxLength = Number.isInteger(options.maxLength) && options.maxLength > 0 ? options.maxLength : 14;
  const current = String(value ?? '');

  if (key === 'clear') return '';
  if (key === 'backspace') return current.slice(0, -1);
  if (typeof key !== 'string' || !/^\d$/.test(key) && key !== '.') return current;
  if (key === '.' && (integerOnly || current.includes('.'))) return current;
  if (current.length >= maxLength) return current;
  if (key === '.' && current.length === 0) return '0.';
  if (current === '0' && key !== '.') return key;
  return `${current}${key}`;
}

/** Sanitizes values entered through the optional device keyboard. Negative signs and
 * unsupported characters are rejected without changing the prior value; decimal and integer-only modes are explicit. */
export function sanitizeNumericInput(value, options = {}) {
  const integerOnly = Boolean(options.integerOnly);
  const maxLength = Number.isInteger(options.maxLength) && options.maxLength > 0 ? options.maxLength : 14;
  const previousValue = String(options.previousValue ?? '');
  const raw = String(value ?? '');

  // Reject, rather than silently converting, signed/scientific or malformed input.
  if (/[+\-eE]/.test(raw) || /[^0-9.,]/.test(raw)) return previousValue;
  const separators = raw.match(/[.,]/g) || [];
  if (separators.length > 1 || (integerOnly && separators.length > 0) || (raw.includes('.') && raw.includes(','))) return previousValue;
  if (raw.length > maxLength) return previousValue;
  if (!raw) return '';

  let normalized = raw.replace(',', '.');
  if (!integerOnly && normalized.startsWith('.')) normalized = `0${normalized}`;
  return normalized;
}
