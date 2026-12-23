import { CONFIG } from './config';
import type { Building } from './model';
export function buildingLabel(building: Building): string {
  return building.type === 'warehouse'
    ? `Entrepôt #${building.warehouseNumber} (${building.x}, ${building.y})`
    : CONFIG.buildings[building.type].name;
}
