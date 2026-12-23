import { legacySimulation } from './test-helpers';
import { describe, expect, it } from 'vitest';
import { CONFIG as C } from './config';
import { Simulation } from './model';
import { decodeSave } from './storage';
import { EconomyRates } from './rates';
const advance = (s: Simulation, seconds: number) => { for (let i = 0; i < Math.round(seconds / C.step); i++) s.step(C.step); };
const drill = (s: Simulation) => {
  const d = s.state.deposits[0]; s.state.gold = 1000; s.state.iron = C.drillIronCost;
  expect(s.build('drill', d.x, d.y)).toBeNull();
  return s.state.buildings.at(-1)!;
};
describe('extraction et livraison manuelles', () => {
  it('commence sans fer et affecte un travailleur à un seul lieu', () => {
    const s = legacySimulation(), d = s.state.deposits[0];
    expect(s.state.iron).toBe(0); expect(s.state.deposits).toHaveLength(3);
    expect(s.assign(d.id)).toBe(true); expect(s.workers(d.id)).toHaveLength(1);
    expect(s.available).toHaveLength(1);
    s.unassign(d.id); expect(s.available).toHaveLength(2);
  });
  it('extrait après le déplacement et livre seulement au retour', () => {
    const s = legacySimulation(); s.assign(s.state.deposits[0].id); const v = s.state.villagers[0];
    advance(s, 1); expect(v.phase).toBe('outbound'); expect(v.cargo).toBe(0);
    for (let i = 0; i < 500 && !v.cargo; i++) s.step(C.step);
    expect(v.phase).toBe('returning'); expect(v.cargoType).toBe('iron'); expect(v.cargo).toBe(C.miningAmount); expect(s.state.iron).toBe(0);
    s.unassign(v.fieldId!); advance(s, 20);
    expect(s.state.iron).toBe(C.miningAmount); expect(v.cargo).toBe(0);
  });
  it('garde la même extraction mais réduit les livraisons à grande distance', () => {
    const near = legacySimulation(), far = legacySimulation();
    near.assign(near.state.deposits[0].id); far.assign(far.state.deposits[2].id);
    advance(near, 120); advance(far, 120);
    expect(near.state.iron).toBeGreaterThan(far.state.iron);
    expect(far.state.iron).toBeGreaterThan(0);
  });
  it('interdit un bâtiment ordinaire sur un gisement et protège son accès', () => {
    const s = legacySimulation(), d = s.state.deposits[0];
    expect(s.build('house', d.x, d.y)).toMatch(/gisement/);
    s.state.gold = 10000;
    for (const [x, y] of [[23, 21], [25, 22], [24, 24]]) expect(s.build('house', x, y)).toBeNull();
    expect(s.build('house', 22, 23)).toMatch(/passage/);
  });
});
describe('foreuse et conservation du minerai', () => {
  it('refuse terrain ordinaire, manque de fer, manque d’or et double construction', () => {
    const s = legacySimulation(), d = s.state.deposits[0];
    expect(s.build('drill', 8, 8)).toMatch(/gisement/);
    expect(s.build('drill', d.x, d.y)).toMatch(/fer/);
    s.state.iron = C.drillIronCost; s.state.gold = 0;
    expect(s.build('drill', d.x, d.y)).toMatch(/or|’or/);
    s.state.gold = 100; expect(s.build('drill', d.x, d.y)).toBeNull();
    expect(s.state.gold).toBe(0); expect(s.state.iron).toBe(0);
    expect(s.build('drill', d.x, d.y)).not.toBeNull();
    expect(s.rates.get('iron').consumption).toBe(0);
  });
  it('arrête l’extraction manuelle sur la case, sans perdre le minerai porté', () => {
    const s = legacySimulation(), d = s.state.deposits[0]; s.assign(d.id);
    const v = s.state.villagers[0];
    for (let i = 0; i < 500 && !v.cargo; i++) s.step(C.step);
    const b = drill(s);
    expect(v.fieldId).toBeNull(); expect(v.cargo).toBe(C.miningAmount);
    expect(s.assign(d.id)).toBe(false); advance(s, 10);
    expect(s.state.iron).toBe(C.miningAmount); expect(b.stock).toBeGreaterThan(0);
  });
  it('produit sans habitant, sature puis reprend uniquement après retrait', () => {
    const s = legacySimulation(), b = drill(s); s.state.villagers = [];
    advance(s, 40); expect(b.stock).toBe(C.drillStorage); expect(s.state.iron).toBe(0); expect(b.productionClock).toBe(0);
    advance(s, 10); expect(b.stock).toBe(C.drillStorage);
    s.state.wheat = C.birthFood; s.spawn(); s.assign(b.id);
    for (let i = 0; i < 500 && !s.state.villagers[0].cargo; i++) s.step(C.step);
    expect(b.stock).toBe(C.drillStorage - C.transportCapacity); expect(s.state.iron).toBe(0);
    advance(s, 1.1); expect(b.stock).toBeGreaterThan(C.drillStorage - C.transportCapacity);
  });
  it('plusieurs transporteurs se partagent atomiquement le stock, sans duplication', () => {
    const s = legacySimulation(), b = drill(s);
    b.stock = 7;
    for (const v of s.state.villagers) { v.x = b.x - 1; v.y = b.y; s.assign(b.id); v.phase = 'working'; }
    s.step(C.step);
    expect(s.state.villagers.map(v => v.cargo).sort()).toEqual([2, 5]);
    expect(b.stock).toBe(0); expect(s.state.iron).toBe(0);
    for (const v of [...s.state.villagers]) s.unassign(b.id);
    // Freeze extraction to check conservation of this batch through delivery.
    b.stock = C.drillStorage;
    advance(s, 20); expect(s.state.iron).toBe(7);
    expect(s.state.villagers.every(v => v.cargo === 0)).toBe(true);
  });
  it('attend à vide et livre davantage qu’un mineur manuel sur la durée', () => {
    const manual = legacySimulation(), automated = legacySimulation(), b = drill(automated);
    manual.assign(manual.state.deposits[0].id); automated.assign(b.id);
    const v = automated.state.villagers[0]; v.x = b.x - 1; v.y = b.y; v.phase = 'working';
    automated.step(C.step); expect(v.phase).toBe('working'); expect(v.cargo).toBe(0);
    advance(manual, 120); advance(automated, 120);
    expect(automated.state.iron).toBeGreaterThan(manual.state.iron * 2);
  });
});
describe('indicateurs réels et moyenne glissante', () => {
  it('sépare production, consommation et bilan sur une fenêtre stable de 60 s', () => {
    const r = new EconomyRates(); r.record('wheat', 12); r.record('wheat', -3);
    expect(r.get('wheat')).toEqual({ production: 0.2, consumption: 0.05, net: 0.15 });
    r.advance(59); expect(r.get('wheat').net).toBe(0.15);
    r.advance(1.1); expect(r.get('wheat').net).toBe(0);
  });
  it('exclut la construction, compte impôts, consommation effective et accueil', () => {
    const s = legacySimulation(); s.build('house', 10, 10);
    expect(s.rates.get('gold').net).toBe(0);
    s.state.wheat = C.birthFood; s.spawn(); expect(s.rates.get('wheat').consumption).toBe(C.birthFood / C.rateWindow);
    s.state.wheat = 1; advance(s, 30.1);
    expect(s.rates.get('wheat').consumption).toBe((C.birthFood + 1) / C.rateWindow);
    expect(s.rates.get('gold').production).toBe(3 * C.taxPerPerson / C.rateWindow);
    s.rates.reset(); expect(s.rates.get('wheat').net).toBe(0);
  });
  it('compte seulement le fer livré, pas le stock interne ni le minerai porté', () => {
    const s = legacySimulation(), b = drill(s); advance(s, 20);
    expect(s.rates.get('iron').net).toBe(0); s.assign(b.id);
    advance(s, 20); expect(s.rates.get('iron').production).toBe(s.state.iron / C.rateWindow);
  });
});
describe('migration et sauvegardes V0.2', () => {
  it('migre une V0.1 avec bâtiment sur un emplacement prévu sans réinitialiser', () => {
    const old = legacySimulation(); old.build('house', 24, 21); old.state.gold = 145;
    const data = JSON.parse(JSON.stringify(old.state)); data.version = 1; delete data.iron; delete data.deposits;
    // Existing V0.1 could also have built directly on a preferred deposit.
    data.buildings[1].y = 23;
    for (const v of data.villagers) delete v.cargoType;
    const migrated = decodeSave(JSON.stringify(data))!;
    expect(migrated).not.toBeNull(); expect(migrated.gold).toBe(145); expect(migrated.buildings).toEqual(data.buildings);
    expect(migrated.iron).toBe(0); expect(migrated.deposits).toHaveLength(3);
    expect(migrated.deposits.some(d => d.x === 24 && d.y === 23)).toBe(false);
    expect(decodeSave(JSON.stringify(migrated))).toEqual(migrated);
  });
  it('restaure stocks, cycles, ressources portées et affectations exactement', () => {
    const s = legacySimulation(), b = drill(s); s.assign(b.id); s.assign(s.state.deposits[1].id); advance(s, 17.3);
    const restored = decodeSave(JSON.stringify(s.state)); expect(restored).toEqual(s.state);
    const copy = new Simulation(restored!); advance(s, 15); advance(copy, 15); expect(copy.state).toEqual(s.state);
  });
  it('refuse les stocks impossibles et une affectation manuelle sous une foreuse', () => {
    const s = legacySimulation(), b = drill(s); b.stock = 21;
    expect(decodeSave(JSON.stringify(s.state))).toBeNull(); b.stock = 0;
    s.state.villagers[0].fieldId = s.state.deposits[0].id;
    expect(decodeSave(JSON.stringify(s.state))).toBeNull();
  });
});
