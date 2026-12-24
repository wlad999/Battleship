// A real online game: two browsers, the built site and the game server.
import { expect, test } from '@playwright/test';

const FIELD_SIZE = 100;

const click = (page, name) => page.getByRole('button', { name }).click();
const cell = (page, owner, idx) => page.locator(`#${owner}-${idx}`);
const myTurn = (page) => page.getByRole('heading', { name: /^Your turn/ });
const anyTurn = (page) => page.getByRole('heading', { name: / turn/ });

// Every player needs their own browser storage: the player id lives there
async function openPlayer(browser, url = '/') {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(url);
  return page;
}

// A player sees their own ships, so the test knows where to shoot
async function shipCells(page) {
  const cells = [];
  for (let idx = 0; idx < FIELD_SIZE; idx++) {
    if (await cell(page, 'Player', idx).locator('img').count()) cells.push(idx);
  }
  return cells;
}

// Shoots and waits until the hit is drawn: the next shot is accepted only
// after the server has answered
const hitMark = (page, idx) =>
  cell(page, 'Enemy', idx).locator(
    '[class*="explosion"], [class*="fire"], [class*="destroyed"]',
  );
async function hit(page, idx) {
  await cell(page, 'Enemy', idx).click();
  await expect(hitMark(page, idx)).toBeVisible();
}

async function startMatch(host, guest) {
  // Before the match is found the same button starts a battle vs the computer
  for (const page of [host, guest]) {
    await expect(page.getByText('Place your ships')).toBeVisible();
  }
  await click(host, 'start a battle');
  await click(guest, 'start a battle');
  for (const page of [host, guest]) await expect(anyTurn(page)).toBeVisible();
}

// The server picks who starts. If it is not `shooter`, the other one misses.
async function giveTurnTo(shooter, other) {
  if (await myTurn(shooter).isVisible()) return;
  const ships = await shipCells(shooter);
  const empty = [...Array(FIELD_SIZE).keys()].find(
    (idx) => !ships.includes(idx),
  );
  await cell(other, 'Enemy', empty).click();
  await expect(myTurn(shooter)).toBeVisible();
}

const wins = (page) => page.getByRole('heading', { name: /Score:/ });

test('friends play a game by an invite link, with a page reload', async ({
  browser,
}) => {
  const host = await openPlayer(browser);
  await click(host, 'online');
  await click(host, 'Invite a friend');
  const link = await host.locator('input[readonly]').inputValue();
  const guest = await openPlayer(browser, link);

  await startMatch(host, guest);
  await giveTurnTo(host, guest);
  const targets = await shipCells(guest);
  expect(targets).toHaveLength(20);

  // A hit keeps the turn, so the host sinks the fleet without a miss
  for (const idx of targets.slice(0, 5)) await hit(host, idx);

  // The battle goes on after a reload, with the same hits
  await host.reload();
  await expect(myTurn(host)).toBeVisible();
  for (const idx of targets.slice(0, 5)) {
    await expect(hitMark(host, idx)).toBeVisible();
  }

  for (const idx of targets.slice(5)) await hit(host, idx);
  await expect(wins(host)).toContainText('Score: 1 - 0');
  await expect(wins(guest)).toContainText('Score: 0 - 1');

  // Both ask for a rematch: placing ships again
  await click(host, 'play again');
  await click(guest, 'play again');
  await expect(
    guest.getByRole('button', { name: 'change placement' }),
  ).toBeVisible();
});

test('random opponents meet in the queue; one leaves, the other is told', async ({
  browser,
}) => {
  const first = await openPlayer(browser);
  await click(first, 'online');
  await click(first, 'Play random');

  const second = await openPlayer(browser);
  await click(second, 'online');
  await click(second, /^Play with/);

  await expect(first.getByText('Place your ships')).toBeVisible();
  await click(second, 'leave the game');
  await expect(first.getByText('left the game.')).toBeVisible();
});

// In this file on purpose: its tests run one by one, so two of them never meet
// in the queue
test('the battle and the search go on after a reload, with the ocean sound', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.played = [];
    const { play } = HTMLMediaElement.prototype;
    HTMLMediaElement.prototype.play = function () {
      window.played.push(this.src.split('/').pop());
      return play.call(this);
    };
  });
  await page.goto('/');
  await click(page, 'start a battle');
  await click(page, 'online');
  await click(page, 'Play random');
  await expect(page.getByText('Searching…')).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { name: / turn/ })).toBeVisible();
  await click(page, 'online');
  expect(await page.evaluate(() => window.played)).toContain('ocean-0.mp3');
  // Stops the search too, or the next test would meet this player
  await click(page, 'Searching…');
  await expect(page.getByText('Play random')).toBeVisible();
});
