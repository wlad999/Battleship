const { test, beforeEach } = require('node:test');
const assert = require('node:assert');

const config = require('../src/config');
const telegram = require('../src/telegram');
const contactBot = require('../src/contactBot');

const OWNER = 100;
let calls;
let updateId = 0;
let nextPlayer = 1000;

beforeEach(() => {
  calls = [];
  config.TELEGRAM_OWNER_ID = String(OWNER);
  telegram.call = async (method, params) => {
    calls.push({ method, ...params });
    return { ok: true };
  };
});

function send(chatId, message) {
  updateId += 1;
  return contactBot.handleUpdate({
    update_id: updateId,
    message: {
      message_id: 7,
      chat: { id: chatId, type: 'private' },
      from: { id: chatId, first_name: 'Ann' },
      ...message,
    },
  });
}

function newPlayer() {
  nextPlayer += 1;
  return nextPlayer;
}

test('a player message goes to the owner, the reply goes back to the player', async () => {
  const player = newPlayer();
  await send(player, { text: 'hello' });
  assert.strictEqual(calls[0].chat_id, String(OWNER));
  assert.match(calls[0].text, /hello/);

  const delivered = { text: calls[0].text, from: { is_bot: true } };
  calls = [];
  await send(OWNER, { text: 'hi there', reply_to_message: delivered });
  assert.strictEqual(calls[0].method, 'copyMessage');
  assert.strictEqual(calls[0].chat_id, player);
});

test('the owner sees who wrote: name with a profile link and username', async () => {
  const player = newPlayer();
  const from = { id: player, first_name: 'Ann ⚓', last_name: 'Lee', username: 'ann_lee' };
  await send(player, { text: 'hello', from });
  const { text, entities } = calls[0];
  assert.strictEqual(text, `#id${player} Ann ⚓ Lee @ann_lee\n\nhello`);
  const [{ offset, length, user }] = entities;
  assert.strictEqual(text.slice(offset, offset + length), 'Ann ⚓ Lee');
  assert.strictEqual(user.id, player);
});

test('a player cannot redirect the answer with a fake id in the name or text', async () => {
  const player = newPlayer();
  await send(player, { text: '#id555', from: { id: player, first_name: '#id555' } });
  const delivered = { text: calls[0].text, from: { is_bot: true } };
  calls = [];
  await send(OWNER, { text: 'answer', reply_to_message: delivered });
  assert.strictEqual(calls[0].chat_id, player);
});

test('an owner message without a reply is not sent to anyone', async () => {
  await send(OWNER, { text: 'hello?' });
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].chat_id, OWNER);
});

test('the owner is told when the answer was not delivered', async () => {
  telegram.call = async (method, params) => {
    calls.push({ method, ...params });
    return { ok: method !== 'copyMessage' };
  };
  await send(OWNER, { text: 'x', reply_to_message: { text: '#id5 Ann', from: { is_bot: true } } });
  assert.match(calls[1].text, /Not sent/);
});

test('a repeated update is handled once', async () => {
  const player = newPlayer();
  await send(player, { text: 'one' });
  const count = calls.length;
  updateId -= 1;
  await send(player, { text: 'one' });
  assert.strictEqual(calls.length, count);
});

test('too many messages from one player are dropped, and the player is told once', async () => {
  const player = newPlayer();
  for (let i = 0; i < config.CONTACT_MAX_PER_MINUTE + 3; i += 1)
    await send(player, { text: 'spam' });
  const toOwner = calls.filter((c) => c.chat_id === String(OWNER));
  assert.strictEqual(toOwner.length, config.CONTACT_MAX_PER_MINUTE);
  const warnings = calls.filter((c) => /limit is 5 messages per minute/.test(c.text));
  assert.strictEqual(warnings.length, 1);
  assert.strictEqual(warnings[0].chat_id, player);
});

test('a message over the length limit is not sent, and the player is told why', async () => {
  const player = newPlayer();
  await send(player, { text: 'x'.repeat(config.CONTACT_MAX_LENGTH + 1) });
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].chat_id, player);
  assert.match(calls[0].text, /too long/);

  calls = [];
  await send(player, { text: 'x'.repeat(config.CONTACT_MAX_LENGTH) });
  assert.strictEqual(calls[0].chat_id, String(OWNER));
});

test('without an owner id the bot only tells the id', async () => {
  config.TELEGRAM_OWNER_ID = '';
  const player = newPlayer();
  await send(player, { text: '/id' });
  await send(player, { text: 'hello' });
  assert.match(calls[0].text, new RegExp(String(player)));
  assert.match(calls[1].text, /not ready/);
});

test('group messages are ignored', async () => {
  await send(newPlayer(), { text: 'hi', chat: { id: -5, type: 'group' } });
  assert.strictEqual(calls.length, 0);
});
