export function applyNumericKeypadKey(
  value: string,
  key: string,
  options?: { integerOnly?: boolean; maxLength?: number }
): string;


export function sanitizeNumericInput(
  value: string,
  options?: { integerOnly?: boolean; maxLength?: number; previousValue?: string }
): string;
