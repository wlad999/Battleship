// Nickname checks: length, allowed letters and bad words. When
// GEMINI_API_KEY is set, a nickname that passed the word list is also
// checked by Google Gemini (any language). Without the key, or when Gemini
// does not answer in time, the local checks alone decide.

const crypto = require('node:crypto');
const BadWordsNext = require('bad-words-next');
const en = require('bad-words-next/lib/en');
const ru = require('bad-words-next/lib/ru');
const ruLat = require('bad-words-next/lib/ru_lat');
const ua = require('bad-words-next/lib/ua');

const config = require('./config');

// Letters of English, Russian and Ukrainian (Latin and Cyrillic scripts),
// digits, space and - _ .
const ALLOWED = /^[\p{Script=Latin}\p{Script=Cyrillic}0-9 ._-]+$/u;
// Chat: the same letters plus punctuation and emoji
const CHAT_ALLOWED =
  /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Number}\p{Punctuation}\p{Symbol}\p{Extended_Pictographic}\p{Emoji_Component}\u200d\ufe0f ]+$/u;

// Swear words: English, Russian (also in Latin letters) and Ukrainian
const badWords = new BadWordsNext();
for (const dictionary of [en, ru, ruLat, ua]) badWords.add(dictionary);

// Words the library lets through (checked at a word start, lowercase)
const EXTRA_WORDS = [
  'хую',
  'уебан',
  'ебучий',
  'мудила',
  'їбати',
  'їбу',
  'xuy',
  'nahuy',
  'nahui',
  'gandon',
  'kurva',
  'ebal',
  'mudila',
  'fack',
];

// Normal words the library wrongly flags (removed before the check):
// хлебать, колебать, психуй, (за)страхуй, бляха, бляшка, истребитель
const FALSE_ALARMS = ['хлеба', 'колеба', 'психуй', 'страхуй', 'бляха', 'бляш', 'истребит'];

// Digits used instead of letters ("pizd4" -> "pizda")
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b' };

// The word check is very slow on long text without spaces, so longer words
// are checked in pieces of this length
const LONG_WORD = /\S{25}/g;

function hasLocalBadWord(text) {
  let lower = text.toLowerCase().replace(LONG_WORD, '$& ');
  for (const word of FALSE_ALARMS) lower = lower.replaceAll(word, ' ');
  // "х.у.й" and "х_у_й" count too
  const joined = lower.replace(/[._-]/g, '');
  const unleet = joined.replace(/[0-9]/g, (d) => LEET[d] ?? d);
  return [...new Set([lower, joined, unleet])].some(
    (variant) =>
      badWords.check(variant) ||
      EXTRA_WORDS.some((word) => new RegExp(`(^|[^\\p{L}])${word}`, 'u').test(variant)),
  );
}

// ---------- Gemini (optional) ----------

const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/';
// Answers already received: nick -> true (offensive) / false
const geminiCache = new Map();
const GEMINI_CACHE_MAX = 5000;

// true = offensive, false = fine, null = no answer (no key, error, timeout)
async function askGemini(nick) {
  if (!config.GEMINI_API_KEY) return null;
  const key = nick.toLowerCase();
  if (geminiCache.has(key)) return geminiCache.get(key);

  const prompt =
    'This is a player nickname in an online game. Is it offensive, obscene ' +
    'or hateful in any language (including transliteration and slang)? ' +
    `Answer with one word: yes or no.\nNickname: ${JSON.stringify(nick)}`;
  try {
    const response = await fetch(`${GEMINI_URL}${config.GEMINI_MODEL}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': config.GEMINI_API_KEY,
      },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
      signal: AbortSignal.timeout(config.GEMINI_TIMEOUT_MS),
    });
    if (!response.ok) {
      console.warn(`[nick] Gemini answered ${response.status}`);
      return null;
    }
    const data = await response.json();
    const answer = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    const offensive = /^\s*yes/i.test(answer);
    if (geminiCache.size >= GEMINI_CACHE_MAX) geminiCache.clear();
    geminiCache.set(key, offensive);
    return offensive;
  } catch (error) {
    console.warn(`[nick] Gemini check skipped: ${error.message}`);
    return null;
  }
}

// ---------- public ----------

// Text from a client message; anything that is not a string counts as empty
function cleanText(raw) {
  return typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
}

// Returns { ok: true, nick } or { ok: false, reason }.
// reason: 'tooLong' | 'badChars' | 'offensive'. An empty nick is fine:
// the player then gets an automatic one (see autoNick).
function checkNickLocal(raw) {
  const nick = cleanText(raw);
  if (!nick) return { ok: true, nick: '' };
  if (nick.length > config.NICK_MAX_LENGTH) return { ok: false, reason: 'tooLong' };
  if (!ALLOWED.test(nick)) return { ok: false, reason: 'badChars' };
  if (hasLocalBadWord(nick)) return { ok: false, reason: 'offensive' };
  return { ok: true, nick };
}

// The local checks, then Gemini (when the key is set)
async function checkNick(raw) {
  const result = checkNickLocal(raw);
  if (!result.ok || !result.nick) return result;
  if ((await askGemini(result.nick)) === true) {
    return { ok: false, reason: 'offensive' };
  }
  return result;
}

// Name for a player without a nickname: "Corsair 42". Always the same for
// one player id; the id itself is not shown.
const AUTO_WORDS = ['Corsair', 'Sailor'];
function autoNick(playerId) {
  const hash = crypto.createHash('sha256').update(String(playerId)).digest();
  const word = AUTO_WORDS[hash[0] % AUTO_WORDS.length];
  const number = 10 + (hash.readUInt16BE(1) % 90);
  return `${word} ${number}`;
}

// Chat message: returns { ok: true, text } or { ok: false, reason }.
// Local checks only (Gemini limits are too small for every message).
function checkChatText(raw) {
  const text = cleanText(raw);
  if (!text) return { ok: false, reason: 'empty' };
  if (text.length > config.CHAT_MAX_LENGTH) return { ok: false, reason: 'tooLong' };
  if (!CHAT_ALLOWED.test(text)) return { ok: false, reason: 'badChars' };
  if (hasLocalBadWord(text)) return { ok: false, reason: 'offensive' };
  return { ok: true, text };
}

module.exports = { checkNick, checkNickLocal, checkChatText, autoNick };
