export const CONFIG = {
  tile: 32, mapSize: 100, step: 0.1, startingGold: 200, startingWheat: 4,
  robot: { directWorkMultiplier: 2.5 },
  startingPopulation: 1, hallCapacity: 2, houseCapacity: 4,
  birthSeconds: 60, birthFood: 12, foodSeconds: 30, foodPerPerson: 1,
  taxSeconds: 20, taxPerPerson: 1, harvestSeconds: 8, harvestAmount: 1,
  famineGrace: 90, famineDeathSeconds: 30, rescueSeconds: 60,
  conveyorCost: 2, conveyorRefund: 1, conveyorSpeed: 1, inserterCost: 5, inserterRefund: 3, inserterSeconds: 1,
  harvesterIronCost: 50, harvesterSeconds: 2, harvesterStorage: 20, foodRetrySeconds: 2,
  warehouseCapacity: 40, warehouseWorkers: 4,
  rateWindow: 60, miningSeconds: 4, miningAmount: 1, drillSeconds: 1, drillStorage: 20, transportCapacity: 5, drillIronCost: 20, miningWorkers: 2, transporterLimit: 4,
  zoomMin: 0.2, zoomMax: 3, zoomWheelRate: 0.0015, zoomSpeed: 12,
  mining: {
    ironCount: 7, minimumSpacing: 22, edgeMargin: 3,
    starterDistance: [9, 14], attempts: 600,
    goldMinimumEdgeRatio: 0.65, goldTargetEdgeRatio: [0.74, 0.94],
    goldMinimumDistance: 40, goldManualSeconds: 16, goldDrillSeconds: 12,
    goldValue: 1, rockCount: [4, 8], rockRadius: [3, 7],
  },
  // Legacy migration only: preserve the historical generation rules.
  depositDistances: [[4, 9], [10, 20], [20, 35], [35, 55], [55, 95]],
  depositPositions: [[24, 23], [10, 12], [33, 6]],
  walkSpeed: 2.5, idleSeconds: 4, autosaveSeconds: 5,
  buildings: {
    inserter: { name: 'Bras mécanique', width: 1, height: 1, cost: 0, color: 0x9a8f69 },
    harvester: { name: 'Moissonneuse', width: 3, height: 2, cost: 150, color: 0x9b9d92 },
    warehouse: { name: 'Entrepôt', width: 2, height: 2, cost: 50, color: 0x9b9d92 },
    deposit: { name: 'Gisement de fer', width: 1, height: 1, cost: 0, color: 0x7d657d },
    drill: { name: 'Foreuse', width: 1, height: 1, cost: 100, color: 0x687d87 },
    hall: { name: 'Hôtel de ville', width: 3, height: 3, cost: 0, color: 0x7d94ad },
    house: { name: 'Maison', width: 2, height: 2, cost: 40, color: 0xb9ac98 },
    field: { name: 'Champ de blé', width: 3, height: 2, cost: 25, color: 0xc6b357 },
  },
  fieldWorkers: 2,
} as const;
export type BuildingType = keyof typeof CONFIG.buildings;
export type Buildable = Exclude<BuildingType, 'hall' | 'deposit'>;
