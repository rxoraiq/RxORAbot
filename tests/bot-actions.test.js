import test from 'node:test';
import assert from 'node:assert/strict';
import { getBotActionResponse } from '../tgcloud/lib/bot-actions.js';

test('known bot actions return a localized response and a main-menu path', () => {
  for (const action of ['scan', 'drugs', 'reminders', 'plans', 'legal', 'help', 'app', 'support']) {
    const response = getBotActionResponse(action, 'en', {
      miniAppUrl: 'https://rxora.example/',
      supportUrl: 'https://t.me/rxora_support',
      supportUsername: 'rxora_support'
    });

    assert.ok(response, action);
    assert.equal(typeof response.text, 'string');
    assert.ok(response.text.length > 10);
    assert.ok(response.reply_markup.inline_keyboard.length > 0);
    assert.ok(response.reply_markup.inline_keyboard.some((row) =>
      row.some((button) => button.callback_data === 'menu')
    ));
  }
});

test('disabled clinical services are clearly described as unavailable', () => {
  const scan = getBotActionResponse('scan', 'en');
  const drugs = getBotActionResponse('drugs', 'en');
  const reminders = getBotActionResponse('reminders', 'en');

  assert.match(scan.text, /not available yet/i);
  assert.match(scan.text, /do not send real prescriptions/i);
  assert.match(drugs.text, /not available yet/i);
  assert.match(drugs.text, /authoritative drug reference/i);
  assert.match(reminders.text, /not enabled yet/i);
  assert.match(reminders.text, /Do not rely/i);
});

test('Arabic responses and navigation are localized', () => {
  const response = getBotActionResponse('help', 'ar');
  assert.match(response.text, /مركز مساعدة RxORA/);
  assert.equal(response.reply_markup.inline_keyboard.at(-1)[0].text, 'القائمة الرئيسية');
});

test('legal links use the configured Mini App base without duplicate slashes', () => {
  const response = getBotActionResponse('legal', 'ar', {
    miniAppUrl: 'https://app.example/'
  });
  const links = response.reply_markup.inline_keyboard[0];
  assert.equal(links[0].url, 'https://app.example/legal/terms-ar.html');
  assert.equal(links[1].url, 'https://app.example/legal/privacy-ar.html');
});

test('support action does not invent a URL when support is not configured', () => {
  const response = getBotActionResponse('support', 'en');
  assert.equal(response.reply_markup.inline_keyboard.length, 1);
  assert.equal(response.reply_markup.inline_keyboard[0][0].callback_data, 'menu');
});

test('unknown callback actions are ignored safely', () => {
  assert.equal(getBotActionResponse('not-a-real-action', 'en'), null);
});
