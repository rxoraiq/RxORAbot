import test from 'node:test';
import assert from 'node:assert/strict';
import { validateReminderInput } from '../tgcloud/lib/reminder-validation.js';

const now = 1_800_000_000;

test('accepts a valid future reminder with an IANA time zone', () => {
  const result = validateReminderInput({ label: 'Morning check', dueAt: now + 3600, timezone: 'Asia/Baghdad' }, now);
  assert.equal(result.ok, true);
  assert.deepEqual(result.value, { label: 'Morning check', dueAt: now + 3600, timezone: 'Asia/Baghdad' });
});

test('rejects empty, overlong and control-character labels', () => {
  assert.equal(validateReminderInput({ label: '  ', dueAt: now + 60 }, now).code, 'INVALID_LABEL');
  assert.equal(validateReminderInput({ label: 'x'.repeat(121), dueAt: now + 60 }, now).code, 'INVALID_LABEL');
  assert.equal(validateReminderInput({ label: 'safe\nunsafe', dueAt: now + 60 }, now).code, 'INVALID_LABEL');
});

test('rejects invalid and non-future timestamps', () => {
  assert.equal(validateReminderInput({ label: 'Check', dueAt: now }, now).code, 'INVALID_TIME');
  assert.equal(validateReminderInput({ label: 'Check', dueAt: Number.NaN }, now).code, 'INVALID_TIME');
  assert.equal(validateReminderInput({ label: 'Check', dueAt: now + 91 * 86400 }, now).code, 'TIME_TOO_FAR');
});

test('rejects invalid time zones and accepts UTC', () => {
  assert.equal(validateReminderInput({ label: 'Check', dueAt: now + 60, timezone: 'Mars/Olympus' }, now).code, 'INVALID_TIMEZONE');
  assert.equal(validateReminderInput({ label: 'Check', dueAt: now + 60, timezone: 'UTC' }, now).ok, true);
});
