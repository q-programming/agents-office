import { expect, test } from '@playwright/test';

test('dashboard shows the ingested Droid hierarchy', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto(process.env.E2E_BASE_URL);

  // Sidebar lists the session.
  const sidebar = page
    .getByRole('navigation', { name: 'Sessions' })
    .or(page.getByLabel('Sessions'));
  await expect(sidebar.first()).toBeVisible();
  await expect(sidebar.first().getByRole('button').first()).toBeVisible();

  // Canvas renders agent rooms; the empty state is gone.
  const nodes = page.locator('.react-flow__node').getByRole('button', { name: /:/ });
  await expect(nodes.first()).toBeVisible();
  expect(await nodes.count()).toBeGreaterThanOrEqual(2);

  // Selecting an agent with the keyboard opens the detail panel.
  await nodes.first().focus();
  await page.keyboard.press('Enter');
  const detail = page.getByRole('complementary', { name: 'Agent details' });
  await expect(detail).toBeVisible();

  await detail.getByRole('button', { name: 'Close details' }).click();
  await expect(detail).toBeHidden();

  // The connect panel shows install commands for this origin, never a token.
  await page.getByRole('button', { name: 'Connect a CLI' }).click();
  const panel = page.getByTestId('connect-cli-panel');
  await expect(panel.getByTestId('connect-cli-command')).toContainText(
    `${new URL(page.url()).origin}/collector/cli.mjs`,
  );
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();

  expect(errors).toEqual([]);
});
