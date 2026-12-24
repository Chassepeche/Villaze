import { test, expect, type Page } from '@playwright/test';
async function populate(page: Page, count = 60) {
  await page.addInitScript(count => {
    if (sessionStorage.getItem('qol-fixture')) return;
    sessionStorage.setItem('qol-fixture', '1');
    const fields = Array.from({length: Math.ceil(count / 2)}, (_, i) => ({id:100+i,type:'field',x:22+4*(i%6),y:10+4*Math.floor(i/6)}));
    const houses=Array.from({length:Math.ceil(count/4)},(_,i)=>({id:150+i,type:'house',x:10+3*(i%5),y:30+3*Math.floor(i/5)}));
    localStorage.setItem('villaze-v01', JSON.stringify({
      version:3, seed:1, gold:1000, wheat:100, iron:0, nextId:200, autoBirth:false, birthClock:0, foodClock:0,taxClock:0,
      shortage:false,famineClock:0,deathClock:0,rescueClock:0,lostCargo:{wheat:0,iron:0},
      buildings:[{id:1,type:'hall',x:18,y:18},...fields,...houses],
      deposits:[{id:-1,type:'deposit',x:80,y:80},{id:-2,type:'deposit',x:85,y:85},{id:-3,type:'deposit',x:90,y:90}],
      villagers:Array.from({length:count}, (_,i)=>({id:2+i,kind:'human',x:18,y:21,fieldId:fields[Math.floor(i/2)].id,phase:'outbound',path:[],work:0,cargo:0,cargoType:'wheat',deliveryId:null,problem:null,idle:0}))
    }));
  }, count);
}
async function inspectScene(page: Page) {
  await page.route('**/src/main.ts*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: await response.text() + '\nwindow.qolScene = scene;\n' });
  });
  await page.goto('/'); await expect(page.locator('canvas')).toBeVisible();
  await page.waitForFunction(() => (window as any).qolScene?.sys?.isActive());
  await page.evaluate(() => {
    const scene=(window as any).qolScene, original=scene.sys.sceneUpdate;
    scene.sys.sceneUpdate=function(...args: unknown[]) {
      const start=performance.now(); original.apply(this,args);
      (window as any).qolUpdateTimes?.push(performance.now()-start);
    };
  });
}
test('mesure de fluidité avec 60 travailleurs actifs', async ({page}) => {
  await populate(page); await inspectScene(page);
  await expect(page.locator('#resources')).toContainText('Humains : 60 / 62');
  await page.waitForTimeout(1000);
  const metrics = await page.evaluate(() => new Promise<{median: number; p95: number; updateMedian: number; updateP95: number; interpolatedFrames: number}>(resolve => {
    const intervals: number[] = []; (window as any).qolUpdateTimes=[]; let last=performance.now();
    let previous: {x:number;y:number;drawX:number;drawY:number}|null=null, interpolatedFrames=0;
    function frame() {
      const now=performance.now(); intervals.push(now-last); last=now;
      const scene=(window as any).qolScene, worker=scene.simulation.state.villagers.at(-1), draw=scene.workerPosition(worker);
      if(previous && worker.x===previous.x && worker.y===previous.y && (draw.x!==previous.drawX || draw.y!==previous.drawY)) interpolatedFrames++;
      previous={x:worker.x,y:worker.y,drawX:draw.x,drawY:draw.y};
      if(intervals.length < 120) { requestAnimationFrame(frame); return; }
      const updates = (window as any).qolUpdateTimes as number[];
      intervals.sort((a,b)=>a-b); updates.sort((a,b)=>a-b);
      resolve({median: intervals[60],p95:intervals[114],updateMedian:updates[Math.floor(updates.length/2)],updateP95:updates[Math.floor(updates.length*.95)],interpolatedFrames});
    }
    requestAnimationFrame(frame);
  }));
  console.info('60 travailleurs — intervalles rAF et durée CPU update (ms) :', metrics);
  expect(metrics.updateP95).toBeLessThan(250);
  expect(metrics.interpolatedFrames).toBeGreaterThan(0);
  const errors = await page.evaluate(() => (window as any).qolScene.simulation.state.villagers.filter((v: any) => v.problem !== null).length);
  expect(errors).toBe(0);
});

