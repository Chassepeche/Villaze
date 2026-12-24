import { test, expect, type Page } from '@playwright/test';
const readSave = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('villaze-v01')!));
async function tile(page: Page, x: number, y: number) {
  const box = (await page.locator('canvas').boundingBox())!;
  // Initial camera is centred on tile (20, 20).
  await page.mouse.click(box.x + box.width / 2 + (x - 20) * 32 + 16, box.y + box.height / 2 + (y - 20) * 32 + 16);
}
test.beforeEach(async ({ page }, info) => {
  if (info.title.startsWith('V0.3')) { await page.addInitScript(() => { Math.random = () => 1 / 0x100000000; }); return; }
  await page.addInitScript(() => {
    if (sessionStorage.getItem('legacy-fixture')) return;
    sessionStorage.setItem('legacy-fixture', '1');
    localStorage.setItem('villaze-v01', JSON.stringify({
      version: 2, gold: 100, wheat: 40, iron: 0, nextId: 4, autoBirth: false, birthClock: 0, foodClock: 0, taxClock: 0,
      buildings: [{ id: 1, type: 'hall', x: 18, y: 18 }],
      deposits: [{id:-1,type:'deposit',x:24,y:23},{id:-2,type:'deposit',x:10,y:12},{id:-3,type:'deposit',x:33,y:6}],
      villagers: [2,3].map((id, i) => ({ id, x:18+i,y:21,fieldId:null,phase:'idle',path:[],work:0,cargo:0,cargoType:'wheat',idle:i }))
    }));
  });
});
test('boucle agricole jouable, restauration et confirmation de réinitialisation', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/'); await expect(page.locator('canvas')).toBeVisible();
  await expect(page.locator('#resources')).toContainText('Humains : 2 / 2');
  await page.getByRole('button', { name: 'Champ de blé · 25 or' }).click();
  await tile(page, 18, 18); await expect(page.getByRole('status')).toContainText('occupe déjà');
  await tile(page, 23, 19); await expect(page.getByRole('status')).toContainText('construit');
  await expect(page.locator('#resources')).toContainText('Or : 75');
  await page.getByRole('button', { name: 'Annuler (Échap)' }).click();
  await tile(page, 23, 19);
  await page.getByRole('button', { name: 'Affecter un villageois', exact: true }).click();
  await page.getByRole('button', { name: 'Affecter un villageois', exact: true }).click();
  await expect(page.locator('#selection')).toContainText('Travailleurs : 2 / 2');
  await expect.poll(async () => (await readSave(page))?.wheat, { timeout: 20000 }).toBeGreaterThan(40);
  await page.getByRole('button', { name: 'Maison · 40 or' }).click(); await tile(page, 15, 22);
  await expect(page.locator('#resources')).toContainText('Humains : 2 / 6');
  await page.getByRole('button', { name: 'Annuler (Échap)' }).click(); await tile(page, 19, 19);
  await page.getByLabel('Accueil automatique (60 s)').check();
  await page.getByRole('button', { name: 'Accueillir · 12 blé' }).click();
  await expect(page.locator('#resources')).toContainText('Humains : 3 / 6');
  const saved = await readSave(page);
  await page.reload(); await expect(page.locator('canvas')).toBeVisible();
  await expect(page.getByLabel('Accueil automatique (60 s)')).toBeChecked();
  await expect(page.locator('#resources')).toContainText('Humains : 3 / 6');
  expect((await readSave(page)).buildings).toEqual(saved.buildings);
  await page.getByRole('button', { name: 'Réinitialiser', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Conserver la partie' }).click();
  await expect(page.locator('#resources')).toContainText('Humains : 3 / 6');
  await page.screenshot({ path: 'test-results/villaze.png' });
  await page.getByRole('button', { name: 'Réinitialiser', exact: true }).click();
  await page.getByRole('button', { name: 'Réinitialiser la partie', exact: true }).click();
  await expect(page.locator('#resources')).toContainText('Or : 200');
  await expect(page.locator('#resources')).toContainText('Humains : 0 / 2');
  expect(errors).toEqual([]);
});
test('pause masquée et absence de rattrapage au retour', async ({ page }) => {
  await page.goto('/'); await expect(page.locator('canvas')).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const before = await readSave(page); await page.waitForTimeout(1600);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  expect(await readSave(page)).toEqual(before);
  const resumedAt = await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
    return performance.now();
  });
  await page.waitForTimeout(300);
  await page.getByLabel('Accueil automatique (60 s)').check();
  const after = await readSave(page);
  const visibleSeconds = await page.evaluate(start => (performance.now() - start) / 1000, resumedAt);
  expect(after.taxClock - before.taxClock).toBeLessThan(visibleSeconds + 0.2);
});
test('caméra au clavier, sauvegarde endommagée et stockage indisponible', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('villaze-v01', '{invalide'); });
  await page.goto('/'); await expect(page.getByRole('status')).toContainText('endommagée');
  await expect(page.locator('canvas')).toBeVisible();
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(350); await page.keyboard.up('ArrowRight');
  await page.screenshot({ path: 'test-results/camera.png' });
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('denied'); } }); });
  await page.reload(); await expect(page.getByRole('status')).toContainText('LocalStorage indisponible');
  await page.getByLabel('Accueil automatique (60 s)').check();
  await expect(page.locator('#storage-warning')).toContainText('Sauvegarde impossible'); expect(errors).toEqual([]);
});

