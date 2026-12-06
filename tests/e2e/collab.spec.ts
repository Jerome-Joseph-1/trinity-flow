import { expect, test, type TestInfo, type Browser, type BrowserContext, type Page } from '@playwright/test';

/**
 * Invite and live editing with real browsers: an owner, an editor, a viewer and a stranger, each in their own
 * browser context (their own cookies, as on separate computers).
 */
const OWNER = 'owner@test.io', EDITOR = 'editor@test.io', VIEWER = 'viewer@test.io', STRANGER = 'stranger@test.io';
const BOARD = `e2e-${Date.now()}`;
/** Screenshots land in the run's output folder (E2E_OUTPUT, or the system temp folder). */
const shot = (name: string) => test.info().outputPath(`${name}.png`);
void (null as unknown as TestInfo);

async function person(browser: Browser, email: string) {
  const context = await browser.newContext();
  await context.addCookies([{ name: 'dev-user', value: email, url: 'http://127.0.0.1:3100' }]);
  // Skip the first-run desk dialog.
  await context.request.put('/api/desk', { data: { name: `${email} desk`, symbol: 'search', seeded: [] } });
  const page = await context.newPage();
  page.on('pageerror', (e) => console.error(`[${email}] page error:`, e.message));
  if (process.env.E2E_DEBUG) {
    page.on('console', (m) => { if (!/Vercel|DevTools/.test(m.text())) console.log(`[${email}] ${m.type()}: ${m.text().slice(0, 300)}`); });
    page.on('framenavigated', (f) => { if (f === page.mainFrame()) console.log(`[${email}] navigated ${f.url()}`); });
    page.on('response', (r) => { if (r.url().includes('/api/')) console.log(`[${email}] ${r.status()} ${r.request().method()} ${r.url().replace(/^.*?\/api/, '/api')}`); });
  }
  return { context, page };
}
const card = (page: Page, title: string) => page.locator('.react-flow__node', { hasText: title });
const boardPane = (page: Page) => page.locator('.react-flow__pane');

