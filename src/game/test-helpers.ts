import {newFood} from './food';
import { Simulation, createDeposits } from './model';
export function legacySimulation(): Simulation {
  const s = new Simulation();
  const v = s.state.villagers[0]; v.kind = 'human'; v.food=newFood();
  s.state.villagers.push({ ...v, id: 3, x: 19, food:newFood(), path: [] });
  s.state.deposits = createDeposits(s.state.buildings, s.state.villagers);
  return s;
}