async function tile(page: Page, x: number, y: number) {
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.click(box.x+box.width/2+(x-20)*32+16, box.y+box.height/2+(y-20)*32+16);
}
test('entrepôts numérotés et quadrillage masqué sauf pendant le placement', async ({page}) => {
  await populate(page, 2); await inspectScene(page);
  for(const [x,y] of [[26,22],[29,22]]) {
    await page.getByRole('button',{name:'Entrepôt · 50 or'}).click(); await tile(page,x,y);
    await expect(page.getByRole('status')).toContainText('construit');
  }
  await page.getByRole('button',{name:'Annuler (Échap)'}).click(); await tile(page,26,22);
  await expect(page.locator('#selection h2')).toHaveText('Entrepôt #1 (26, 22)');
  await tile(page,29,22); await expect(page.locator('#selection h2')).toHaveText('Entrepôt #2 (29, 22)');
  await tile(page,22,10);
  const destination=page.getByRole('combobox',{name:'Destination de livraison'});
  await expect(destination.locator('option')).toHaveText(['Hôtel de ville','Entrepôt #1 (26, 22)','Entrepôt #2 (29, 22)']);
  await destination.selectOption({label:'Entrepôt #2 (29, 22)'}); await destination.focus();
  await expect.poll(()=>page.evaluate(()=>(window as any).qolScene.highlightedWarehouse)).toBe(201);
  await page.screenshot({path:'test-results/warehouse-highlight.png'});
  await page.getByLabel('Afficher le quadrillage').uncheck();
  await expect.poll(()=>page.evaluate(()=>(window as any).qolScene.grid.visible)).toBe(false);
  await page.reload(); await expect(page.locator('canvas')).toBeVisible();
  await expect(page.getByLabel('Afficher le quadrillage')).not.toBeChecked();
  await expect.poll(()=>page.evaluate(()=>(window as any).qolScene.grid.visible)).toBe(false);
  await tile(page,29,22); await expect(page.locator('#selection h2')).toHaveText('Entrepôt #2 (29, 22)');
  await page.getByRole('button',{name:'Maison · 40 or'}).click();
  await expect.poll(()=>page.evaluate(()=>(window as any).qolScene.grid.visible)).toBe(true);
  await expect(page.getByLabel('Afficher le quadrillage')).not.toBeChecked();
  await page.getByRole('button',{name:'Annuler (Échap)'}).click();
  await expect.poll(()=>page.evaluate(()=>(window as any).qolScene.grid.visible)).toBe(false);
});
test('HUD stable sans changement et pause sans interpolation résiduelle', async ({page}) => {
  await populate(page, 2); await inspectScene(page);
  const result = await page.evaluate(() => new Promise<number>(resolve => {
    let mutations=0; const observer=new MutationObserver(records=>mutations+=records.length);
    observer.observe(document.querySelector('#resources')!,{subtree:true,childList:true,attributes:true,characterData:true});
    setTimeout(()=>{observer.disconnect();resolve(mutations);},900);
  }));
  expect(result).toBe(0);
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>true}); document.dispatchEvent(new Event('visibilitychange'));
  });
  const before=await page.evaluate(()=>(window as any).qolScene.simulation.state.foodClock);
  await page.waitForTimeout(300);
  expect(await page.evaluate(()=>(window as any).qolScene.simulation.state.foodClock)).toBe(before);
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>false}); document.dispatchEvent(new Event('visibilitychange'));
    const scene=(window as any).qolScene, worker=scene.simulation.state.villagers[0];
    (window as any).resumedAtCurrent = JSON.stringify(scene.workerPosition(worker))===JSON.stringify({x:worker.x,y:worker.y});
  });
  expect(await page.evaluate(()=>(window as any).resumedAtCurrent)).toBe(true);
});
