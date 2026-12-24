import { legacySimulation } from './test-helpers';
import { describe, expect, it } from 'vitest';
import { CONFIG as C } from './config';
import { Simulation, findPath, walkable } from './model';
const advance = (s: Simulation, seconds: number) => { for (let i = 0; i < Math.round(seconds / C.step); i++) s.step(C.step); };
const field = (s: Simulation) => { expect(s.build('field', 23, 19)).toBeNull(); return s.state.buildings.at(-1)!.id; };

describe('construction et déplacement', () => {
  it('place une empreinte entière et déduit exactement son coût', () => {
    const s = legacySimulation(); expect(s.build('house', 10, 10)).toBeNull();
    expect(s.state.gold).toBe(C.startingGold - C.buildings.house.cost);
    expect(s.capacity).toBe(C.hallCapacity + C.houseCapacity);
  });
  it('refuse superposition, limites, coordonnées fractionnaires et or insuffisant sans dépenser', () => {
    const s = legacySimulation();
    for (const [x, y] of [[18, 18], [-1, 0], [99, 99], [1.5, 2]]) expect(s.build('house', x, y)).not.toBeNull();
    expect(s.state.gold).toBe(C.startingGold); expect(s.state.buildings).toHaveLength(1);
    s.state.gold = 0; expect(s.build('field', 5, 5)).not.toBeNull(); expect(s.state.buildings).toHaveLength(1);
  });
  it('refuse une construction sur un habitant et ne ferme pas le dernier accès', () => {
    const s = legacySimulation(); expect(s.build('house', 18, 21)).toMatch(/villageois/);
    s.state.gold = 10000; s.state.villagers = [];
    for (const [x, y] of [[18, 16], [18, 21], [15, 18], [21, 18]]) expect(s.build('field', x, y)).toBeNull();
    expect(s.build('house', 16, 20)).toBeNull();
    expect(s.build('house', 21, 20)).toMatch(/passage/);
  });
  it('trouve un chemin qui contourne un bâtiment', () => {
    const s = legacySimulation(), route = findPath({ x: 17, y: 19 }, [{ x: 22, y: 19 }], s.state.buildings)!;
    expect(route.length).toBeGreaterThan(5);
    expect(route.every(p => walkable(p, s.state.buildings))).toBe(true);
    expect(route.at(-1)).toEqual({ x: 22, y: 19 });
  });
});
describe('population et économie', () => {
  it('respecte la capacité, le coût alimentaire et la réserve de nourriture', () => {
    const s = legacySimulation(); expect(s.spawn()).toMatch(/Capacité/);
    s.build('house', 10, 10); s.state.wheat = 30; const before = s.state.wheat;
    expect(s.spawn()).toBeNull(); expect(s.state.wheat).toBe(before - C.birthFood);
    s.state.wheat = 0; expect(s.spawn()).toMatch(/Nourriture/);
    expect(s.state.villagers).toHaveLength(3);
  });
  it('permet un redémarrage gratuit avec zéro habitant et zéro nourriture', () => {
    const s = legacySimulation(); s.state.villagers = []; s.state.wheat = 0;
    expect(s.rescue()).not.toBeNull(); advance(s, 60.1); expect(s.rescue()).toBeNull(); expect(s.state.villagers).toHaveLength(1); expect(s.state.wheat).toBe(0);
  });
  it('accueille automatiquement après 60 secondes et attend si les conditions manquent', () => {
    const s = legacySimulation(); s.build('house', 10, 10); s.state.autoBirth = true; s.state.wheat = 100;
    advance(s, 59); expect(s.state.villagers).toHaveLength(2);
    advance(s, 1.1); expect(s.state.villagers).toHaveLength(3);
    s.state.wheat = 0; advance(s, 61); expect(s.state.villagers).toHaveLength(3);
    s.state.wheat = 100; advance(s, 10); expect(s.state.villagers).toHaveLength(4);
  });
  it('consomme régulièrement sans tuer les habitants en pénurie', () => {
    const s = legacySimulation(); advance(s, 35); expect(s.state.wheat).toBe(C.startingWheat - 2);
    s.state.wheat = 1; advance(s, 60); expect(s.state.wheat).toBe(0); expect(s.state.villagers).toHaveLength(2);
  });
  it('taxe les habitants, pas les maisons vides', () => {
    const s = legacySimulation(); s.build('house', 10, 10); const gold = s.state.gold;
    advance(s, C.taxSeconds + 0.1); expect(s.state.gold).toBe(gold + 2 * C.taxPerPerson);
    s.state.villagers = []; advance(s, 30); expect(s.state.gold).toBe(gold + 2 * C.taxPerPerson);
  });
  it('ne produit rien sans travailleurs', () => {
    const s = legacySimulation(); field(s); advance(s, 20); expect(s.state.wheat).toBe(C.startingWheat);
  });
});
describe('travail physique', () => {
  it('limite les affectations et refuse une destination inexistante', () => {
    const s = legacySimulation(), id = field(s);
    expect(s.assign(999)).toBe(false); expect(s.assign(id)).toBe(true); expect(s.assign(id)).toBe(true);
    expect(s.assign(id)).toBe(false); expect(s.available).toHaveLength(0);
    expect(s.unassign(id)).toBe(true); expect(s.available).toHaveLength(1);
  });
  it('marche, récolte et crédite le blé uniquement après le retour', () => {
    const s = legacySimulation(), id = field(s); s.assign(id);
    const v = s.state.villagers[0], start = { x: v.x, y: v.y };
    advance(s, 0.2); expect(v.phase).toBe('outbound'); expect({ x: v.x, y: v.y }).not.toEqual(start);
    let guard = 0;
    while (v.phase !== 'returning' && guard++ < 300) s.step(C.step);
    expect(v.phase).toBe('returning'); expect(v.cargo).toBe(C.harvestAmount); expect(s.state.wheat).toBe(C.startingWheat);
    while (v.cargo && guard++ < 500) s.step(C.step);
    expect(v.cargo).toBe(0); expect(s.state.wheat).toBe(C.startingWheat + C.harvestAmount);
  });
  it('conserve une récolte transportée après désaffectation', () => {
    const s = legacySimulation(), id = field(s); s.assign(id); const v = s.state.villagers[0];
    for (let i = 0; i < 300 && !v.cargo; i++) s.step(C.step);
    expect(v.cargo).toBe(C.harvestAmount); s.unassign(id); advance(s, 5);
    expect(v.fieldId).toBeNull(); expect(v.cargo).toBe(0); expect(s.state.wheat).toBe(C.startingWheat + C.harvestAmount);
  });
  it('reprend un chemin interrompu au milieu d’une case', () => {
    const s = legacySimulation(), id = field(s); s.assign(id); advance(s, 0.1);
    expect(s.build('house', 5, 5)).toBeNull(); advance(s, 18);
    expect(s.state.wheat).toBeGreaterThan(C.startingWheat);
  });
  it('permet une boucle agricole soutenable sur plusieurs minutes', () => {
    const s = legacySimulation(), id = field(s); s.state.villagers[0].kind='robot';s.state.villagers[0].food=null;s.assign(id); s.assign(id);
    s.build('house', 10, 10); s.state.autoBirth = true; advance(s, 240);
    expect(s.state.villagers.length).toBeGreaterThanOrEqual(2); expect(s.state.villagers.length).toBeLessThan(6); expect(s.state.wheat).toBeGreaterThanOrEqual(0); expect(s.state.gold).toBeGreaterThan(100);
    expect(s.state.villagers.every(v => walkable({ x: Math.round(v.x), y: Math.round(v.y) }, s.state.buildings))).toBe(true);
  });
});
