import test from 'node:test';
import assert from 'node:assert/strict';
import { applyNumericKeypadKey, sanitizeNumericInput } from '../miniapp/src/medical/numeric-keypad.js';

test('numeric keypad appends digits and starts decimal values safely', () => {
  assert.equal(applyNumericKeypadKey('', '5'), '5');
  assert.equal(applyNumericKeypadKey('', '.'), '0.');
  assert.equal(applyNumericKeypadKey('12', '.'), '12.');
});

test('numeric keypad prevents a second decimal and decimal keys in integer fields', () => {
  assert.equal(applyNumericKeypadKey('1.2', '.'), '1.2');
  assert.equal(applyNumericKeypadKey('12', '.', { integerOnly: true }), '12');
});

test('numeric keypad supports clear and backspace', () => {
  assert.equal(applyNumericKeypadKey('12.3', 'backspace'), '12.');
  assert.equal(applyNumericKeypadKey('12.3', 'clear'), '');
});

test('numeric keypad rejects unsupported keys and enforces a safe input length', () => {
  assert.equal(applyNumericKeypadKey('12', 'x'), '12');
  assert.equal(applyNumericKeypadKey('1234', '5', { maxLength: 4 }), '1234');
});


test('sanitizes device keyboard input, rejects negatives and keeps one decimal separator', () => {
  assert.equal(sanitizeNumericInput('-12.5', { previousValue: '4' }), '4');
  assert.equal(sanitizeNumericInput('1.2.3', { previousValue: '4' }), '4');
  assert.equal(sanitizeNumericInput('1,5'), '1.5');
  assert.equal(sanitizeNumericInput('12.8', { integerOnly: true, previousValue: '12' }), '12');
  assert.equal(sanitizeNumericInput('1e5', { previousValue: '7' }), '7');
  assert.equal(sanitizeNumericInput('1234567890123456', { maxLength: 14, previousValue: '123' }), '123');
});
