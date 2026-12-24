/** Pure visual state. Coordinates/distances are world pixels, never simulation data. */
export const FACINGS = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west'] as const;
export const WALK_DIRECTIONS = ['east', 'west', 'north', 'south'] as const;
export type Facing = typeof FACINGS[number];
export type WalkDirection = typeof WALK_DIRECTIONS[number];
export interface CharacterClip { file: string; frames: number; durationsMs: number[]; feet: number }
export interface CharacterProfile {
  version: 1; id: string; frameSize: number; stridePixels: number;
  idle: { file: string; orientations: Facing[]; feet: number[] };
  walk: Record<WalkDirection, CharacterClip>;
}
export function isCharacterProfile(value: unknown): value is CharacterProfile {
  const p = value as CharacterProfile;
  const feet = (n: unknown) => typeof n === 'number' && n > 0 && n <= 32;
  return !!p && p.version === 1 && typeof p.id === 'string' && /^[a-z][a-z0-9-]*$/.test(p.id) && p.frameSize === 32 && p.stridePixels > 0 && Number.isFinite(p.stridePixels)
    && p.idle?.file === 'idle.png' && Array.isArray(p.idle.orientations) && p.idle.orientations.length === 8
    && FACINGS.every(d => p.idle.orientations.includes(d)) && Array.isArray(p.idle.feet) && p.idle.feet.length === 8 && p.idle.feet.every(feet)
    && WALK_DIRECTIONS.every(d => { const c = p.walk?.[d]; return c?.file === `walk-${d}.png` && Number.isInteger(c.frames) && c.frames > 0 && c.frames <= 64
      && Array.isArray(c.durationsMs) && c.durationsMs.length === c.frames && c.durationsMs.every(ms => Number.isFinite(ms) && ms > 0) && feet(c.feet); });
}
export function facingToward(dx: number, dy: number): Facing {
  const x = Math.abs(dx), y = Math.abs(dy), threshold = Math.SQRT2 - 1;
  if (x < y * threshold) return dy < 0 ? 'north' : 'south';
  if (y < x * threshold) return dx < 0 ? 'west' : 'east';
  return dy < 0 ? dx < 0 ? 'north-west' : 'north-east' : dx < 0 ? 'south-west' : 'south-east';
}
export function dominantDirection(dx: number, dy: number, previous: WalkDirection): WalkDirection {
  const x = Math.abs(dx), y = Math.abs(dy), hysteresis = 1.18;
  if (x > y * hysteresis) return dx < 0 ? 'west' : 'east';
  if (y > x * hysteresis) return dy < 0 ? 'north' : 'south';
  if ((previous === 'east' || previous === 'west') && x > 0) return dx < 0 ? 'west' : 'east';
  if (y > 0) return dy < 0 ? 'north' : 'south';
  return dx < 0 ? 'west' : 'east';
}
export function frameAtPhase(phase: number, durations: readonly number[]): number {
  let total = 0; for (const ms of durations) total += ms;
  let time = ((phase % 1 + 1) % 1) * total;
  for (let i = 0; i < durations.length; i++) { if (time < durations[i]) return i; time -= durations[i]; }
  return durations.length - 1;
}
export class CharacterMotion {
  private initialized = false;
  private x = 0; private y = 0;
  phase: number;
  moving = false;
  facing: Facing = 'south';
  direction: WalkDirection = 'south';
  frame = 0;
  constructor(id: number, private profile: CharacterProfile) {
    this.phase = (Math.imul(id, 0x9e3779b1) >>> 0) / 0x100000000;
  }
  rebase(): void { this.initialized = false; }
  update(x: number, y: number, elapsed: number, targetX?: number, targetY?: number): this {
    const dx = x - this.x, dy = y - this.y, distance = Math.hypot(dx, dy), wasInitialized = this.initialized;
    this.x = x; this.y = y; this.initialized = true;
    if (elapsed <= 0) return this; // A paused render never consumes gait distance.
    this.moving = wasInitialized && distance > .01 && distance <= 64;
    if (this.moving) {
      this.direction = dominantDirection(dx, dy, this.direction); this.facing = this.direction;
      this.phase = (this.phase + distance / this.profile.stridePixels) % 1;
      this.frame = frameAtPhase(this.phase, this.profile.walk[this.direction].durationsMs);
    } else {
      if (targetX !== undefined && targetY !== undefined && Math.hypot(targetX-x, targetY-y) > .01) this.facing = facingToward(targetX-x, targetY-y);
      this.frame = this.profile.idle.orientations.indexOf(this.facing);
    }
    return this;
  }
}
export const CARGO_ANCHORS: Record<Facing, { x: number; y: number; depth: number }> = {
  east: { x: 11, y: -11, depth: 6 }, west: { x: -11, y: -11, depth: 6 },
  south: { x: 6, y: -8, depth: 6 }, north: { x: 11, y: -13, depth: 3.8 },
  'north-east': { x: 11, y: -12, depth: 3.8 }, 'north-west': { x: -11, y: -12, depth: 3.8 },
  'south-east': { x: 9, y: -9, depth: 6 }, 'south-west': { x: -9, y: -9, depth: 6 },
};
