import { CONFIG as C } from './config';
import { TERRAIN } from './terrain-catalog';
const terrainAssets = Object.fromEntries(TERRAIN.map(({ id, file, legacy }) =>
  [id, { paths: [file, ...legacy].map(name => `/assets/terrain/${name}`) }])) as unknown as {
    [Id in typeof TERRAIN[number]['id']]: { paths: readonly string[] };
  };
import type { Building, Villager } from './model';
export const ASSETS = {
  inserter: { paths: ['/assets/logistics/inserter-base.png'] },
  inserterArm: { paths: ['/assets/logistics/inserter-arm.png'] },
  harvester: { paths: ['/assets/buildings/harvester.png'] },
  conveyorStraight: { paths: ['/assets/logistics/conveyor-straight.png'] },
  conveyorCorner: { paths: ['/assets/logistics/conveyor-corner.png'] },
  conveyorMerge: { paths: ['/assets/logistics/conveyor-merge.png'] },
  wheat: { paths: ['/assets/resources/wheat.png','/assets/resources/wheat-cargo.png'] },
  iron: { paths: ['/assets/resources/iron.png','/assets/resources/iron-cargo.png'] },
  ...terrainAssets,
  hall: { paths: ['/assets/buildings/town-hall.png', '/assets/terrain/town-hall.png'] },
  house: { paths: ['/assets/buildings/house.png'] },
  field: { paths: ['/assets/buildings/wheat-field.png'] },
  warehouse: { paths: ['/assets/buildings/warehouse.png'] },
  gold: { paths: ['/assets/resources/gold.png', '/assets/resources/gold-cargo.png'] },
  goldCargo: { paths: ['/assets/resources/gold-cargo.png'] },
  goldDeposit: { paths: ['/assets/resources/gold-deposit.png'] },
  deposit: { paths: ['/assets/resources/iron-deposit.png'] },
  drill: { paths: ['/assets/buildings/drill-idle.png'] },
  drillActive: { paths: ['/assets/buildings/drill-active.png'], sheet: [128, 32] },
  human: { paths: ['/assets/characters/human.png'] },
  humanIdle: { paths: ['/assets/characters/villager-idle.png'], sheet: [32, 128] },
  humanWalk: { paths: ['/assets/characters/villager-walk.png'], sheet: [128, 128] },
  humanWork: { paths: ['/assets/characters/villager-work.png'], sheet: [128, 128] },
  humanCarry: { paths: ['/assets/characters/villager-carry.png'], sheet: [128, 128] },
  humanIron: { paths: ['/assets/characters/villager-carry-iron.png'], sheet: [128, 128] },
  robot: { paths: ['/assets/characters/robot.png'] },
  robotIdle: { paths: ['/assets/characters/robot-idle.png'], sheet: [32, 128] },
  robotWalk: { paths: ['/assets/characters/robot-walk.png'], sheet: [128, 128] },
  robotWork: { paths: ['/assets/characters/robot-work.png'], sheet: [128, 128] },
  robotCarry: { paths: ['/assets/characters/robot-carry.png'], sheet: [128, 128] },
  wheatCargo: { paths: ['/assets/resources/wheat-cargo.png'] },
  ironCargo: { paths: ['/assets/resources/iron-cargo.png'] },
} as const;
export type AssetId = keyof typeof ASSETS;
export type HouseAssetId = `house-variant:${string}`;
export const houseAssetId = (name: string): AssetId | HouseAssetId => name === 'house.png' ? 'house' : `house-variant:${name}`;
export const textureKey = (id: AssetId | HouseAssetId): string => `villaze:${id}`;
export function assetPath(id: AssetId, available: ReadonlySet<string>): string | undefined {
  return ASSETS[id].paths.find(path => available.has(path));
}
export function hasStaticFrame(id: AssetId, width: number, height: number): boolean {
  const asset = ASSETS[id];
  return 'sheet' in asset && width === asset.sheet[0] && height === asset.sheet[1];
}
export function fitSize(width: number, height: number, maxWidth: number, maxHeight: number) {
  const scale = Math.min(maxWidth / width, maxHeight / height);
  return { width: width * scale, height: height * scale };
}
export function buildingAsset(b: Building, exists: (id: AssetId) => boolean): AssetId | undefined {
  if(b.type==='deposit'&&b.ore==='gold')return exists('goldDeposit')?'goldDeposit':undefined;
  if(b.type==='deposit'&&b.shapeSeed!==undefined)return undefined;
  if (b.type === 'drill' && b.stock! < C.drillStorage && exists('drillActive')) return 'drillActive';
  if (exists(b.type)) return b.type;
  if (b.type === 'drill' && exists('drillActive')) return 'drillActive';
  return undefined;
}
export function workerAsset(v: Villager, exists: (id: AssetId) => boolean): AssetId | undefined {
  const kind = v.kind;
  const phase = v.cargo ? 'Carry' : v.phase === 'working' ? 'Work' : v.phase === 'outbound' || v.phase === 'returning' ? 'Walk' : 'Idle';
  const choices: AssetId[] = [kind];
  if (kind === 'human' && v.cargoType === 'iron' && v.cargo) choices.push('humanIron');
  choices.push(`${kind}${phase}`, `${kind}Idle`, `${kind}Walk`, `${kind}Work`, `${kind}Carry`);
  return choices.find(exists);
}
