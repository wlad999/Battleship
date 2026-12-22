const test = require('node:test');
const assert = require('node:assert');

const { checkNick, autoNick } = require('../src/nick');

test('normal nicknames pass', async () => {
  for (const nick of [
    'Vlad',
    'Влад',
    'Олена',
    'Їжак',
    'Corsair 42',
    'Sea_Wolf-1.0',
    'рубля',
    'Небо',
    'команда',
    'мудак',
    'Sailor 77',
    'Истребитель',
    'Бляха',
  ]) {
    assert.deepStrictEqual(await checkNick(nick), { ok: true, nick }, nick);
  }
});

test('extra spaces are removed, empty is allowed', async () => {
  assert.deepStrictEqual(await checkNick('  Big   Bob '), {
    ok: true,
    nick: 'Big Bob',
  });
  assert.deepStrictEqual(await checkNick('   '), { ok: true, nick: '' });
});

test('too long and bad characters are rejected', async () => {
  assert.strictEqual((await checkNick('a'.repeat(21))).reason, 'tooLong');
  for (const nick of ['<script>', 'a😀', '王者', 'x\u200by']) {
    assert.strictEqual((await checkNick(nick)).reason, 'badChars', nick);
  }
});

test('swear words in English, Russian and Ukrainian are rejected', async () => {
  for (const nick of [
    'fuck',
    'f4ck',
    'хуй',
    'xyй',
    'Х.у.й',
    'пиздец',
    'блядь',
    'suka',
    'Pizd4',
    'курва',
    'їбати',
    'мудила',
    'nahuy',
    'Gandon 7',
    'ebal',
  ]) {
    assert.strictEqual((await checkNick(nick)).reason, 'offensive', nick);
  }
});

test('automatic name is stable and hides the id', () => {
  const name = autoNick('player-123');
  assert.match(name, /^(Corsair|Sailor) [1-9]\d$/);
  assert.strictEqual(autoNick('player-123'), name);
  assert.ok(!name.includes('123'));
});

test('chat: letters, punctuation and emoji pass; swearing and other scripts do not', () => {
  const { checkChatText } = require('../src/nick');
  for (const text of [
    'Nice shot! 💥',
    'GG 👍🏽',
    'Привет, как дела?',
    'Добре, гарна гра',
    'debate',
    'хлебать',
  ]) {
    assert.deepStrictEqual(checkChatText(text), { ok: true, text }, text);
  }
  assert.strictEqual(checkChatText('ты сука').reason, 'offensive');
  assert.strictEqual(checkChatText('fuck you').reason, 'offensive');
  assert.strictEqual(checkChatText('王者').reason, 'badChars');
  assert.strictEqual(checkChatText('x'.repeat(201)).reason, 'tooLong');
  assert.strictEqual(checkChatText('  ').reason, 'empty');
});
