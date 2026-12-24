import { describe, expect, it } from 'vitest';
import { CONFIG as C } from './config';
import { generateDeposits, goldEdgeRatio, hallCenter, depositRocks } from './deposits';
import { Simulation, initialState, perimeter, reachable } from './model';
import { decodeSave } from './storage';
import { newFood } from './food';
import { inspectFlow } from './inspection';

const advance = (s: Simulation, seconds: number) => { for (let i=0;i<Math.round(seconds/C.step);i++) s.step(C.step); };
function goldWorld() {
  const s=new Simulation(initialState(42)); s.state.gold=10000;s.state.iron=10000;
  const d=s.state.deposits.find(d=>d.ore==='gold')!;
  expect(s.build('drill',d.x,d.y)).toBeNull();
  return {s,d,b:s.state.buildings.at(-1)!};
}
describe('V0.4.4 mining & exploration',()=>{
  it('valide 1000 seeds : déterminisme, espacement, accès, variété et budget de génération',()=>{
    const times:number[]=[],maps=new Set<string>(),shapes=new Set<string>(),goldDirections=new Set<number>();
    for(let seed=0;seed<1000;seed++){
      const start=performance.now(),state=initialState(seed);times.push(performance.now()-start);
      const deposits=state.deposits,sim=new Simulation(state);
      expect(deposits).toEqual(initialState(seed).deposits);
      maps.add(JSON.stringify(deposits.map(d=>[d.x,d.y])));
      expect(deposits.filter(d=>d.ore==='iron')).toHaveLength(C.mining.ironCount);
      const gold=deposits.filter(d=>d.ore==='gold');expect(gold).toHaveLength(1);
      const g=gold[0],distance=Math.hypot(g.x-hallCenter.x,g.y-hallCenter.y);
      expect(distance).toBeGreaterThanOrEqual(C.mining.goldMinimumDistance);
      expect(goldEdgeRatio(g)).toBeGreaterThanOrEqual(C.mining.goldMinimumEdgeRatio);
      goldDirections.add(Math.floor((Math.atan2(g.y-hallCenter.y,g.x-hallCenter.x)+Math.PI)*8/(2*Math.PI)));
      const access=reachable(perimeter(sim.hall,sim.sites)[0],sim.sites);
      for(const [i,d] of deposits.entries()){
        expect(d.x).toBeGreaterThanOrEqual(C.mining.edgeMargin);expect(d.x).toBeLessThan(C.mapSize-C.mining.edgeMargin);
        expect(d.y).toBeGreaterThanOrEqual(C.mining.edgeMargin);expect(d.y).toBeLessThan(C.mapSize-C.mining.edgeMargin);
        expect(perimeter(d,sim.sites).some(access)).toBe(true);
        expect(state.buildings.some(b=>d.x>=b.x&&d.x<b.x+C.buildings[b.type].width&&d.y>=b.y&&d.y<b.y+C.buildings[b.type].height)).toBe(false);
        shapes.add(JSON.stringify(depositRocks(d.shapeSeed!)));
        for(const other of deposits.slice(i+1))expect(Math.hypot(d.x-other.x,d.y-other.y)).toBeGreaterThanOrEqual(C.mining.minimumSpacing);
      }
      const starter=deposits.filter(d=>d.ore==='iron').find(d=>Math.hypot(d.x-hallCenter.x,d.y-hallCenter.y)<=C.mining.starterDistance[1]);
      expect(starter).toBeDefined();
      expect(decodeSave(JSON.stringify(state))).toEqual(state);
    }
    times.sort((a,b)=>a-b);
    console.info(`V044 1000 seeds: total=${times.reduce((a,b)=>a+b,0).toFixed(2)}ms, median=${times[500].toFixed(3)}ms, p95=${times[950].toFixed(3)}ms, max=${times[999].toFixed(3)}ms; maps=${maps.size}, shapes=${shapes.size}, sectors=${goldDirections.size}`);
    expect(maps.size).toBe(1000);expect(shapes.size).toBe(8000);expect(goldDirections.size).toBeGreaterThanOrEqual(4);
    expect(times[950]).toBeLessThan(50);expect(times.reduce((a,b)=>a+b,0)).toBeLessThan(10000);
  },30000);
  it('utilise le repli déterministe sans relâcher les contraintes',()=>{
    for(let seed=0;seed<100;seed++){
      const a=generateDeposits(seed,0);expect(a).toEqual(generateDeposits(seed,0));
      const g=a.find(d=>d.ore==='gold')!;expect(goldEdgeRatio(g)).toBeGreaterThanOrEqual(C.mining.goldMinimumEdgeRatio);
      for(const [i,d] of a.entries())for(const other of a.slice(i+1))expect(Math.hypot(d.x-other.x,d.y-other.y)).toBeGreaterThanOrEqual(C.mining.minimumSpacing);
    }
  });
  it.each(['iron','gold'] as const)('extraction manuelle et livraison du %s sans revenu anticipé',ore=>{
    const s=new Simulation(initialState(42)),d=s.state.deposits.find(d=>d.ore===ore)!,v=s.state.villagers[0],before=s.state.gold;
    s.assign(d.id);Object.assign(v,{...perimeter(d,s.sites)[0],phase:'working'});
    advance(s,ore==='gold'?C.mining.goldManualSeconds:C.miningSeconds);
    expect(v.cargo).toBe(1);expect(v.cargoType).toBe(ore);expect(s.state.gold).toBe(before);expect(s.state.iron).toBe(0);
    s.unassign(d.id);advance(s,180);
    expect(v.cargo).toBe(0);expect(s.state.gold).toBe(before+(ore==='gold'?C.mining.goldValue:0));expect(s.state.iron).toBe(ore==='iron'?1:0);
  });
  it('foreuse d’or : débit borné, transporteurs atomiques, réception entrepôt même plein et absence de réexport',()=>{
    const {s,b}=goldWorld();const v=s.state.villagers[0],before=s.state.gold;
    advance(s,24);expect(b.stock).toBe(2);expect(s.state.gold).toBe(before);
    expect(s.build('warehouse',b.x+2,b.y)).toBeNull();const w=s.state.buildings.at(-1)!;w.inventory!.iron=C.warehouseCapacity;
    s.setDestination(b.id,w.id);const afterBuild=s.state.gold;s.assign(b.id);Object.assign(v,{...perimeter(b,s.sites)[0],phase:'working'});
    s.step(.1);expect(v.cargo).toBe(2);expect(v.cargoType).toBe('gold');expect(b.stock).toBe(0);expect(s.state.gold).toBe(afterBuild);
    s.unassign(b.id);advance(s,10);expect(v.cargo).toBe(0);expect(s.state.gold).toBe(afterBuild+2*C.mining.goldValue);
    expect(w.inventory).toEqual({wheat:0,iron:C.warehouseCapacity});expect(s.takeAt(w,'gold','iron')).toBeNull();expect(s.takeAt(s.hall,'gold','iron')).toBeNull();
    const copy=decodeSave(JSON.stringify(s.state));expect(copy).toEqual(s.state);advance(s,30);expect(s.state.gold).toBe(afterBuild+2*C.mining.goldValue);
  });
  it('bras et convoyeurs livrent l’or, avec sauvegarde en transit sans duplication',()=>{
    const {s,b}=goldWorld();s.state.villagers=[];b.stock=2;
    // Chain extends toward the inside of the map so every seed stays buildable.
    const dx=b.x<C.mapSize-8?1:-1,direction=dx===1?1:3;
    expect(s.build('inserter',b.x+dx,b.y,direction,'gold')).toBeNull();
    expect(s.buildConveyors([{x:b.x+2*dx,y:b.y},{x:b.x+3*dx,y:b.y}],direction)).toBeNull();
    expect(s.build('inserter',b.x+4*dx,b.y,direction,'gold')).toBeNull();
    expect(s.build('warehouse',b.x+5*dx-(dx<0?1:0),b.y)).toBeNull();
    const before=s.state.gold;advance(s,.3);expect(s.state.gold).toBe(before);
    const restored=decodeSave(JSON.stringify(s.state));expect(restored).toEqual(s.state);const copy=new Simulation(restored!);
    advance(s,7);advance(copy,7);expect(copy.state).toEqual(s.state);expect(s.state.gold).toBe(before+2*C.mining.goldValue);
    expect(s.state.conveyors.every(c=>!c.item)).toBe(true);
  });
  it('deux transporteurs retirent un lot une seule fois et le livrent sans double crédit',()=>{
    const {s,b}=goldWorld();const v=s.state.villagers[0];
    s.state.villagers.push({...v,id:s.state.nextId++,path:[]});b.stock=7;
    for(const worker of s.state.villagers){s.assign(b.id);Object.assign(worker,{...perimeter(b,s.sites)[0],phase:'working'});}
    const before=s.state.gold;s.step(.1);
    expect(s.state.villagers.map(v=>v.cargo).sort()).toEqual([2,5]);expect(b.stock).toBe(0);expect(s.state.gold).toBe(before);
    for(const worker of [...s.state.villagers])s.unassign(b.id);
    advance(s,180);expect(s.state.gold).toBe(before+7*C.mining.goldValue);
    advance(s,30);expect(s.state.gold).toBe(before+7*C.mining.goldValue);
  });
  it('une cargaison d’or perdue par famine ne crédite aucun revenu',()=>{
    const {s,b}=goldWorld(),v=s.state.villagers[0];v.kind='human';v.food=newFood();
    Object.assign(v,{...perimeter(b,s.sites)[0],cargo:3,cargoType:'gold',phase:'returning',deliveryId:s.hall.id});
    v.food.hungryFor=C.famineGrace-.05;s.state.wheat=0;const before=s.state.gold;s.step(.1);
    expect(s.state.villagers).not.toContain(v);expect(s.state.lostCargo.gold).toBe(3);expect(s.state.gold).toBe(before);
    expect(decodeSave(JSON.stringify(s.state))).toEqual(s.state);
  });
  it('le filtre par défaut transporte l’or et un récepteur absent conserve le minerai dans le bras',()=>{
    const {s,b}=goldWorld();s.state.villagers=[];b.stock=1;
    expect(s.build('inserter',b.x+1,b.y,1)).toBeNull();
    const arm=s.state.buildings.at(-1)!;const before=s.state.gold;advance(s,2);
    expect(arm.arm!.item?.resource).toBe('gold');expect(b.stock).toBe(0);expect(s.state.gold).toBe(before);
    expect(decodeSave(JSON.stringify(s.state))).toEqual(s.state);
    expect(s.build('warehouse',b.x+2,b.y)).toBeNull();const after=s.state.gold;
    advance(s,2);expect(arm.arm!.item).toBeNull();expect(s.state.gold).toBe(after+C.mining.goldValue);
    advance(s,2);expect(s.state.gold).toBe(after+C.mining.goldValue);
  });
  it('l’inspection accepte l’or dans un entrepôt plein',()=>{
    const {s,b}=goldWorld();expect(s.buildConveyors([{x:b.x+1,y:b.y}])).toBeNull();
    const belt=s.state.conveyors[0];belt.item={id:s.state.nextId++,resource:'gold',progress:1,entry:3};
    expect(s.build('inserter',b.x+2,b.y,1,'gold')).toBeNull();expect(s.build('warehouse',b.x+3,b.y)).toBeNull();
    s.state.buildings.at(-1)!.inventory!.iron=C.warehouseCapacity;
    expect(inspectFlow(s,belt.id).cause).toBe('Récepteur disponible.');
  });
  it('démontage conserve le minerai d’or et évacue son stock avant suppression',()=>{
    const {s,b}=goldWorld();b.stock=3;const before=s.state.gold;
    expect(s.demolitionPlan(b.id)!.gold).toBe(3);expect(s.demolish(b.id)).not.toBeNull();expect(s.demolish(b.id,true)).toBeNull();
    advance(s,200);expect(s.state.buildings).not.toContain(b);expect(s.state.gold).toBe(before+3*C.mining.goldValue);
  });
  it('préserve une ancienne V5 et une V3 avec infrastructures, sans y ajouter de gisement',()=>{
    const s=new Simulation(initialState(42));s.state.deposits=s.state.deposits.filter(d=>d.ore==='iron').slice(0,5).map(({ore,shapeSeed,...d})=>d);
    s.state.gold=1000;s.state.iron=1000;const d=s.state.deposits[0];expect(s.build('drill',d.x,d.y)).toBeNull();delete s.state.buildings.at(-1)!.ore;
    expect(s.buildConveyors([{x:d.x+1,y:d.y}])).toBeNull();
    for(const version of [3,5]){const raw={...s.state,version};if(version===3)raw.conveyors=[];
      const saved=decodeSave(JSON.stringify(raw))!;expect(saved).not.toBeNull();expect(saved.deposits).toEqual(s.state.deposits);expect(saved.buildings).toEqual(s.state.buildings);expect(saved.gold).toBe(s.state.gold);
    }
  });
  it('refuse minerai invalide et foreuse incompatible dans une sauvegarde',()=>{
    const {s,b}=goldWorld();b.ore='iron';expect(decodeSave(JSON.stringify(s.state))).toBeNull();
    b.ore='gold';(s.state.deposits[0] as any).ore='copper';expect(decodeSave(JSON.stringify(s.state))).toBeNull();
  });
});
