import {describe,it,expect} from 'vitest';
import {benchmarkVillage} from './benchmark.test-helpers';
import {decodeSave} from './storage';
describe('benchmark V0.4',()=>{
 it('simule 100 travailleurs, plus de 1000 convoyeurs et 100 bras pendant deux minutes',()=>{
  const s=benchmarkVillage();expect(s.state.villagers).toHaveLength(100);expect(s.state.conveyors.length).toBeGreaterThanOrEqual(1000);expect(s.state.buildings.filter(b=>b.arm)).toHaveLength(100);
  expect(decodeSave(JSON.stringify(s.state))).not.toBeNull();
  const samples:number[]=[];for(let i=0;i<1200;i++){const before=performance.now();s.step(.1);samples.push(performance.now()-before);}
  samples.sort((a,b)=>a-b);const median=samples[600],p95=samples[1140],max=samples.at(-1)!;
  console.info(`V0.4 benchmark: ${s.state.villagers.length} travailleurs, ${s.state.conveyors.length} convoyeurs, 100 bras; tick CPU médian ${median.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms, max ${max.toFixed(2)} ms`);
  expect(s.state.villagers).toHaveLength(100);expect(s.state.lostCargo).toEqual({wheat:0,iron:0});expect(p95).toBeLessThan(100);expect(decodeSave(JSON.stringify(s.state))).not.toBeNull();
 },30000);
});
