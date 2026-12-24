import { isCharacterProfile, type CharacterProfile } from './character-animation';
/** Vite discovery stays outside the simulation and the pure animation controller. */
const manifests = import.meta.glob('/public/assets/characters/*/animations.json', { eager: true, query: '?raw', import: 'default' });
export const CHARACTER_PROFILES: readonly CharacterProfile[] = Object.values(manifests).map(raw => {
  try { return JSON.parse(raw as string) as unknown; } catch { return undefined; }
}).filter(isCharacterProfile)
  // Robots keep their historic renderer. Enable another kind explicitly when its art is ready.
  .filter(profile => profile.id === 'human');
export const characterTextureKey = (id: string, sheet: string): string => `villaze:character:${id}:${sheet}`;
