import {InteractionRenderer} from './interaction-renderer';
import {constructionTemplate,inspectFlow,type ConstructionTemplate,type FlowInspection} from './inspection';
import { depositRocks } from './deposits';
import Phaser from 'phaser';
import { wheelZoom, cameraAxisBounds } from './zoom';
import { uiColor, uiColorNumber } from '../ui/theme';
import { CONFIG as C, type Buildable } from './config';
import {LogisticsRenderer} from './logistics-renderer';
import {adjacent,DIRECTIONS,extendTrace,type Direction} from './automation';
import type {Point} from './model';
import { AssetRenderer } from './asset-renderer';
import { WorkerInterpolation } from './interpolation';
import { Simulation, contains, type Villager } from './model';
export interface SceneHooks {
  buildType(): Buildable | 'conveyor' | null;
  toolDirection():Direction;
  toolFilter():'all'|'iron'|'wheat'|'gold';
  sampleTool(template:ConstructionTemplate):void;
  flowHint(text:string):void;
  rotateTool():void;
  traceCost(cost:number|null,error:string|null):void;
  gridVisible(): boolean;
  select(id: number | null): void;
  changed(message?: string): void;
  tick(seconds: number): void;
  frame(): void;
}
export class VillageScene extends Phaser.Scene {
  private logistics!:LogisticsRenderer;
  private interactions!:InteractionRenderer;
  flowInspection:FlowInspection|null=null;
  get inspectionId():number|null{return this.inspectedId;}
  private inspectedId:number|null=null;
  private inspectionRevision=-1;
  private inspectionClock=0;
  private pointerInside=false;
  private previousView:{x:number;y:number;zoom:number}|null=null;
  get hasPreviousView():boolean{return this.previousView!==null;}
  centerDestination(id:number):void {
    const b=this.simulation.state.buildings.find(b=>b.id===id&&['hall','warehouse'].includes(b.type));if(!b)return;
    const c=this.cameras.main,d=C.buildings[b.type];
    if(!this.previousView)this.previousView={x:c.scrollX,y:c.scrollY,zoom:c.zoom};
    this.targetZoom=c.zoom;this.zoomAnchor=null;c.centerOn((b.x+d.width/2)*C.tile,(b.y+d.height/2)*C.tile);c.preRender();this.highlightedWarehouse=id;
  }
  returnView():void {
    if(!this.previousView)return;const p=this.previousView,c=this.cameras.main;
    this.targetZoom=p.zoom;this.zoomAnchor=null;c.setZoom(p.zoom);this.constrainCamera();c.setScroll(p.x,p.y);c.preRender();this.previousView=null;this.highlightedWarehouse=null;
  }
  private trace:Point[]|null=null;
  private traceVersion=0;
  private assets = new AssetRenderer(this);
  private grid!: Phaser.GameObjects.Graphics;
  private buildings!: Phaser.GameObjects.Graphics;
  private buildingKey = '';
  private interpolation = new WorkerInterpolation();
  private renderedState: Simulation['state'];
  highlightedWarehouse: number | null = null;
  private drawing!: Phaser.GameObjects.Graphics;
  private preview!: Phaser.GameObjects.Graphics;
  private keys!: Phaser.Types.Input.Keyboard.CursorKeys;
  private lastTime = 0;
  private accumulator = 0;
  private drag: { x: number; y: number; moved: boolean } | null = null;
  private previewKey = '';
  private targetZoom = 1;
  private boundsWidth = 0;
  private boundsHeight = 0;
  private boundsZoom = 0;
  private selectionColor = 0;
  private zoomAnchor: { x: number; y: number } | null = null;
  selected: number | null = 1;
  constructor(public simulation: Simulation, private hooks: SceneHooks) { super('village'); this.renderedState = simulation.state; }
  preload(): void { this.assets.preload(); }
  create(): void {
    this.assets.prepare(this.simulation);
    this.logistics=new LogisticsRenderer(this,this.simulation,this.assets);
    this.interactions=new InteractionRenderer(this);
    this.assets.terrain(this.simulation.state.seed);
    const size = C.mapSize * C.tile;
    this.constrainCamera();
    this.cameras.main.centerOn(20 * C.tile, 20 * C.tile);
    this.cameras.main.roundPixels = false;
    this.cameras.main.setBackgroundColor(uiColor('void'));
    this.selectionColor = uiColorNumber('accent');
    this.add.graphics().setDepth(.5).lineStyle(2, uiColorNumber('border'), .4).strokeRect(1, 1, size - 2, size - 2);
    const resized = () => {
      const c = this.cameras.main;
      c.setScroll(c.scrollX + (this.boundsWidth - c.width) / 2, c.scrollY + (this.boundsHeight - c.height) / 2);
      this.constrainCamera();
    };
    this.scale.on('resize', resized);
    this.events.once('shutdown', () => this.scale.off('resize', resized));
    const grid = this.grid = this.add.graphics().setDepth(1).lineStyle(1, uiColorNumber('muted'), 0.08).setVisible(this.hooks.gridVisible());
    for (let i = 0; i <= C.mapSize; i++) {
      grid.lineBetween(i * C.tile, 0, i * C.tile, size);
      grid.lineBetween(0, i * C.tile, size, i * C.tile);
    }
    this.buildings = this.add.graphics().setDepth(3);
    this.drawing = this.add.graphics().setDepth(5); this.preview = this.add.graphics().setDepth(7);
    this.keys = this.input.keyboard!.createCursorKeys();
    const enter=()=>{this.pointerInside=true;},leave=()=>{this.pointerInside=false;};
    this.game.canvas.addEventListener('pointerenter',enter);this.game.canvas.addEventListener('pointerleave',leave);
    this.events.once('shutdown',()=>{this.game.canvas.removeEventListener('pointerenter',enter);this.game.canvas.removeEventListener('pointerleave',leave);});
    const rotate = (event: KeyboardEvent) => {
      if(document.querySelector('dialog[open]')) return;
      if(event.key==='Escape'&&!event.repeat){this.cancelTrace();this.hooks.select(null);return;}
      const typing=['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName??'')||(document.activeElement as HTMLElement)?.isContentEditable;
      if(event.key.toLowerCase()==='q'&&!event.repeat&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&!typing&&this.pointerInside){const template=constructionTemplate(this.simulation,this.tileAt(this.input.activePointer));if(template){this.hooks.sampleTool(template);event.preventDefault();}}
      if(event.key.toLowerCase()==='r'&&!event.repeat&&!['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName??'')&&['inserter','conveyor'].includes(this.hooks.buildType()??''))this.hooks.rotateTool();
    };
    document.addEventListener('keydown',rotate);
    this.events.once('shutdown',()=>document.removeEventListener('keydown',rotate));
    this.game.canvas.setAttribute('aria-label', `Carte du village, ${C.mapSize} par ${C.mapSize} cases`);
    this.game.canvas.addEventListener('contextmenu', event => event.preventDefault());
    this.input.on('wheel', (p: Phaser.Input.Pointer, _objects: unknown, _dx: number, dy: number) => {
      this.targetZoom = wheelZoom(this.targetZoom, dy); this.zoomAnchor = { x: p.x, y: p.y };
    });
    this.input.on('pointerdown',(p:Phaser.Input.Pointer)=>{
      if(p.button===0&&this.hooks.buildType()==='conveyor'){this.trace=[this.tileAt(p)];this.traceVersion++;this.drag=null;this.updateTraceCost();return;}
      this.drag={x:p.x,y:p.y,moved:false};
    });
    this.input.on('pointermove',(p:Phaser.Input.Pointer)=>{
      if(this.trace&&p.leftButtonDown()&&this.hooks.buildType()==='conveyor'){const tile=this.tileAt(p),last=this.trace[this.trace.length-1];if(tile.x!==last.x||tile.y!==last.y){this.trace=extendTrace(this.trace,tile);this.traceVersion++;this.updateTraceCost();}return;}
      if(!this.drag||!p.isDown)return;
      if(Math.hypot(p.x-this.drag.x,p.y-this.drag.y)>5)this.drag.moved=true;
      if(this.drag.moved){this.cameras.main.scrollX-=(p.x-p.prevPosition.x)/this.cameras.main.zoom;this.cameras.main.scrollY-=(p.y-p.prevPosition.y)/this.cameras.main.zoom;this.constrainCamera();}
    });
    this.input.on('pointerup',(p:Phaser.Input.Pointer)=>{
      if(p.button===0&&this.trace&&this.hooks.buildType()==='conveyor'){
        this.trace=extendTrace(this.trace,this.tileAt(p));const cost=this.simulation.linePlan(this.trace,this.hooks.toolDirection()).cost;
        const error=this.simulation.buildConveyors(this.trace,this.hooks.toolDirection());this.cancelTrace();this.hooks.changed(error??`Convoyeurs construits : ${cost} fer.`);return;
      }
      const shortClick=!!this.drag&&!this.drag.moved;this.drag=null;
      if(shortClick&&p.button===2&&!this.hooks.buildType()&&this.selected!==null&&this.simulation.robots.some(v=>v.id===this.selected)){
        const error=this.simulation.commandRobot(this.selected,this.tileAt(p));
        this.hooks.changed(error??'Commande directe du robot.');return;
      }
      if(!shortClick||p.button!==0)return;
      const point=this.cameras.main.getWorldPoint(p.x,p.y),tile=this.tileAt(p),type=this.hooks.buildType();
      if(type&&type!=='conveyor')this.hooks.changed(this.simulation.build(type,tile.x,tile.y,this.hooks.toolDirection(),this.hooks.toolFilter())??`${C.buildings[type].name} construit.`);
      else{
        const worker=this.simulation.state.villagers.find(v=>{const position=this.workerPosition(v);return this.assets.workerContains(v.id,point)??Math.hypot((position.x+.5)*32-point.x,(position.y+.5)*32-point.y)<8;});
        this.hooks.select(worker?.id??this.simulation.objectAt(tile)?.id??this.simulation.beltAt(tile)?.id??null);
      }
      this.previewKey='';
    });
    this.input.on('pointerupoutside',()=>{if(this.trace){this.cancelTrace();this.hooks.changed('Tracé annulé : relâchement hors de la carte.');}this.drag=null;});
    this.lastTime = performance.now();
    const visibility = () => { this.lastTime = performance.now(); this.accumulator = 0; this.interpolation.reset(); this.logistics.reset(); this.assets.rebaseWorkers(); };
    document.addEventListener('visibilitychange', visibility);
    this.events.once('shutdown', () => document.removeEventListener('visibilitychange', visibility));
  }
  private constrainCamera(): void {
    const c = this.cameras.main;
    if (this.boundsWidth !== c.width || this.boundsHeight !== c.height || this.boundsZoom !== c.zoom) {
      const size = C.mapSize * C.tile;
      const x = cameraAxisBounds(size, c.width, c.zoom), y = cameraAxisBounds(size, c.height, c.zoom);
      c.setBounds(x.start, y.start, x.size, y.size);
      this.boundsWidth = c.width; this.boundsHeight = c.height; this.boundsZoom = c.zoom;
    }
    c.preRender();
  }
  cancelTrace():void {this.traceVersion++;this.trace=null;this.drag=null;this.previewKey='';this.hooks.traceCost(null,null);}
  private tileAt(p:Phaser.Input.Pointer):Point {const point=this.cameras.main.getWorldPoint(p.x,p.y);return {x:Math.floor(point.x/32),y:Math.floor(point.y/32)};}
  private updateTraceCost():void {if(this.trace){const plan=this.simulation.linePlan(this.trace,this.hooks.toolDirection());this.hooks.traceCost(plan.cost,plan.error);}}
  workerPosition(worker: Villager) { return this.interpolation.position(worker, this.accumulator / C.step); }
  update(): void {
    const now = performance.now(), elapsed = (now - this.lastTime) / 1000; this.lastTime = now;
    if (document.hidden) return;
    if (this.renderedState !== this.simulation.state) {
      this.renderedState = this.simulation.state; this.interpolation.reset(); this.accumulator = 0; this.buildingKey = ''; this.logistics.reset(); this.assets.reset(); this.assets.terrain(this.simulation.state.seed);this.previousView=null;this.highlightedWarehouse=null;this.inspectedId=null;this.flowInspection=null;this.interactions.trace(null);
    }
    this.accumulator += elapsed;
    while (this.accumulator >= C.step) { this.interpolation.capture(this.simulation.state.villagers); this.logistics.capture(); this.simulation.step(C.step); this.accumulator -= C.step; this.hooks.tick(C.step); }
    this.hooks.frame();
    this.grid.setVisible(this.hooks.gridVisible() || this.hooks.buildType() !== null);
    const camera = this.cameras.main, speed = 400 * elapsed / camera.zoom;
    if (this.zoomAnchor && Math.abs(camera.zoom - this.targetZoom) > 0.0001) {
      camera.preRender();
      const before = camera.getWorldPoint(this.zoomAnchor.x, this.zoomAnchor.y);
      camera.setZoom(camera.zoom + (this.targetZoom - camera.zoom) * (1 - Math.exp(-C.zoomSpeed * elapsed)));
      this.constrainCamera();
      const after = camera.getWorldPoint(this.zoomAnchor.x, this.zoomAnchor.y);
      camera.scrollX += before.x - after.x; camera.scrollY += before.y - after.y;
      camera.preRender();
    }
    const typing=!!document.querySelector('dialog[open]')||['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName??'');
    if (!typing&&this.keys.left.isDown) camera.scrollX -= speed;
    if (!typing&&this.keys.right.isDown) camera.scrollX += speed;
    if (!typing&&this.keys.up.isDown) camera.scrollY -= speed;
    if (!typing&&this.keys.down.isDown) camera.scrollY += speed;
    this.constrainCamera();
    const sites = [...this.simulation.state.buildings.filter(b=>b.type==='field'&&this.simulation.state.buildings.some(m=>m.parentFieldId===b.id)),...this.simulation.sites];
    this.assets.sync(sites, this.simulation.state.villagers);
    const buildingKey = `${this.simulation.topologyRevision}:${this.selected}:${this.highlightedWarehouse}:${sites.length}:${sites.filter(b=>b.arm).map(b=>b.arm!.direction).join(',')}:${sites.filter(b => b.type === 'drill').map(b => b.stock! >= C.drillStorage).join(',')}`;
    if (buildingKey !== this.buildingKey) {
      this.buildingKey = buildingKey;
      const g = this.buildings; g.clear();
      for (const b of sites) {
        const d = C.buildings[b.type], x = b.x * C.tile, y = b.y * C.tile;
        const sprite = this.assets.building(b);
        if (!sprite&&b.type!=='harvester'&&b.type!=='deposit') g.fillStyle(d.color).fillRect(x + 2, y + 2, d.width * C.tile - 4, d.height * C.tile - 4);
        if ((!sprite&&b.type!=='deposit') || b.id === this.selected || b.id === this.highlightedWarehouse) g.lineStyle(b.id === this.highlightedWarehouse || b.id === this.selected ? 3 : 1, b.id === this.highlightedWarehouse ? 0xe7a329 : b.id === this.selected ? this.selectionColor : 0x5d655b).strokeRect(x + 2, y + 2, d.width * C.tile - 4, d.height * C.tile - 4);
        if (!sprite && b.type === 'field') {
          g.lineStyle(2, 0x8c7c34, 0.6);
          for (let i = 1; i < d.width; i++) g.lineBetween(x + i * C.tile, y + 7, x + i * C.tile, y + d.height * C.tile - 7);
        }
        if (!sprite && b.type === 'warehouse') g.lineStyle(2, 0x596354).strokeRect(x + 10, y + 10, 44, 44);
        if (!sprite && b.type === 'deposit') {
          const gold=b.ore==='gold';
          for(const rock of depositRocks(b.shapeSeed??((b.x*73856093)^(b.y*19349663)))) {
            const rx=x+rock.x,ry=y+rock.y,r=rock.radius,c=rock.cut;
            const points=[{x:rx-r+c,y:ry-r},{x:rx+r-c,y:ry-r},{x:rx+r,y:ry-r+c},{x:rx+r,y:ry+r-c},{x:rx+r-c,y:ry+r},{x:rx-r,y:ry+r},{x:rx-r,y:ry-r+c}];
            g.fillStyle(0x263e35,.35).fillRect(rx-r+1,ry+r-1,r*2,3);
            g.fillStyle(gold?0x796442:0x675e70).fillPoints(points,true);
            g.fillStyle(gold?0xd4a638:0x9d8da6).fillRect(rx-r+c,ry-r+1,Math.max(2,r*2-c*2),r);
            g.fillStyle(gold?0xffe69b:0xd3c5da).fillRect(rx-r+c,ry-r+1,Math.max(2,r-c),2);
            g.fillStyle(gold?0xf5c84f:0xb8a5c3).fillRect(rx+1,ry,2,Math.max(2,r-1));
          }
        }
        if(b.type==='drill'&&this.simulation.oreAt(b)==='gold')g.fillStyle(0xffcf48).fillRect(x+11,y+2,10,4);
        if (!sprite && b.type === 'drill') { g.lineStyle(3, b.stock! < C.drillStorage ? 0xabc4cc : 0x414951).strokeCircle(x + 16, y + 16, 8); }
        if (!sprite && b.type === 'hall') g.fillStyle(0xe4e9ef).fillRect(x + 40, y + 36, 16, 24);
        if(!sprite&&b.type==='harvester'){g.lineStyle(2,0x8c7c34);for(let i=1;i<3;i++)g.lineBetween(x+i*32,y+4,x+i*32,y+60);g.fillStyle(0x697568).fillRect(x+34,y+16,28,32);}
        if (!sprite && b.type === 'house') g.fillStyle(0x736b60).fillRect(x + 25, y + 27, 14, 20);
      }
    }
    this.logistics.draw(this.accumulator/C.step,this.selected,elapsed);
    this.inspectionClock+=elapsed;
    const belt=this.simulation.state.conveyors.find(b=>b.id===this.selected);
    if(belt&&(this.inspectedId!==this.selected||this.inspectionClock>=.25||this.inspectionRevision!==this.simulation.topologyRevision)){
      this.inspectedId=this.selected;this.inspectionRevision=this.simulation.topologyRevision;this.inspectionClock=0;
      this.flowInspection=inspectFlow(this.simulation,belt.id);this.hooks.flowHint(this.flowInspection.cause);this.interactions.trace(this.flowInspection);
    }else if(!belt&&this.flowInspection){this.flowInspection=null;this.inspectedId=null;this.interactions.trace(null);}
    const destination=this.simulation.state.buildings.find(b=>b.id===this.highlightedWarehouse);
    if(!destination)this.highlightedWarehouse=null;
    this.interactions.destination(destination);
    const g = this.drawing; g.clear();
    const controlled=this.simulation.robots.find(v=>v.id===this.selected&&v.robotCommand);
    if(controlled?.robotCommand){
      const command=controlled.robotCommand,site=command.kind==='work'?this.simulation.worksite(command.siteId):undefined;
      const target=command.kind==='move'?command.target:site?{x:site.x+(C.buildings[site.type].width-1)/2,y:site.y+(C.buildings[site.type].height-1)/2}:undefined;
      if(target){const x=(target.x+.5)*C.tile,y=(target.y+.5)*C.tile;
        g.lineStyle(1.5,this.selectionColor,.85).strokeRect(x-11,y-11,22,22);
        g.lineBetween(x-4,y,x+4,y).lineBetween(x,y-4,x,y+4);
      }
    }
    this.assets.beginWorkersFrame();
    for (const v of this.simulation.state.villagers) {
      const position = this.workerPosition(v);
      const x = (position.x + 0.5) * C.tile, y = (position.y + 0.5) * C.tile;
      g.fillStyle(v.fieldId === null ? 0x334f68 : 0x274d35);
      let targetX: number | undefined, targetY: number | undefined;
      if (v.kind === 'human') {
        const hungry = v.food?.hungryFor !== null && v.food?.hungryFor !== undefined;
        const targetId = hungry ? v.food?.targetId : v.phase === 'working' ? v.fieldId : null;
        if (targetId !== null && targetId !== undefined) {
          const site = sites.find(b => b.id === targetId);
          const belt = site ? undefined : this.simulation.state.conveyors.find(b => b.id === targetId);
          if (site) { const d = C.buildings[site.type]; targetX = (site.x+d.width/2)*C.tile; targetY = (site.y+d.height/2)*C.tile; }
          else if (belt) { targetX = (belt.x+.5)*C.tile; targetY = (belt.y+.5)*C.tile; }
        }
      }
      const sprite = this.assets.worker(v, position, elapsed, targetX, targetY);
      if (!sprite) { if (v.kind === 'robot') g.fillRect(x - 6, y - 6, 12, 12); else g.fillCircle(x, y, 6); }
      if (!sprite || v.id === this.selected) g.lineStyle(v.id === this.selected ? 3 : 1, v.id === this.selected ? 0xe7a329 : 0xffffff).strokeCircle(x, y, 6);
      const cargo = this.assets.cargo(v, position);
      if (v.cargo && !cargo) g.fillStyle(v.cargoType === 'gold' ? 0xffcf48 : v.cargoType === 'iron' ? 0x9c6f9e : 0xe9c344).fillRect(x + 4, y - 9, 6, 6);
      if(v.food?.hungryFor!==null&&v.food?.hungryFor!==undefined)g.lineStyle(2,0xc34638).strokeCircle(x,y,9);
      if (v.phase === 'working'&&v.food?.hungryFor==null) g.fillStyle(0x274d35).fillRect(x - 9, y + 9, 18 * v.work / C.harvestSeconds, 3);
    }
    const type=this.hooks.buildType(),p=this.input.activePointer,tile=this.tileAt(p);
    if(type==='conveyor'){
      const traceKey=`trace:${this.traceVersion}:${tile.x}:${tile.y}:${this.hooks.toolDirection()}:${this.simulation.topologyRevision}:${this.simulation.state.iron}`;if(traceKey===this.previewKey)return;this.previewKey=traceKey;
      this.preview.clear();const path=this.trace??[tile],plan=this.simulation.linePlan(path,this.hooks.toolDirection());
      for(const cell of plan.cells){const x=cell.point.x*32,y=cell.point.y*32,dir=DIRECTIONS[cell.direction],side={x:-dir.y,y:dir.x};
        this.preview.fillStyle(cell.valid&&this.simulation.state.iron>=plan.cost?0x376b46:0xc34638,.45).fillRect(x,y,32,32);
        this.preview.lineStyle(2,0x23332c).lineBetween(x+16-dir.x*8,y+16-dir.y*8,x+16+dir.x*10,y+16+dir.y*10);
        this.preview.fillStyle(0x23332c).fillTriangle(x+16+dir.x*12,y+16+dir.y*12,x+16+dir.x*4+side.x*4,y+16+dir.y*4+side.y*4,x+16+dir.x*4-side.x*4,y+16+dir.y*4-side.y*4);
      }
      if(this.trace)this.updateTraceCost();return;
    }
    const key=`${type}:${tile.x}:${tile.y}:${this.hooks.toolDirection()}:${this.simulation.state.gold}:${this.simulation.state.iron}:${this.simulation.topologyRevision}:${this.simulation.state.villagers.map(v=>`${Math.round(v.x)},${Math.round(v.y)}`).join(';')}`;
    if(key!==this.previewKey){this.previewKey=key;this.preview.clear();
      if(type&&p.x>=0&&p.y>=0&&p.x<this.cameras.main.width&&p.y<this.cameras.main.height){
        const d=C.buildings[type],valid=!this.simulation.placementError(type,tile.x,tile.y);
        const anchor=type==='harvester'?this.simulation.state.buildings.find(b=>b.type==='field'&&contains(b,tile))??tile:tile;
        this.preview.fillStyle(valid?0x376b46:0xc34638,.4).fillRect(anchor.x*32,anchor.y*32,d.width*32,d.height*32);
        if(type==='inserter'){const out=adjacent(tile,this.hooks.toolDirection()),input=adjacent(tile,((this.hooks.toolDirection()+2)%4) as Direction);
          this.preview.lineStyle(3,0x263e35).lineBetween((input.x+.5)*32,(input.y+.5)*32,(out.x+.5)*32,(out.y+.5)*32);
          this.preview.fillStyle(0x448749).fillCircle((input.x+.5)*32,(input.y+.5)*32,5);
          this.preview.fillStyle(0x426e9b).fillCircle((out.x+.5)*32,(out.y+.5)*32,5);
        }
      }
    }
  }
}