test('V0.2 : agriculture, fer manuel, foreuse, transport et rechargement', async ({ page }) => {
  test.setTimeout(120000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.clock.install();
  await page.goto('/'); await expect(page.locator('canvas')).toBeVisible();
  await page.getByRole('button', { name: 'Champ de blé · 25 or' }).click(); await tile(page, 23, 19);
  await page.getByRole('button', { name: 'Annuler (Échap)' }).click(); await tile(page, 23, 19);
  await page.getByRole('button', { name: 'Affecter un villageois', exact: true }).click();
  await page.getByRole('button', { name: 'Affecter un villageois', exact: true }).click();
  await page.getByRole('button', { name: 'Maison · 40 or' }).click(); await tile(page, 15, 22);
  await page.getByRole('button', { name: 'Annuler (Échap)' }).click(); await tile(page, 19, 19);
  await page.getByRole('button', { name: 'Accueillir · 12 blé' }).click();
  await page.getByRole('button', { name: 'Accueillir · 12 blé' }).click();
  await tile(page, 24, 23); await expect(page.locator('#selection')).toContainText('Gisement de fer');
  await page.getByRole('button', { name: 'Affecter un villageois', exact: true }).click();
  await page.clock.fastForward(400000); await page.clock.runFor(200);
  const manual = await readSave(page);
  expect(manual.iron).toBeGreaterThanOrEqual(20);
  expect(manual.gold).toBeGreaterThanOrEqual(100);
  expect(manual.wheat).toBeGreaterThan(0);
  expect(manual.villagers).toHaveLength(4);
  await expect(page.locator('#resources')).toContainText('Affectés : 3');
  await page.getByRole('button', { name: 'Foreuse · 100 or + 20 fer' }).click(); await tile(page, 24, 23);
  await expect(page.getByRole('status')).toContainText('construit');
  await page.getByRole('button', { name: 'Annuler (Échap)' }).click(); await tile(page, 24, 23);
  await expect(page.locator('#selection')).toContainText('Transporteurs : 0');
  await page.getByRole('button', { name: 'Affecter un villageois', exact: true }).click();
  await page.clock.fastForward(10000); await page.clock.runFor(100);
  await page.getByRole('button', { name: 'Affecter un villageois', exact: true }).click();
  const before = await readSave(page);
  await page.clock.fastForward(60000); await page.clock.runFor(200);
  const after = await readSave(page);
  expect(after.iron - before.iron).toBeGreaterThan(15);
  expect(after.buildings.find((b: {type: string}) => b.type === 'drill').stock).toBeLessThanOrEqual(20);
  await page.screenshot({ path: 'test-results/mining.png' });
  await page.reload(); await expect(page.locator('canvas')).toBeVisible();
  await tile(page, 24, 23); await expect(page.locator('#selection')).toContainText('Transporteurs : 2');
  const restored = await readSave(page);
  expect(restored.deposits).toEqual(after.deposits);
  expect(restored.iron).toBeGreaterThanOrEqual(after.iron);
  expect(restored.villagers.filter((v: {fieldId: number | null}) => v.fieldId !== null)).toHaveLength(4);
  expect(errors).toEqual([]);
});

test('V0.1 : migration dans Chromium, activité sélectionnée et détail des flux', async ({ page }) => {
  await page.clock.install();
  await page.route('**/src/main.ts*',async route=>{const response=await route.fetch();await route.fulfill({response,body:await response.text()+'\nwindow.legacyScene=scene;\n'});});
  await page.goto('/'); await expect(page.locator('canvas')).toBeVisible();
  await page.getByLabel('Accueil automatique (60 s)').check();
  const legacy = await readSave(page);
  legacy.version = 1; delete legacy.iron; delete legacy.deposits;
  for (const v of legacy.villagers) delete v.cargoType;
  // Install the V1 fixture before application boot, so the previous scene cannot autosave over it.
  await page.addInitScript(data => localStorage.setItem('villaze-v01', JSON.stringify(data)), legacy);
  await page.reload(); await expect(page.locator('canvas')).toBeVisible();
  await expect(page.locator('#resources')).toContainText('Fer : 0');
  await expect(page.getByRole('status')).not.toContainText('endommagée');
  const flow = page.locator('#resources span').filter({ hasText: 'Blé :' });
  await expect(flow).toHaveAttribute('data-tooltip', /Production.*Consommation.*Bilan net/);
  await page.getByLabel('Accueil automatique (60 s)').uncheck();
  const migrated = await readSave(page);
  expect(migrated.version).toBe(5); expect(migrated.deposits).toHaveLength(5);
  expect(migrated.buildings).toEqual(legacy.buildings);
  const v = migrated.villagers[0];
  await page.clock.pauseAt(await page.evaluate(()=>Date.now()+1000));
  const position=await page.evaluate(id=>{const scene=(window as any).legacyScene,p=scene.workerPosition(scene.simulation.state.villagers.find((w:any)=>w.id===id)),camera=scene.cameras.main;return {x:(p.x+.5)*32-camera.scrollX,y:(p.y+.5)*32-camera.scrollY};},v.id);
  const box=(await page.locator('canvas').boundingBox())!;await page.mouse.click(box.x+position.x,box.y+position.y);
  await expect(page.locator('#selection')).toContainText(`Villageois ${v.id}`);
  await expect(page.locator('#selection')).toContainText('Affectation : aucune');
});

test('V0.3 : robot initial, recrutement agricole et survie du robot à la famine', async ({ page }) => {
  await page.clock.install(); await page.goto('/'); await expect(page.locator('canvas')).toBeVisible();
  await expect(page.locator('#resources')).toContainText('Humains : 0 / 2 · Robots : 1');
  await page.getByRole('button', { name: 'Champ de blé · 25 or' }).click(); await tile(page, 23, 19);
  await page.getByRole('button', { name: 'Annuler (Échap)' }).click(); await tile(page, 23, 19);
  await page.getByRole('button', { name: 'Affecter un villageois', exact: true }).click();
  await page.clock.fastForward(150000); await page.clock.runFor(100);
  const farm = await readSave(page); expect(farm.wheat).toBeGreaterThanOrEqual(12); expect(farm.gold).toBe(175);
  await page.getByRole('button', { name: 'Désaffecter un villageois', exact: true }).click();
  await tile(page, 19, 19); await page.getByRole('button', { name: 'Accueillir · 12 blé' }).click();
  await expect(page.locator('#resources')).toContainText('Humains : 1 / 2 · Robots : 1');
  const recruited = await readSave(page);
  const food = recruited.wheat + recruited.villagers.reduce((n: number, v: {cargo: number; cargoType: string}) => n + (v.cargoType === 'wheat' ? v.cargo : 0), 0);
  await page.clock.fastForward((food + 1) * 30000); await page.clock.runFor(100);
  await expect(page.locator('#famine')).toContainText('Pénurie');
  await page.clock.fastForward(150000); await page.clock.runFor(100);
  const survived = await readSave(page); expect(survived.villagers).toHaveLength(1); expect(survived.villagers[0].kind).toBe('robot');
});

test('V0.3 : construction et sélection après zoom, ancrage sous le curseur', async ({ page }) => {
  await page.goto('/'); await expect(page.locator('canvas')).toBeVisible();
  const box = (await page.locator('canvas').boundingBox())!;
  const anchor = { x: box.x + box.width / 2 + 5.5 * 32, y: box.y + box.height / 2 + 5.5 * 32 };
  await page.mouse.move(anchor.x, anchor.y); await page.mouse.wheel(0, -450); await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'Maison · 40 or' }).click(); await page.mouse.click(anchor.x, anchor.y);
  await expect(page.getByRole('status')).toContainText('construit');
  await page.getByRole('button', { name: 'Annuler (Échap)' }).click(); await page.mouse.click(anchor.x, anchor.y);
  await expect(page.locator('#selection h2')).toHaveText('Maison');
  let saved = await readSave(page); expect(saved.buildings.at(-1)).toMatchObject({ x: 25, y: 25 });
  await page.mouse.move(anchor.x, anchor.y); await page.mouse.wheel(0, 200); await page.waitForTimeout(600);
  await page.mouse.click(anchor.x, anchor.y); await expect(page.locator('#selection h2')).toHaveText('Maison');
  await page.mouse.move(anchor.x, anchor.y); await page.mouse.wheel(0, 10000); await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'Maison · 40 or' }).click();
  // A smaller map is now centred independently on both axes.
  const overview = { x: box.x + (box.width - 640) / 2 + 80.5 * 32 * 0.2, y: box.y + (box.height - 640) / 2 + 80.5 * 32 * 0.2 };
  await page.mouse.click(overview.x, overview.y); await expect(page.getByRole('status')).toContainText('construit');
  saved = await readSave(page); expect(saved.buildings.at(-1)).toMatchObject({ x: 80, y: 80 });
  await page.getByRole('button', { name: 'Annuler (Échap)' }).click(); await page.mouse.click(overview.x, overview.y);
  await expect(page.locator('#selection h2')).toHaveText('Maison');
  await page.screenshot({path:'test-results/zoom.png'});
  const frameTimes = await page.evaluate(() => new Promise<number[]>(resolve => {
    const times: number[] = []; let last = performance.now();
    function frame() { const now = performance.now(); times.push(now-last); last=now; if (times.length < 60) requestAnimationFrame(frame); else resolve(times); }
    requestAnimationFrame(frame);
  }));
  frameTimes.sort((a,b)=>a-b); console.info(`Chromium 100x100: intervalle rAF médian ${frameTimes[30].toFixed(1)}ms, p95 ${frameTimes[57].toFixed(1)}ms`);
});

