import { legacySimulation } from './test-helpers';
import { describe, expect, it } from 'vitest';
import { Simulation } from './model';
import { decodeSave, loadGame, saveGame, SAVE_KEY, type StorageLike } from './storage';
const memory = (): StorageLike => { const data = new Map<string, string>(); return { getItem: key => data.get(key) ?? null, setItem: (key, value) => { data.set(key, value); } }; };
describe('LocalStorage', () => {
  it('restaure toutes les données et le travail en cours sans progression hors ligne', () => {
    const s = legacySimulation(), storage = memory(); s.build('field', 23, 19); s.assign(4); s.state.autoBirth = true;
    for (let i = 0; i < 85; i++) s.step(0.1);
    expect(saveGame(storage, s.state)).toBe(true);
    const loaded = loadGame(storage); expect(loaded.warning).toBe(''); expect(loaded.state).toEqual(s.state);
    const restored = new Simulation(loaded.state!); s.step(0.1); restored.step(0.1); expect(restored.state).toEqual(s.state);
  });
  it('démarre sans sauvegarde et refuse les données invalides', () => {
    const storage = memory(); expect(loadGame(storage).state).toBeNull();
    for (const raw of ['{', 'null', '{}', '{"version":2}', JSON.stringify({ ...legacySimulation().state, wheat: -1 })]) {
      storage.setItem(SAVE_KEY, raw); expect(loadGame(storage).state).toBeNull(); expect(loadGame(storage).warning).not.toBe('');
    }
  });
  it('refuse les chevauchements, références orphelines et chemins hors de la carte', () => {
    const s = legacySimulation(); s.state.buildings.push({ id: 8, type: 'house', x: 18, y: 18 });
    expect(decodeSave(JSON.stringify(s.state))).toBeNull(); s.state.buildings.pop();
    s.state.villagers[0].fieldId = 999; expect(decodeSave(JSON.stringify(s.state))).toBeNull();
    s.state.villagers[0].fieldId = null; s.state.villagers[0].path = [{ x: 100, y: 0 }]; expect(decodeSave(JSON.stringify(s.state))).toBeNull();
  });
  it('signale un stockage indisponible ou plein sans planter', () => {
    const storage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); } };
    expect(loadGame(storage).warning).not.toBe(''); expect(saveGame(storage, legacySimulation().state)).toBe(false);
  });
});
