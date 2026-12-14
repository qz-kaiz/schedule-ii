import { expect, test } from '@playwright/test';

test('boots the Babylon scene and shows the FPS overlay', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto('/?renderer=webgl');

  await expect(page.getByTestId('game-canvas')).toBeVisible();
  await expect(page.getByTestId('backend')).toHaveText('WebGL2');
  await expect(page.getByTestId('fps')).toHaveText(/^\d+$/, { timeout: 10_000 });
  // The simulation clock starts at 08:00 and moves one game minute per real second.
  await expect(page.getByTestId('clock')).not.toHaveText('08:00', { timeout: 5_000 });
  expect(errors).toEqual([]);
});
