import { CONFIG } from './config';
import type { Building } from './model';
export function buildingLabel(building: Building): string {
  if(building.ore==='gold'&&building.type==='deposit')return 'Gisement d’or';
  if(building.ore==='gold'&&building.type==='drill')return 'Foreuse · Or';
  return building.type === 'warehouse'
    ? `Entrepôt #${building.warehouseNumber} (${building.x}, ${building.y})`
    : CONFIG.buildings[building.type].name;
}
