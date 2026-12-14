const MAX_REMINDER_DAYS = 90;
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/;

export function validateReminderInput(input, now = Math.floor(Date.now() / 1000)) {
  const label = String(input?.label ?? '').trim();
  const dueAt = Number(input?.dueAt);
  const timezone = String(input?.timezone ?? 'UTC').trim();

  if (!label || label.length > 120 || CONTROL_CHARS.test(label)) {
    return { ok: false, code: 'INVALID_LABEL' };
  }
  if (!Number.isSafeInteger(now) || now < 0 || !Number.isSafeInteger(dueAt) || dueAt <= now) {
    return { ok: false, code: 'INVALID_TIME' };
  }
  if (dueAt > now + MAX_REMINDER_DAYS * 86400) {
    return { ok: false, code: 'TIME_TOO_FAR' };
  }
  if (!timezone || timezone.length > 100) {
    return { ok: false, code: 'INVALID_TIMEZONE' };
  }
  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone }).format(new Date(now * 1000));
  } catch {
    return { ok: false, code: 'INVALID_TIMEZONE' };
  }

  return { ok: true, value: { label, dueAt, timezone } };
}