test('V0.3 : chaîne foreuse, entrepôt, hôtel de ville et restauration', async ({ page }) => {
  test.setTimeout(120000);
  await page.clock.install();
  // Existing developed village: migration also preserves all workers as humans.
  await page.addInitScript(() => {
    if (sessionStorage.getItem('logistics-fixture')) return;
    sessionStorage.setItem('logistics-fixture', '1');
    localStorage.setItem('villaze-v01', JSON.stringify({
      version:2, gold:200, wheat:100, iron:20, nextId:7, autoBirth:false, birthClock:0, foodClock:0,taxClock:0,
      buildings:[{id:1,type:'hall',x:18,y:18},{id:4,type:'house',x:15,y:22},{id:5,type:'field',x:23,y:19}],
      deposits:[{id:-1,type:'deposit',x:24,y:23},{id:-2,type:'deposit',x:10,y:12},{id:-3,type:'deposit',x:33,y:6}],
      villagers:[2,3,6].map((id,i)=>({id,x:18+i,y:21,fieldId:i===0?5:null,phase:i===0?'outbound':'idle',path:[],work:0,cargo:0,cargoType:'wheat',idle:0}))
    }));
  });
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/'); await expect(page.locator('canvas')).toBeVisible();
  await page.getByRole('button', {name:'Foreuse · 100 or + 20 fer'}).click(); await tile(page,24,23);
  await expect(page.getByRole('status')).toContainText('construit');
  await page.getByRole('button', {name:'Entrepôt · 50 or'}).click(); await tile(page,26,22);
  await expect(page.getByRole('status')).toContainText('construit');
  await page.getByRole('button', {name:'Annuler (Échap)'}).click(); await tile(page,24,23);
  await page.getByRole('combobox', {name:'Destination de livraison'}).selectOption({label:'Entrepôt #1 (26, 22)'});
  await page.getByRole('button',{name:'Affecter un villageois',exact:true}).click();
  await page.clock.fastForward(80000); await page.clock.runFor(100);
  const before = await readSave(page);
  const warehouse = before.buildings.find((b: {type:string})=>b.type==='warehouse');
  expect(warehouse.inventory.iron).toBeGreaterThan(0); expect(before.iron).toBe(0);
  await tile(page,26,22); await expect(page.locator('#selection')).toContainText('Stock :');
  await expect(page.locator('#selection')).toContainText('Fer :');
  await page.getByRole('button',{name:'Affecter un villageois',exact:true}).click();
  await page.clock.fastForward(60000); await page.clock.runFor(100);
  const after = await readSave(page); expect(after.iron).toBeGreaterThan(0);
  expect(after.buildings.find((b: {type:string})=>b.type==='warehouse').inventory.iron).toBeLessThanOrEqual(40);
  await page.screenshot({path:'test-results/logistics.png'});
  await page.reload(); await expect(page.locator('canvas')).toBeVisible(); await tile(page,24,23);
  await expect(page.getByRole('combobox',{name:'Destination de livraison'})).toHaveValue(String(warehouse.id));
  await tile(page,26,22); await expect(page.locator('#selection')).toContainText('Transporteurs : 1');
  const saved = await readSave(page); expect(saved.deposits).toEqual(after.deposits); expect(saved.villagers).toHaveLength(3);
  expect(errors).toEqual([]);
});
