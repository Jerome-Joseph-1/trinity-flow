import { expect, test } from '@playwright/test';

/** A CSV table section: attach a file, edit it in the full table, and find the edit still there after a reload. */
test('attach, view and edit a CSV table', async ({ browser }) => {
  const context = await browser.newContext();
  await context.addCookies([{ name: 'dev-user', value: 'tables@test.io', url: 'http://127.0.0.1:3100' }]);
  await context.request.put('/api/desk', { data: { name: 'Tables desk', symbol: 'search', seeded: [] } });
  const board = `e2e-table-${Date.now()}`;
  expect((await context.request.put(`/api/projects/${board}`, { data: {
    id: board, name: 'Tables', nodes: [{ id: 'c1', type: 'card', position: { x: 100, y: 100 }, data: { kind: 'note', title: 'People' } }], edges: [],
  } })).ok()).toBe(true);
  const page = await context.newPage();
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto(`/app/p/${board}`);
  const card = page.locator('.react-flow__node', { hasText: 'People' });
  await card.click({ timeout: 60_000 });

  await page.getByRole('button', { name: 'Add section' }).click();
  await page.getByRole('menuitem', { name: 'CSV table' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Attach CSV' }).click();
  await (await chooser).setFiles({ name: 'people.csv', mimeType: 'text/csv', buffer: Buffer.from('Name,Role,"Notes, misc"\nAlice,Analyst,"Said ""yes"""\nBob,Source,\n') });
  await expect(page.locator('.tblp')).toContainText('2 rows × 3 columns · people.csv');
  await expect(card).toContainText('CSV table · 2 rows');

  await page.getByRole('link', { name: 'Open CSV table' }).click();
  const grid = page.getByRole('grid');
  await expect(grid.getByRole('gridcell', { name: 'Said "yes"' })).toBeVisible();
  await grid.getByRole('gridcell', { name: 'Analyst' }).dblclick();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('Lead analyst');
  await page.keyboard.press('Enter');
  // Search narrows the rows; an edit made while searching lands on the right row.
  await page.getByRole('searchbox', { name: 'Search the table' }).fill('bob');
  await expect(grid.getByRole('row')).toHaveCount(2);
  await grid.getByRole('gridcell', { name: 'Source' }).dblclick();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('Informant');
  await page.keyboard.press('Enter');
  await page.getByRole('searchbox', { name: 'Search the table' }).fill('');
  await page.getByRole('button', { name: 'Add row' }).click();
  await expect(grid.getByRole('row')).toHaveCount(4); // header and three rows
  await page.keyboard.press('Escape');

  await page.waitForTimeout(1500);
  await page.reload();
  await page.locator('.react-flow__node', { hasText: 'People' }).click();
  await expect(page.locator('.tblp')).toContainText('Lead analyst');
  await expect(page.locator('.tblp')).toContainText('Informant');
  await expect(page.locator('.tblp')).toContainText('3 rows × 3 columns');
  await context.close();
});
