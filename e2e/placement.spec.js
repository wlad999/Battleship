// Placing ships by hand, and what a page reload keeps.
import { expect, test } from '@playwright/test';

const FIELD_SIZE = 100;
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true };

const click = (page, name) => page.getByRole('button', { name }).click();
const ownCell = (page, idx) => page.locator(`#Player-${idx}`);

// Cells with a ship, once the page has placed them
async function shipCells(page) {
  await expect(page.locator('[id^="Player-"] img')).toHaveCount(20);
  return page.evaluate(
    (size) =>
      [...Array(size).keys()].filter((idx) =>
        document.querySelector(`#Player-${idx} img`),
      ),
    FIELD_SIZE,
  );
}

async function center(page, idx) {
  const box = await ownCell(page, idx).boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

// A one-cell ship has no ship next to it
const findSingle = (cells) =>
  cells.find(
    (idx) => ![idx - 10, idx - 1, idx + 1, idx + 10].some(isIn(cells, idx)),
  );
const isIn = (cells, from) => (idx) =>
  cells.includes(idx) &&
  // the end of one row and the start of the next are not neighbours
  (Math.abs(idx - from) === 10 ||
    Math.floor(idx / 10) === Math.floor(from / 10));

// A free cell for a one-cell ship to go to
const findFree = (cells) =>
  [...Array(FIELD_SIZE).keys()].find((idx) => !cells.includes(idx));

async function dragWithMouse(page, from, to) {
  const start = await center(page, from);
  const end = await center(page, to);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 5 });
  await page.mouse.up();
}

// Moves a one-cell ship; returns the new fleet
async function moveShip(page, drag = dragWithMouse) {
  const cells = await shipCells(page);
  const from = findSingle(cells);
  const to = findFree(cells);
  await drag(page, from, to);
  await expect(ownCell(page, to).locator('img')).toBeVisible();
  return shipCells(page);
}

test('ships moved by hand stay in place after a reload and in the match', async ({
  browser,
}) => {
  const host = await (await browser.newContext()).newPage();
  await host.goto('/');
  const fleet = await moveShip(host);
  await host.reload();
  await expect.poll(() => shipCells(host)).toEqual(fleet);

  await click(host, 'online');
  await click(host, 'Invite a friend');
  const link = await host.locator('input[readonly]').inputValue();
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(link);

  await expect(host.getByText('Place your ships')).toBeVisible();
  expect(await shipCells(host)).toEqual(fleet);

  // The same while placing ships for the online battle
  const newFleet = await moveShip(host);
  await host.reload();
  await expect(host.getByText('Place your ships')).toBeVisible();
  expect(await shipCells(host)).toEqual(newFleet);

  // The server accepts it
  await click(host, 'start a battle');
  await click(guest, 'start a battle');
  await expect(host.getByRole('heading', { name: / turn/ })).toBeVisible();
  expect(await shipCells(host)).toEqual(newFleet);
});

test('a finger moves ships on the enlarged field of a phone', async ({
  browser,
}) => {
  const page = await (await browser.newContext(PHONE)).newPage();
  await page.goto('/');
  await shipCells(page);
  const field = page.locator('#Player-0').locator('..');
  const { width } = await field.boundingBox();
  await ownCell(page, 0).tap();
  await expect
    .poll(async () => (await field.boundingBox()).width)
    .toBeGreaterThan(width);

  const client = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints });
  await moveShip(page, async (_page, from, to) => {
    const end = await center(page, to);
    await touch('touchStart', await center(page, from));
    await touch('touchMove', { x: end.x + 20, y: end.y + 20 });
    await touch('touchMove', end);
    await touch('touchEnd');
  });
});
