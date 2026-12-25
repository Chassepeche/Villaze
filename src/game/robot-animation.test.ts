import {describe,it,expect} from 'vitest';
import raw from '../../public/assets/characters/robot/animations.json';
import {isRobotProfile,RobotMotion,robotHitBounds,type RobotProfile} from './robot-animation';
import {Simulation,initialState} from './model';
import {decodeSave} from './storage';
const profile:RobotProfile=(()=>{if(!isRobotProfile(raw))throw Error('Invalid hover profile');return raw;})();
describe('drone graphique',()=>{
 it('valide les métadonnées et refuse un mauvais cadrage ou une oscillation hors enveloppe',()=>{
  expect(isRobotProfile(profile)).toBe(true);expect(isRobotProfile(null)).toBe(false);
  expect(isRobotProfile({...profile,anchor:{x:23,y:49}})).toBe(false);
  expect(isRobotProfile({...profile,idle:{...profile.idle,orientations:['south','south','south','south']}})).toBe(false);
  expect(isRobotProfile({...profile,hover:{...profile.hover,amplitude:4}})).toBe(false);
  expect(isRobotProfile({...profile,idle:{...profile.idle,file:'../human/idle.png'}})).toBe(false);
 });
 for(const [x,y,direction] of [[8,0,'east'],[-8,0,'west'],[0,-8,'north'],[0,8,'south']] as const)it(`utilise la rotation ${direction} sans marche`,()=>{
  const motion=new RobotMotion(2,profile);motion.update(100,100,.1);motion.update(100+x,100+y,.1);
  expect(motion.facing).toBe(direction);expect(motion.moving).toBe(true);
  motion.update(100+x,100+y,.1);expect(motion.facing).toBe(direction);expect(motion.moving).toBe(false);
 });
 it('conserve la dernière orientation pendant la lévitation immobile',()=>{
  const motion=new RobotMotion(2,profile);motion.update(0,0,.1);motion.update(-8,0,.1);const before=motion.offsetY;
  for(let i=0;i<20;i++)motion.update(-8,0,.02);
  expect(motion.facing).toBe('west');expect(motion.offsetY).not.toBe(before);
 });
 it('stabilise les diagonales et ignore un saut de position ou une reprise après pause',()=>{
  const motion=new RobotMotion(2,profile);motion.update(0,0,.1);motion.update(8,0,.1);motion.update(9,1.05,.1);expect(motion.facing).toBe('east');
  motion.update(9,8,.1);expect(motion.facing).toBe('south');motion.update(-1000,8,.1);expect(motion.facing).toBe('south');
  motion.rebase();motion.update(-2000,8,.1);expect(motion.moving).toBe(false);expect(motion.facing).toBe('south');
 });
 it('garde une oscillation continue, bornée et indépendante de la fréquence de rendu',()=>{
  const a=new RobotMotion(2,profile),b=new RobotMotion(2,profile);a.update(0,0,.1);b.update(0,0,.1);
  a.update(0,0,1.2);for(let i=0;i<60;i++)b.update(0,0,.02);expect(a.offsetY).toBeCloseTo(b.offsetY,10);
  let previous=b.offsetY;
  for(let i=0;i<240;i++){b.update(0,0,.02);expect(b.offsetY).toBeGreaterThanOrEqual(-4.25);expect(b.offsetY).toBeLessThanOrEqual(-1.75);expect(Math.abs(b.offsetY-previous)).toBeLessThan(.07);previous=b.offsetY;}
  const offset=b.offsetY;b.update(0,0,0);expect(b.offsetY).toBe(offset);
 });
 it('garde la zone de sélection au sol, constante entre orientations et phases',()=>{
  const ground={x:100,y:100},bounds=robotHitBounds(ground,profile),motion=new RobotMotion(2,profile);
  for(let i=0;i<40;i++){motion.update(ground.x,ground.y,.1);expect(robotHitBounds(ground,profile)).toEqual(bounds);}
  expect(bounds.x).toBeLessThan(ground.x);expect(bounds.x+bounds.width).toBeGreaterThan(ground.x);
  expect(bounds.y).toBeLessThan(ground.y-26);expect(bounds.y+bounds.height).toBeGreaterThan(ground.y+6);
 });
 it('ne change pas les coordonnées, commandes, trajets, production ou sauvegardes',()=>{
  const s=new Simulation(initialState(17));s.commandRobot(s.robots[0].id,{x:25,y:24});const json=JSON.stringify(s.state),v=s.robots[0],motion=new RobotMotion(v.id,profile);
  for(let i=0;i<100;i++)motion.update((v.x+.5)*32,(v.y+.5)*32,.02);
  expect(JSON.stringify(s.state)).toBe(json);expect(decodeSave(json)).toEqual(s.state);
 });
});
