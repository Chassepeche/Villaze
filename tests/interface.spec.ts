import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
const output = 'docs/interface-v043';
mkdirSync(output, { recursive: true });

for (const [width, height] of [[1366, 768], [1920, 1080], [2560, 1440]]) {
  test(`interface nocturne ${width}x${height} : caméra, police et composants`, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width, height });
    const errors: string[] = [], fonts: string[] = [], external: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (/^https?:/.test(r.url()) && new URL(r.url()).hostname !== '127.0.0.1') external.push(r.url()); });
    page.on('response', r => { if (/\.woff2/.test(r.url()) && r.status() === 200) fonts.push(r.url()); });
    let start!: () => void;
    const loading = new Promise<void>(resolve => { start = resolve; });
    await page.route('**/src/main.ts*', async route => {
      await loading;
      const response = await route.fetch();
      await route.fulfill({ response, body: 'import { initialState as interfaceInitial } from "/src/game/model.ts";\n' + (await response.text()).replace('loaded.state ?? void 0', 'loaded.state ?? interfaceInitial(17)') + '\nwindow.uiScene=scene; window.uiRefresh=refresh;\n' });
    });
    await page.goto('/', { waitUntil: 'commit' });
    await expect(page.locator('body')).toBeAttached();
    expect(await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(9, 23, 41)');
    await page.screenshot({ path: `${output}/${width}x${height}-loading.png` });
    start();
    await page.waitForFunction(() => (window as any).uiScene?.assets?.terrainData && (window as any).uiScene.buildingKey !== '');
    const palette = await page.evaluate(async () => {
      await document.fonts.load('400 16px "Pixelify Sans"', 'É À è é ù ç œ Œ');
      await document.fonts.load('600 18px "Pixelify Sans"', 'Blé Réinitialiser');
      await document.fonts.load('700 28px "Pixelify Sans"', 'Villaze');
      await document.fonts.ready;
      const s = (window as any).uiScene;
      return { backgrounds: ['html', 'body', '#game', 'canvas'].map(sel => getComputedStyle(document.querySelector(sel)!).backgroundColor),
        loaded: document.fonts.check('400 16px "Pixelify Sans"', 'É À è é ù ç œ Œ') && document.fonts.check('700 28px "Pixelify Sans"'),
        family: getComputedStyle(document.querySelector('h1')!).fontFamily,
        camera: s.cameras.main.backgroundColor.rgba,
      };
    });
    expect(palette.backgrounds).toEqual(Array(4).fill('rgb(9, 23, 41)'));
    expect(palette.camera).toBe('rgba(9,23,41,1)');
    expect(palette.loaded).toBe(true); expect(palette.family).toContain('Pixelify Sans'); expect(fonts.length).toBeGreaterThan(0);
    expect(external).toEqual([]);
    await expect(page.getByLabel('Afficher le quadrillage')).not.toBeChecked();
    await page.mouse.move(10, 10);
    await page.screenshot({ path: `${output}/${width}x${height}-default.png` });
    // Actual wheel path, with the original 0.2–3 zoom limits.
    const canvas = (await page.locator('canvas').boundingBox())!;
    await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
    await page.mouse.wheel(0, 100000);
    await expect.poll(() => page.evaluate(() => (window as any).uiScene.cameras.main.zoom)).toBeCloseTo(.2, 3);
    await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(150); await page.keyboard.up('ArrowLeft');
    const minimum = await page.evaluate(() => {
      const c = (window as any).uiScene.cameras.main; c.preRender();
      return { zoom: c.zoom, x: c.midPoint.x, y: c.midPoint.y, width: c.worldView.width, height: c.worldView.height };
    });
    expect(minimum.x).toBeCloseTo(1600, 2); expect(minimum.y).toBeCloseTo(1600, 2);
    await page.mouse.move(10, 10);
    await page.screenshot({ path: `${output}/${width}x${height}-minimum.png` });
    // Resize while fully zoomed out: both axes remain centred.
    await page.setViewportSize({ width: width - 100, height: height - 20 });
    await page.waitForTimeout(400);
    const resizedCenter = await page.evaluate(() => { const c = (window as any).uiScene.cameras.main; c.preRender(); return [c.midPoint.x, c.midPoint.y]; });
    for (const axis of resizedCenter) expect(axis).toBeCloseTo(1600, 8);
    await page.setViewportSize({ width, height }); await page.waitForTimeout(400);
    const mixed = await page.evaluate(() => {
      const s = (window as any).uiScene, c = s.cameras.main;
      const zoom = (c.width + c.height) / (2 * 3200);
      s.targetZoom = zoom; s.zoomAnchor = null; c.setZoom(zoom); s.constrainCamera(); c.centerOn(1600, 1900); s.constrainCamera();
      return { x: c.midPoint.x, y: c.midPoint.y };
    });
    expect(mixed.x).toBeCloseTo(1600); expect(mixed.y).toBeCloseTo(1900);
    await page.screenshot({ path: `${output}/${width}x${height}-one-axis.png` });
    await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
    await page.mouse.wheel(0, -100000);
    await expect.poll(() => page.evaluate(() => (window as any).uiScene.cameras.main.zoom)).toBeCloseTo(3, 3);
    await page.evaluate(() => { const s = (window as any).uiScene; s.cameras.main.centerOn(20 * 32, 20 * 32); s.constrainCamera(); });
    await page.mouse.move(10, 10);
    await page.screenshot({ path: `${output}/${width}x${height}-maximum.png` });
    // Pushing a camera far outside the world must keep the entire viewport in bounds.
    const extreme = await page.evaluate(() => {
      const s = (window as any).uiScene, c = s.cameras.main; c.setScroll(-1e7, 1e7); s.constrainCamera();
      const a = c.getWorldPoint(0, 0), b = c.getWorldPoint(c.width, c.height);
      return { x: a.x, y: a.y, right: b.x, bottom: b.y };
    });
    expect(extreme.x).toBeGreaterThanOrEqual(-.001); expect(extreme.y).toBeGreaterThanOrEqual(-.001);
    expect(extreme.right).toBeLessThanOrEqual(3200.001); expect(extreme.bottom).toBeLessThanOrEqual(3200.001);
    // Tool costs distinguish availability without changing construction mechanics.
    await page.getByRole('button', { name: 'Foreuse · 100 or + 20 fer' }).click();
    await expect(page.locator('[data-build="drill"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-build="drill"]')).toHaveAttribute('data-affordable', 'false');
    await page.mouse.move(10, 10);
    await page.screenshot({ path: `${output}/${width}x${height}-construction.png` });
    await page.getByRole('button', { name: 'Annuler (Échap)' }).click();
    const warehouse = await page.evaluate(() => {
      const s = (window as any).uiScene, sim = s.simulation;
      const error = sim.build('warehouse', 26, 22); s.hooks.select(sim.state.buildings.at(-1).id); return error;
    });
    expect(warehouse).toBeNull();
    await page.locator('#minimum-food').scrollIntoViewIfNeeded();
    await page.mouse.move(10, 10);
    await page.screenshot({ path: `${output}/${width}x${height}-warehouse.png` });
    const field = await page.evaluate(() => {
      const s = (window as any).uiScene, sim = s.simulation;
      const error = sim.build('field', 23, 19); s.hooks.select(sim.state.buildings.at(-1).id); return error;
    });
    expect(field).toBeNull();
    await page.locator('#destination-list summary').click();
    await page.locator('#destination').scrollIntoViewIfNeeded();
    await page.mouse.move(10, 10);
    await page.screenshot({ path: `${output}/${width}x${height}-destinations.png` });
    const hud = await page.evaluate(() => {
      const s = (window as any).uiScene, nodes = [...document.querySelectorAll('#resources > span')];
      const rects = () => nodes.map(n => { const r = n.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });
      const before = rects();
      s.simulation.state.gold = 1000000000; s.simulation.rates.record('gold', 6); s.simulation.rates.record('wheat', -6);
      (window as any).uiRefresh();
      return { before, after: rects(), sameNodes: nodes.every((n, i) => n === document.querySelectorAll('#resources > span')[i]) };
    });
    expect(hud.before).toEqual(hud.after); expect(hud.sameNodes).toBe(true);
    await expect(page.locator('[data-resource="gold"] small')).toHaveAttribute('data-trend', 'positive');
    await expect(page.locator('[data-resource="wheat"] small')).toHaveAttribute('data-trend', 'negative');
    await page.locator('[data-resource="wheat"]').focus();
    await expect(page.getByRole('tooltip')).toBeVisible();
    await expect(page.getByRole('tooltip')).toContainText('Consommation');
    await page.screenshot({ path: `${output}/${width}x${height}-tooltip.png` });
    await page.getByRole('button', { name: 'Réinitialiser', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Conserver la partie' })).toBeFocused();
    await page.screenshot({ path: `${output}/${width}x${height}-confirmation.png` });
    await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Réinitialiser', exact: true })).toBeFocused();
    const overflow = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll<HTMLElement>('header, #resources, aside, button, .resource, .population')];
      return nodes.filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.id || n.outerHTML.slice(0, 100));
    });
    expect(overflow).toEqual([]);
    expect(errors).toEqual([]);
    writeFileSync(`${output}/${width}x${height}-checks.json`, JSON.stringify({ width, height, palette, fontFiles: fonts, minimum, extreme, stableHud: hud.sameNodes, overflow, errors }, null, 2) + '\n');
  });
}
