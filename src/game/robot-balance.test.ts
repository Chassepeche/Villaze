import {describe,it,expect} from 'vitest';
import {Simulation,initialState} from './model';
import {CONFIG as C} from './config';
/** Fixed placement, same seed, t=0 construction/order; only work mode differs. */
function recruitment(seed:number,manual:boolean){
 const s=new Simulation(initialState(seed));expect(s.build('field',23,19)).toBeNull();const b=s.state.buildings.at(-1)!,robot=s.robots[0];
 if(manual)expect(s.commandRobot(robot.id,b)).toBeNull();else expect(s.assign(b.id)).toBe(true);
 let ticks=0;while(s.growthError()&&ticks<6000){s.step(C.step);ticks++;}
 expect(s.growthError()).toBeNull();const deliveredWheat=s.state.wheat;expect(s.spawn()).toBeNull();
 expect(s.humans).toHaveLength(1);expect(s.robots).toHaveLength(1);expect(s.state.gold).toBe(C.startingGold-C.buildings.field.cost);
 return {seconds:Number((ticks*C.step).toFixed(1)),deliveredWheat};
}
describe('équilibrage du recrutement initial',()=>{
 it('réduit sensiblement le délai sans changer le coût, le transport ou le nombre de robots',()=>{
  const results=[1,17,42,2026].map(seed=>{
   const automatic=recruitment(seed,false),direct=recruitment(seed,true),reduction=1-direct.seconds/automatic.seconds;
   expect(reduction).toBeGreaterThan(.3);expect(reduction).toBeLessThan(.6);
   return {seed,automatic,direct,reductionPercent:Number((100*reduction).toFixed(1))};
  });
  console.info('ROBOT_BALANCE='+JSON.stringify({step:C.step,multiplier:C.robot.directWorkMultiplier,field:{x:23,y:19},birthFood:C.birthFood,startingWheat:C.startingWheat,results}));
 });
 it('conserve les avantages de la main-d’œuvre humaine et ne bonifie pas sa production',()=>{
  const s=new Simulation(initialState(17));s.state.wheat=12;s.spawn();const robot=s.robots[0],human=s.humans[0];
  expect(s.build('field',23,19)).toBeNull();const b=s.state.buildings.at(-1)!;
  s.commandRobot(robot.id,{x:18,y:23});expect(s.assign(b.id)).toBe(true);expect(human.fieldId).toBe(b.id);
  human.x=23;human.y=18;human.phase='working';human.work=0;s.step(1);
  expect(human.work).toBe(1);expect(s.workers(b.id)).toContain(human);
 });
});
