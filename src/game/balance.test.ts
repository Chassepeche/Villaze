import { describe, expect, it } from 'vitest';
import { Simulation, initialState } from './model';
import { CONFIG as C } from './config';
import { decodeSave } from './storage';
const advance = (s: Simulation, seconds: number) => { for (let i = 0; i < Math.round(seconds / C.step); i++) s.step(C.step); };
describe('robots, recrutement et famine', () => {
  it('démarre avec un robot, sans nourriture consommée ni impôt', () => {
    const s = new Simulation(initialState(1)); expect(s.robots).toHaveLength(1); expect(s.humans).toHaveLength(0);
    advance(s, 240); expect(s.state.wheat).toBe(C.startingWheat); expect(s.state.gold).toBe(C.startingGold);
  });
  it('permet au robot de financer le premier humain sans revenu fiscal', () => {
    const s = new Simulation(initialState(1)); s.build('field', 23, 19); s.assign(s.state.buildings.at(-1)!.id);
    advance(s, 150); expect(s.state.wheat).toBeGreaterThanOrEqual(C.birthFood); expect(s.state.gold).toBe(C.startingGold - C.buildings.field.cost);
    const before = s.state.wheat; expect(s.spawn()).toBeNull(); expect(s.state.wheat).toBe(before - C.birthFood); expect(s.humans).toHaveLength(1);
  });
  it('impose le même prix fixe en manuel et automatique et respecte les logements humains', () => {
    const s = new Simulation(initialState(1)); s.state.wheat = C.birthFood - 1; expect(s.spawn()).not.toBeNull();
    s.state.autoBirth = true; advance(s, 60.1); expect(s.humans).toHaveLength(0);
    s.state.wheat = C.birthFood; advance(s, 0.1); expect(s.humans).toHaveLength(1); expect(s.state.wheat).toBe(0);
    s.state.wheat = C.birthFood; expect(s.spawn()).toBeNull(); expect(s.state.wheat).toBe(0); expect(s.humans).toHaveLength(2);
    s.state.wheat = 100; expect(s.spawn()).toMatch(/Capacité/);
    s.build('house', 10, 10); const gold = s.state.gold; s.build('house', 12, 10); expect(s.state.gold).toBe(gold - C.buildings.house.cost);
  });
  it('offre exactement un robot après 60 secondes à population nulle', () => {
    const s = new Simulation(initialState(1)); s.state.villagers = []; s.state.wheat = 0; advance(s, 59); expect(s.rescue()).not.toBeNull();
    advance(s, 1.1); expect(s.rescue()).toBeNull(); expect(s.robots).toHaveLength(1);
    advance(s, 120); expect(s.rescue()).not.toBeNull(); expect(s.robots).toHaveLength(1);
  });
  it('accorde un délai de grâce, interrompt la famine et recommence le délai à la pénurie suivante', () => {
    const s = new Simulation(initialState(1)); s.state.wheat = C.birthFood; s.spawn();
    advance(s, 31); expect(s.state.shortage).toBe(true); expect(s.spawn()).not.toBeNull();
    advance(s, 40); expect(s.humans).toHaveLength(1);
    s.state.wheat = 10; advance(s, 0.1); expect(s.state.shortage).toBe(false); expect(s.state.famineClock).toBe(0);
    s.state.wheat = 0; advance(s, 30); expect(s.humans).toHaveLength(1);
  });
  it('tue progressivement les humains, libère les affectations et comptabilise les cargaisons perdues', () => {
    const s = new Simulation(initialState(1)); s.state.wheat = 24; s.spawn(); s.spawn(); s.build('field', 23, 19);
    const v = s.humans.at(-1)!; v.fieldId = s.state.buildings.at(-1)!.id; v.cargo = 3; v.cargoType = 'iron'; v.phase = 'idle';
    advance(s, C.foodSeconds + C.famineGrace - 1); expect(s.humans).toHaveLength(2);
    advance(s, 2); expect(s.humans).toHaveLength(1); expect(s.state.lostCargo.iron).toBe(3); expect(s.state.iron).toBe(0);
    advance(s, C.famineDeathSeconds); expect(s.humans).toHaveLength(0); expect(s.robots).toHaveLength(1);
    s.assign(s.state.buildings.at(-1)!.id); advance(s, 30); expect(s.state.wheat).toBeGreaterThan(0);
  });
  it('ne soutient pas une croissance illimitée avec un seul champ', () => {
    const s = new Simulation(initialState(1)); s.build('house', 10, 10); s.build('house', 12, 10); s.build('field', 23, 19);
    s.state.wheat = 120; for (let i = 0; i < 8; i++) expect(s.spawn()).toBeNull();
    const field = s.state.buildings.at(-1)!; s.assign(field.id); s.assign(field.id); advance(s, 1500);
    expect(s.humans.length).toBeLessThan(8); expect(s.robots).toHaveLength(1);
  });
  it('restaure la famine et le délai de secours sans progression implicite', () => {
    const s = new Simulation(initialState(1)); s.state.wheat = C.birthFood; s.spawn(); advance(s, 80);
    const saved = decodeSave(JSON.stringify(s.state))!; expect(saved.famineClock).toBe(s.state.famineClock); expect(saved.shortage).toBe(true);
    s.state.villagers = []; advance(s, 35); const empty = decodeSave(JSON.stringify(s.state))!;
    expect(empty.rescueClock).toBe(s.state.rescueClock); expect(new Simulation(empty).rescue()).not.toBeNull();
  });
  it('migre les anciens travailleurs en humains sans supprimer les cargaisons de blé de trois unités', () => {
    const s = new Simulation(initialState(1)); const data = JSON.parse(JSON.stringify(s.state)); data.version = 2;
    delete data.villagers[0].kind; data.villagers[0].cargo = 3;
    const result = decodeSave(JSON.stringify(data))!;
    expect(result).not.toBeNull(); expect(result.villagers[0].kind).toBe('human'); expect(result.villagers[0].cargo).toBe(3);
  });
});
