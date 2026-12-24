import { test, expect, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
// Preserve the archived V0.4.2 release captures during future UI validations.
const output = 'test-results/terrain-v042';
mkdirSync(output, { recursive: true });

async function view(page: Page, zoom: number, x: number, y: number) {
  await page.evaluate(({ zoom, x, y }) => {
    const s = (window as any).terrainScene;
    s.targetZoom = zoom; s.zoomAnchor = null;
    s.cameras.main.setZoom(zoom).centerOn(x * 32, y * 32); s.cameras.main.preRender();
  }, { zoom, x, y });
  await page.waitForTimeout(100);
}
for (const seed of [17, 2026, 4294967295]) test(`prairie réelle seed ${seed} : captures, cache et recharge`, async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.route('**/src/main.ts*', async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace('loaded.state ?? void 0', `loaded.state ?? terrainInitial(${seed})`);
    await route.fulfill({ response, body: 'import { initialState as terrainInitial } from "/src/game/model.ts";\n' + body + '\nwindow.terrainScene = scene;\n' });
  });
  await page.goto('/');
  await page.waitForFunction(() => (window as any).terrainScene?.assets?.terrainData && (window as any).terrainScene.buildingKey !== '');
  await expect(page.getByLabel('Afficher le quadrillage')).not.toBeChecked();
  const initial = await page.evaluate(() => {
    const s = (window as any).terrainScene, a = s.assets;
    return { data: a.terrainData, chunks: a.terrainChunks.length, ms: a.terrainBuildMs, seed: s.simulation.state.seed, deposits: s.simulation.state.deposits };
  });
  expect(initial.seed).toBe(seed); expect(initial.chunks).toBe(16);
  expect(new Set(initial.data.flat()).size).toBe(8);
  // Fit every tile into the canvas (overview only may use < minimum interactive zoom).
  const fit = await page.evaluate(() => { const c = (window as any).terrainScene.cameras.main; return Math.min(c.width, c.height) / 3200; });
  await view(page, fit, 50, 50);
  await page.screenshot({ path: `${output}/seed-${seed}-overview.png` });
  for (const zoom of [.5, 1, 2, 3]) {
    await view(page, zoom, 20, 20);
    await page.screenshot({ path: `${output}/seed-${seed}-zoom-${zoom}.png` });
  }
  const transition = await page.evaluate(() => {
    const d = (window as any).terrainScene.assets.terrainData;
    for (let y = 10; y < 90; y++) for (let x = 10; x < 90; x++) if (d[y][x] === 2 && d[y][x+1] !== 2) return { x, y };
    return { x: 50, y: 50 };
  });
  await view(page, 2, transition.x + 1, transition.y + .5);
  await page.screenshot({ path: `${output}/seed-${seed}-transition.png` });
  // Exercise an actual chunk corner at fractional camera coordinates at every zoom.
  for (const zoom of [.5, 1, 2, 3]) {
    await view(page, zoom, 32.013, 32.027);
    await page.screenshot({ path: `${output}/seed-${seed}-chunk-${zoom}.png` });
  }
  const construction = await page.evaluate(() => {
    const s = (window as any).terrainScene, sim = s.simulation;
    sim.state.gold = 2000; sim.state.iron = 500;
    const messages = [sim.build('house', 15, 22), sim.build('field', 23, 19), sim.build('warehouse', 26, 22)];
    messages.push(sim.buildConveyors(Array.from({ length: 10 }, (_, i) => ({ x: 18 + i, y: 26 })), 0));
    messages.push(sim.build('inserter', 24, 25, 1));
    return messages;
  });
  expect(construction).toEqual([null, null, null, null, null]);
  await view(page, 1, 22, 23);
  await page.screenshot({ path: `${output}/seed-${seed}-buildings-conveyors.png` });
  const counts = Array(8).fill(0); initial.data.flat().forEach((id: number) => counts[id]++);
  const stats = await page.evaluate(() => {
    const s = (window as any).terrainScene;
    return { objects: s.children.length, chunks: s.assets.terrainChunks.length, ms: s.assets.terrainBuildMs };
  });
  const intervals = await page.evaluate(() => new Promise<number[]>(resolve => {
    const samples: number[] = []; let last = performance.now();
    const frame = () => { const now = performance.now(); samples.push(now-last); last=now; if (samples.length < 60) requestAnimationFrame(frame); else resolve(samples); }; requestAnimationFrame(frame);
  }));
  intervals.sort((a,b) => a-b);
  writeFileSync(`${output}/seed-${seed}-metrics.json`, JSON.stringify({ seed, counts, ...stats, frameMedianMs: intervals[30], frameP95Ms: intervals[57] }, null, 2)+'\n');
  expect(await page.evaluate(() => (window as any).terrainScene.assets.terrainData)).toEqual(initial.data);
  expect(stats.ms).toBe(initial.ms); // No regeneration while zooming, panning or building.
  await page.evaluate(() => localStorage.setItem('villaze-v01', JSON.stringify((window as any).terrainScene.simulation.state)));
  await page.reload();
  await page.waitForFunction(() => (window as any).terrainScene?.assets?.terrainData);
  expect(await page.evaluate(() => (window as any).terrainScene.assets.terrainData)).toEqual(initial.data);
  expect(await page.evaluate(() => (window as any).terrainScene.simulation.state.deposits)).toEqual(initial.deposits);
  expect(errors).toEqual([]);
});
