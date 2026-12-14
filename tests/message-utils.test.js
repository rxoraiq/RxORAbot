import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCommand,
  getEmojiLabel,
  hasMeaningfulText
} from '../tgcloud/lib/message-utils.js';

test('emoji-only and punctuation-only messages do not receive generic replies', () => {
  assert.equal(hasMeaningfulText('😀💊🧪'), false);
  assert.equal(hasMeaningfulText('❤️✨'), false);
  assert.equal(hasMeaningfulText('🇮🇶'), false);
  assert.equal(hasMeaningfulText('👨‍👩‍👧‍👦'), false);
  assert.equal(hasMeaningfulText('🧑🏽‍⚕️'), false);
  assert.equal(hasMeaningfulText('1️⃣2️⃣'), false);
  assert.equal(hasMeaningfulText('....!?'), false);
  assert.equal(hasMeaningfulText('   '), false);
});

test('meaningful Arabic and English text remains answerable', () => {
  assert.equal(hasMeaningfulText('مرحبا'), true);
  assert.equal(hasMeaningfulText('Hello RxORA'), true);
  assert.equal(hasMeaningfulText('Dose 10 mg'), true);
});

test('Telegram bot commands are parsed with optional bot suffix and case normalization', () => {
  assert.equal(getCommand('/start'), '/start');
  assert.equal(getCommand('/START@RxORAgent'), '/start');
  assert.equal(getCommand('/paysupport'), '/paysupport');
  assert.equal(getCommand('/start onboarding-token'), '/start');
  assert.equal(getCommand('hello /start'), '');
  assert.equal(getCommand(''), '');
});

test('custom emoji category can be supplied on the reply command', () => {
  assert.equal(getEmojiLabel({ text: '💊' }, { text: '/emoji_add #scan' }), 'scan');
  assert.equal(getEmojiLabel({ caption: '#brand' }, { text: '/emoji_add' }), 'brand');
  assert.equal(getEmojiLabel({ text: '💊' }, { text: '/emoji_add' }), 'general');
  assert.equal(getEmojiLabel({ text: '/emoji_add #scan' }, { caption: '#brand' }), 'scan');
  assert.equal(getEmojiLabel({ text: '/emoji_add' }, { caption: '#brand' }), 'brand');
});
