import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { solidPng } from './helpers/png';
const output = 'docs/house-variations';
mkdirSync(output, { recursive: true });
async function start(page: Page) {
  await page.route('**/src/main.ts*', async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace('loaded.state ?? void 0', 'loaded.state ?? houseInitial(17)');
    await route.fulfill({ response, body: 'import { initialState as houseInitial } from "/src/game/model.ts";\n' + body + '\nwindow.houseScene=scene;\n' });
  });
  await page.goto('/'); await ready(page);
  await page.evaluate(() => document.fonts.ready);
}
async function ready(page: Page) {
  await page.waitForFunction(() => (window as any).houseScene?.sys?.isActive() && (window as any).houseScene.buildingKey !== '');
}
async function view(page: Page, zoom: number, x: number, y: number) {
  await page.evaluate(({ zoom, x, y }) => {
    const s = (window as any).houseScene;
    s.targetZoom = zoom; s.zoomAnchor = null; s.cameras.main.setZoom(zoom); s.constrainCamera(); s.cameras.main.centerOn(x * 32, y * 32); s.constrainCamera();
  }, { zoom, x, y });
  await page.waitForTimeout(100);
}
async function appearances(page: Page) {
  return page.evaluate(() => {
    const s = (window as any).houseScene;
    return s.simulation.state.buildings.filter((b: any) => b.type === 'house').map((b: any) => {
      const image = s.assets.buildingImages.get(b.id);
      return { id: b.id, variant: b.houseVariant, texture: image?.texture.key, nearest: image?.texture.source[0].scaleMode, width: image?.displayWidth, height: image?.displayHeight };
    });
  });
}

test('16 maisons côte à côte : construction, choix équiprobable, zoom, sauvegarde et migration', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 1600, height: 1000 });
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await start(page);
  const result = await page.evaluate(() => {
    const s = (window as any).houseScene, sim = s.simulation;
    sim.state.gold = 10000;
    const deposits = JSON.stringify(sim.state.deposits), available = s.assets.validHouseVariants;
    // Controlled fixture exhausts the first 16 equally sized random intervals.
    const original = crypto.getRandomValues; let draw = 0;
    const failures: string[] = [];
    try {
      crypto.getRandomValues = ((array: Uint32Array) => { array[0] = draw++; return array; }) as any;
      for (let i = 0; i < 16; i++) {
        const error = sim.build('house', 40 + (i % 4) * 3, 40 + Math.floor(i / 4) * 3);
        if (error) failures.push(error);
      }
    } finally { crypto.getRandomValues = original; }
    s.hooks.select(sim.state.buildings.find((b: any) => b.type === 'house').id);
    return { available, draws: draw, failures, gold: sim.state.gold, capacity: sim.capacity, sameDeposits: JSON.stringify(sim.state.deposits) === deposits };
  });
  expect(result.available.length).toBeGreaterThanOrEqual(16); expect(result.failures).toEqual([]);
  expect(result.draws).toBe(16); expect(result.gold).toBe(9360); expect(result.capacity).toBe(66); expect(result.sameDeposits).toBe(true);
  await expect.poll(async () => (await appearances(page)).filter((a: any) => a.texture).length).toBe(16);
  const before = await appearances(page);
  expect(before.map((a: any) => a.variant)).toEqual(result.available.slice(0, 16));
  expect(before.every((a: any) => a.nearest === 1 && a.width === 64 && a.height === 64)).toBe(true);
  for (const zoom of [1, 2, 3]) {
    await view(page, zoom, 45.5, 45.5);
    await page.mouse.move(10, 10);
    await page.screenshot({ path: `${output}/gallery-zoom-${zoom}.png` });
    expect(await appearances(page)).toEqual(before);
  }
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(200); await page.keyboard.up('ArrowRight');
  expect(await appearances(page)).toEqual(before);
  await page.reload(); await ready(page);
  expect(await appearances(page)).toEqual(before);
  await view(page, 2, 45.5, 45.5);
  await page.screenshot({ path: `${output}/gallery-reloaded.png` });
  // Simulate an actual old save in memory too: pagehide must persist the old data.
  await page.evaluate(() => {
    const state = (window as any).houseScene.simulation.state;
    for (const b of state.buildings) if (b.type === 'house') delete b.houseVariant;
    localStorage.setItem('villaze-v01', JSON.stringify(state));
  });
  await page.reload(); await ready(page);
  const migrated = await appearances(page);
  expect(migrated.every((a: any) => result.available.includes(a.variant) && a.texture)).toBe(true);
  expect(new Set(migrated.map((a: any) => a.variant)).size).toBeGreaterThan(1);
  await view(page, 2, 45.5, 45.5);
  await page.screenshot({ path: `${output}/gallery-migrated.png` });
  await page.reload(); await ready(page); expect(await appearances(page)).toEqual(migrated);
  expect(errors).toEqual([]);
});

for (const missing of ['variant', 'base', 'all'] as const) test(`maison : repli ${missing}, sans réécriture de la variante sauvegardée`, async ({ page }) => {
  test.setTimeout(90000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.route(/\/assets\/buildings\/house(?:-\d+)?\.png$/, async route => {
    const name = new URL(route.request().url()).pathname.split('/').at(-1);
    if (missing === 'all' || name === 'house-7.png' || missing === 'base' && name === 'house.png') {
      await route.fulfill({ status: 404, body: 'missing fixture' }); return;
    }
    if (name === 'house-5.png') { await route.fulfill({ contentType: 'image/png', body: solidPng(32, 32, [30, 50, 70, 255]) }); return; }
    await route.continue();
  });
  await start(page);
  await page.evaluate(() => {
    const sim = (window as any).houseScene.simulation;
    sim.build('house', 15, 22); sim.state.buildings.at(-1).houseVariant = 'house-7.png';
  });
  await page.reload(); await ready(page);
  const [house] = await appearances(page);
  expect(house.variant).toBe('house-7.png');
  const available = await page.evaluate(() => (window as any).houseScene.assets.validHouseVariants);
  expect(available).not.toContain('house-7.png'); expect(available).not.toContain('house-5.png');
  expect(house.texture).toBe(missing === 'all' ? undefined : missing === 'base' ? 'villaze:house-variant:house-1.png' : 'villaze:house');
  await view(page, 2, 18, 22);
  await page.screenshot({ path: `${output}/fallback-${missing}.png` });
  expect(errors).toEqual([]);
});

test('une future house-16.png est découverte, sélectionnée et restaurée sans changer le catalogue', async ({ page }) => {
  await page.route('**/src/game/asset-renderer.ts*', async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/const files = [\s\S]*?;\n/, match => match + 'files.add("/assets/buildings/house-16.png");\n');
    await route.fulfill({ response, body });
  });
  await page.route('**/assets/buildings/house-16.png', route => route.fulfill({ contentType: 'image/png', body: solidPng(64, 64, [30, 60, 90, 255]) }));
  await start(page);
  const error = await page.evaluate(() => {
    const sim = (window as any).houseScene.simulation, original = crypto.getRandomValues;
    try {
      crypto.getRandomValues = ((a: Uint32Array) => { a[0] = 16; return a; }) as any;
      return sim.build('house', 15, 22);
    } finally { crypto.getRandomValues = original; }
  });
  expect(error).toBeNull();
  await page.reload(); await ready(page);
  expect((await appearances(page))[0]).toMatchObject({ variant: 'house-16.png', texture: 'villaze:house-variant:house-16.png', nearest: 1 });
});
