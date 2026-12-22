// A shot at the computer's fleet without a mouse.
import { expect, test } from '@playwright/test';

test('the enemy field works with the keyboard', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'start a battle' }).click();
  await expect(
    page.getByRole('heading', { name: 'Player turn' }),
  ).toBeVisible();

  await page.locator('#Enemy-0').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const cell = page.locator('#Enemy-21');
  await expect(cell).toBeFocused();
  await expect(cell).toHaveAccessibleName('Row 3, column 2: not shot yet');

  await page.keyboard.press('Enter');
  await expect(cell).toHaveAccessibleName(/^Row 3, column 2: (hit|miss|sunk)/);

  // The arrows stop at the edge
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#Enemy-20')).toBeFocused();
});
