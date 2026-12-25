import { describe, it, expect } from 'vitest';
import { conveyorAppearance } from './conveyor-appearance';
import { opposite, type Direction } from './automation';
const rotate=(d:number,r:number)=>(d+Math.round(r/(Math.PI/2)))%4;
describe('conveyor geometry from inspected source ports',()=>{
  for(const output of [0,1,2,3] as Direction[]) {
    it(`straight output ${output}`,()=>{
      for(const inputs of [[],[opposite(output)],[0,1,2,3]] as Direction[][]){
        const a=conveyorAppearance(output,inputs);expect(a.clip).toBe('straight');expect(rotate(1,a.rotation)).toBe(output);
      }
    });
    for(const entry of [(output+1)%4,(output+3)%4] as Direction[]) it(`corner ${entry} -> ${output}`,()=>{
      const a=conveyorAppearance(output,[entry]);expect(a.clip).toBe('corner');
      expect(rotate(a.reverse?0:3,a.rotation)).toBe(entry);
      expect(rotate(a.reverse?3:0,a.rotation)).toBe(output);
    });
  }
});