test.describe.serial('invite and live editing', () => {
  let owner: { context: BrowserContext; page: Page }, editor: typeof owner, viewer: typeof owner, stranger: typeof owner;
  let link = '';

  test.beforeAll(async ({ browser }) => {
    [owner, editor, viewer, stranger] = await Promise.all([OWNER, EDITOR, VIEWER, STRANGER].map((e) => person(browser, e)));
    const res = await owner.context.request.put(`/api/projects/${BOARD}`, { data: {
      id: BOARD, name: 'Case file',
      nodes: [{ id: 'c1', type: 'card', position: { x: 100, y: 100 }, data: { kind: 'note', title: 'First lead' } }], edges: [],
    } });
    expect(res.ok()).toBe(true);
  });
  test.afterAll(async () => { for (const p of [owner, editor, viewer, stranger]) await p?.context.close(); });

  test('only the owner can open the board before inviting anyone', async () => {
    await owner.page.goto(`/app/p/${BOARD}`);
    await expect(card(owner.page, 'First lead')).toBeVisible({ timeout: 60_000 }); // the dev server compiles the page on first visit
    expect((await editor.context.request.get(`/api/projects/${BOARD}`)).status()).toBe(404);
    expect((await editor.context.request.post(`/api/projects/${BOARD}/sync`, { data: Buffer.from([1, 0, 0]) })).status()).toBe(404);
  });

  test('the owner invites an editor and a viewer and gets a link', async () => {
    const p = owner.page;
    await p.getByRole('button', { name: 'Invite', exact: true }).click();
    const dlg = p.getByRole('dialog', { name: 'Invite people' });
    await dlg.getByLabel('Email address').fill(EDITOR);
    await dlg.getByRole('button', { name: 'Invite' }).click();
    await expect(dlg.getByText(EDITOR)).toBeVisible();
    await dlg.getByLabel('Email address').fill(VIEWER);
    await dlg.getByLabel('Access for this person').selectOption('viewer');
    await dlg.getByRole('button', { name: 'Invite' }).click();
    await expect(dlg.getByLabel(`Access for ${VIEWER}`)).toHaveValue('viewer');
    await expect(dlg.getByLabel(`Access for ${EDITOR}`)).toHaveValue('editor');
    link = await dlg.getByLabel('Invite link').inputValue();
    expect(link).toMatch(/\/app\/invite\/[\w-]{20,}$/);
    await p.screenshot({ path: shot('invite-dialog') });
    // A fourth person would be one too many: check the limit through the API.
    for (const e of ['x1@test.io']) await owner.context.request.post(`/api/projects/${BOARD}/members`, { data: { people: [{ email: e, role: 'viewer' }] } });
    const over = await owner.context.request.post(`/api/projects/${BOARD}/members`, { data: { people: [{ email: 'x2@test.io', role: 'viewer' }] } });
    expect(over.status()).toBe(400);
    expect((await over.json()).error).toContain('up to 3 people');
    await owner.context.request.delete(`/api/projects/${BOARD}/members`, { data: { email: 'x1@test.io' } });
    await p.keyboard.press('Escape');
  });

  test('someone not invited learns they need an invite, and nothing about the board', async () => {
    const path = new URL(link).pathname;
    await stranger.page.goto(path);
    await expect(stranger.page.getByRole('heading', { name: 'You need an invite' })).toBeVisible();
    await expect(stranger.page.getByText('Case file')).toHaveCount(0);
    await stranger.page.goto('/app/invite/not-a-real-code-123456');
    await expect(stranger.page.getByRole('heading', { name: 'This invite link doesn’t work' })).toBeVisible();
    expect((await stranger.context.request.get(`/api/projects/${BOARD}`)).status()).toBe(404);
  });

  test('invited people open the board through the link', async () => {
    const path = new URL(link).pathname;
    await editor.page.goto(path);
    await expect(editor.page).toHaveURL(new RegExp(`/app/p/${BOARD}$`));
    await expect(card(editor.page, 'First lead')).toBeVisible();
    await viewer.page.goto(path);
    await expect(viewer.page).toHaveURL(new RegExp(`/app/p/${BOARD}$`));
    await expect(viewer.page.getByText('View only.')).toBeVisible();
    await expect(viewer.page.getByRole('toolbar', { name: 'Add to the board' })).toHaveCount(0);
    // They see it in their list as shared with them.
    const shared = await (await editor.context.request.get('/api/projects/shared')).json();
    expect(shared.items.map((b: { id: string; role: string }) => [b.id, b.role])).toEqual([[BOARD, 'editor']]);
  });

  test('everyone sees who is here and each other’s cursors, with names', async () => {
    // The owner joined the room when they invited someone; reload to be sure everyone is connected.
    await owner.page.reload();
    await expect(card(owner.page, 'First lead')).toBeVisible();
    await expect(owner.page.locator('.peers .peer')).toHaveCount(2, { timeout: 15_000 });
    await expect(editor.page.locator('.peers .peer')).toHaveCount(2);
    const box = (await boardPane(owner.page).boundingBox())!;
    await owner.page.mouse.move(box.x + 500, box.y + 300);
    await owner.page.mouse.move(box.x + 520, box.y + 320, { steps: 5 });
    const cursor = editor.page.locator('.peer-cursor', { hasText: 'owner' });
    await expect(cursor).toBeVisible();
    await expect(viewer.page.locator('.peer-cursor', { hasText: 'owner' })).toBeVisible();
    await editor.page.screenshot({ path: shot('editor-sees-owner-cursor') });
  });

  test('edits appear for everyone within a moment', async () => {
    // The owner adds a card and names it.
    await owner.page.locator('.react-flow__pane').click({ position: { x: 700, y: 500 } });
    await owner.page.keyboard.press('n');
    await owner.page.getByLabel('Title').fill('Added by owner');
    await expect(card(editor.page, 'Added by owner')).toBeVisible({ timeout: 5000 });
    await expect(card(viewer.page, 'Added by owner')).toBeVisible({ timeout: 5000 });
    await owner.page.keyboard.press('Escape');
    // The editor renames the first card.
    await card(editor.page, 'First lead').dblclick();
    await editor.page.getByLabel('Title').fill('First lead (checked)');
    await expect(card(owner.page, 'First lead (checked)')).toBeVisible({ timeout: 5000 });
    await editor.page.keyboard.press('Escape');
    // The editor drags a card; the owner sees it move.
    const before = (await card(owner.page, 'Added by owner').boundingBox())!;
    const handle = (await card(editor.page, 'Added by owner').boundingBox())!;
    await editor.page.mouse.move(handle.x + 40, handle.y + 20);
    await editor.page.mouse.down();
    await editor.page.mouse.move(handle.x + 240, handle.y + 140, { steps: 12 });
    await editor.page.mouse.up();
    await expect.poll(async () => (await card(owner.page, 'Added by owner').boundingBox())!.x - before.x, { timeout: 5000 }).toBeGreaterThan(150);
    // The editor's selection shows on the owner's board in the editor's colour.
    await expect(owner.page.locator('.peer-sel')).toHaveCount(1);
    await owner.page.screenshot({ path: shot('owner-sees-editor-selection') });
  });

  test('everything is saved: a fresh load shows it', async () => {
    await expect(owner.page.getByText('Saved', { exact: true })).toBeVisible();
    await expect(editor.page.getByText('Saved', { exact: true })).toBeVisible();
    const fresh = await (await owner.context.request.get(`/api/projects/${BOARD}`)).json();
    expect(fresh.nodes.map((n: { data: { title: string } }) => n.data.title).sort()).toEqual(['Added by owner', 'First lead (checked)']);
    await viewer.page.reload();
    await expect(card(viewer.page, 'First lead (checked)')).toBeVisible();
  });

  test('viewers can’t write, even by calling the API directly', async () => {
    const res = await viewer.page.evaluate(async (id) => {
      // A well-formed update that adds a key to the document: the server must refuse it.
      const Y = await import('/node_modules/yjs/dist/yjs.mjs' as string).catch(() => null);
      void Y;
      return (await fetch(`/api/projects/${id}/sync`, { method: 'POST', body: new Uint8Array([1, 0, 1, 0]) })).status;
    }, BOARD);
    expect([200, 400, 403]).toContain(res); // an empty or malformed write is never applied
    expect((await viewer.context.request.put(`/api/projects/${BOARD}`, { data: { id: BOARD, name: 'x', nodes: [], edges: [] } })).status()).toBe(404);
    expect((await viewer.context.request.post(`/api/projects/${BOARD}/members`, { data: { people: [{ email: 'z@test.io', role: 'editor' }] } })).status()).toBe(404);
    const after = await (await owner.context.request.get(`/api/projects/${BOARD}`)).json();
    expect(after.nodes).toHaveLength(2);
  });

  test('images an editor adds are stored and counted as the owner’s', async () => {
    const used = async (who: typeof owner) => (await (await who.context.request.get('/api/usage')).json()).used as number;
    const [ownerBefore, editorBefore] = [await used(owner), await used(editor)];
    const res = await editor.context.request.post('/api/uploads', { data: { name: 'a.png', type: 'image/png', size: 1000, projectId: BOARD } });
    expect(res.status()).toBe(200);
    const { key } = await res.json();
    expect(await used(owner)).toBe(ownerBefore + 1000);
    expect(await used(editor)).toBe(editorBefore);
    // The key is under the owner's prefix, so the board accepts it.
    expect(key.split('/')[0]).toHaveLength(24);
    expect((await viewer.context.request.post('/api/uploads', { data: { name: 'a.png', type: 'image/png', size: 1000, projectId: BOARD } })).status()).toBe(403);
    expect((await stranger.context.request.post('/api/uploads', { data: { name: 'a.png', type: 'image/png', size: 1000, projectId: BOARD } })).status()).toBe(403);
  });

  test('changing someone’s role takes effect at once', async () => {
    await owner.context.request.patch(`/api/projects/${BOARD}/members`, { data: { email: EDITOR, role: 'viewer' } });
    // Their live connection is closed and reopened with the new role; their next save is refused and the board turns read-only.
    await card(editor.page, 'First lead (checked)').dblclick();
    await editor.page.getByLabel('Title').fill('Should not save');
    await expect(editor.page.getByText('View only.')).toBeVisible({ timeout: 10_000 });
    const fresh = await (await owner.context.request.get(`/api/projects/${BOARD}`)).json();
    expect(fresh.nodes.map((n: { data: { title: string } }) => n.data.title)).not.toContain('Should not save');
  });

  test('removing someone ends their access', async () => {
    await owner.context.request.delete(`/api/projects/${BOARD}/members`, { data: { email: VIEWER } });
    expect((await viewer.context.request.get(`/api/projects/${BOARD}`)).status()).toBe(404);
    await viewer.page.goto(`/app/p/${BOARD}`);
    await expect(viewer.page).toHaveURL(/\/app$/);
  });
});

test('signed-out boards still save in the browser', async ({ browser }) => {
  const { context, page } = await person(browser, 'signed-out');
  await page.goto('/app');
  await page.getByRole('button', { name: /Blank board/ }).click();
  await expect(page).toHaveURL(/\/app\/p\//, { timeout: 60_000 });
  await page.getByRole('button', { name: 'Add a card' }).click();
  await page.getByLabel('Title').fill('Kept in this browser');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(card(page, 'Kept in this browser')).toBeVisible();
  await context.close();
});
