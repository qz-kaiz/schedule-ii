import { expect, test, type Page } from '@playwright/test';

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

/** Player position from the debug overlay, as [x, y, z]. */
async function playerPosition(page: Page): Promise<[number, number, number]> {
  const text = await page.getByTestId('player-pos').innerText();
  const [x = NaN, y = NaN, z = NaN] = text.split(',').map(Number);
  return [x, y, z];
}

test('walks forward and jumps with physics', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/?renderer=webgl&world=yard');
  await expect(page.getByTestId('player-grounded')).toHaveText('ground', { timeout: 15_000 });
  const [startX, startY, startZ] = await playerPosition(page);
  // Spawned on the ground, not inside it or falling through it.
  expect(Math.abs(startY)).toBeLessThan(0.2);

  // W walks along the camera's view, which starts looking along +Z.
  await page.keyboard.down('w');
  await page.waitForTimeout(800);
  await page.keyboard.up('w');
  await expect
    .poll(async () => (await playerPosition(page))[2], { timeout: 3_000 })
    .toBeGreaterThan(startZ + 1.5);
  const [afterX] = await playerPosition(page);
  expect(Math.abs(afterX - startX)).toBeLessThan(0.5);

  // Space jumps: the player leaves the ground, rises, and lands again.
  await page.keyboard.press('Space');
  await expect(page.getByTestId('player-grounded')).toHaveText('air', { timeout: 2_000 });
  await expect(page.getByTestId('player-grounded')).toHaveText('ground', { timeout: 3_000 });

  expect(errors).toEqual([]);
});

test('walks from home across the street and back over both curbs', async ({ page }) => {
  await page.goto('/?renderer=webgl');
  await expect(page.getByTestId('player-grounded')).toHaveText('ground', { timeout: 15000 });
  expect((await playerPosition(page))[2]).toBeCloseTo(-3.45, 0);
  await page.keyboard.down('w');
  await expect
    .poll(async () => (await playerPosition(page))[2], { timeout: 15000 })
    .toBeGreaterThan(11.6);
  await page.keyboard.up('w');
  await page.keyboard.down('s');
  await expect
    .poll(async () => (await playerPosition(page))[2], { timeout: 15000 })
    .toBeLessThan(-1);
  await page.keyboard.up('s');
});
