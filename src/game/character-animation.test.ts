import { describe, expect, it, vi } from 'vitest';
import { CharacterMotion, dominantDirection, facingToward, frameAtPhase, isCharacterProfile, CARGO_ANCHORS, type CharacterProfile } from './character-animation';
import rawProfile from '../../public/assets/characters/human/animations.json';
import { initialState } from './model';
const profile: CharacterProfile = (() => { if (!isCharacterProfile(rawProfile)) throw Error('Invalid character profile'); return rawProfile; })();

describe('animation graphique des humains', () => {
  it('valide le profil et refuse des métadonnées invalides sans toucher au modèle', () => {
    expect(isCharacterProfile(profile)).toBe(true);
    expect(isCharacterProfile({ ...profile, stridePixels: 0 })).toBe(false);
    expect(isCharacterProfile({ ...profile, idle: { ...profile.idle, file: '../idle.png' } })).toBe(false);
    expect(isCharacterProfile(null)).toBe(false);
  });
  it('utilise les déplacements réels dans les quatre directions', () => {
    for (const [dx, dy, direction] of [[8,0,'east'],[-8,0,'west'],[0,-8,'north'],[0,8,'south']] as const) {
      const p = new CharacterMotion(2, profile); p.update(100,100,.1); p.update(100+dx,100+dy,.1);
      expect(p.direction).toBe(direction); expect(p.moving).toBe(true); expect(p.facing).toBe(direction);
    }
  });
  it('stabilise les diagonales et accepte une nouvelle dominante nette', () => {
    expect(dominantDirection(1,1.05,'east')).toBe('east');
    expect(dominantDirection(1.05,1,'south')).toBe('south');
    expect(dominantDirection(1,1.4,'east')).toBe('south');
    expect(dominantDirection(-1.4,-1,'south')).toBe('west');
    expect(dominantDirection(-2,0,'east')).toBe('west');
  });
  it('arrête immédiatement la marche et conserve la dernière orientation', () => {
    const p = new CharacterMotion(4, profile); p.update(0,0,.1); p.update(-4,0,.1);
    const phase = p.phase; p.update(-4,0,.01);
    expect(p.moving).toBe(false); expect(p.facing).toBe('west'); expect(p.frame).toBe(6); expect(p.phase).toBe(phase);
    p.update(-8,0,.1); expect(p.moving).toBe(true); expect(p.phase).not.toBe(phase);
  });
  it('synchronise le cycle à la distance indépendamment de la fréquence de rendu et de la vitesse', () => {
    const a = new CharacterMotion(3, profile), b = new CharacterMotion(3, profile);
    a.update(0,0,.1); b.update(0,0,.1);
    a.update(24,0,.3);
    for (let x=2; x<=24; x+=2) b.update(x,0,.02);
    expect(a.phase).toBeCloseTo(b.phase, 10); expect(a.frame).toBe(b.frame);
    const phase = a.phase; a.update(56,0,.4); expect(a.phase).toBeCloseTo(phase, 10);
  });
  it('respecte les durées des frames, les pauses et les téléportations', () => {
    expect(frameAtPhase(.1,[100,300])).toBe(0); expect(frameAtPhase(.5,[100,300])).toBe(1);
    const p = new CharacterMotion(6, profile); p.update(0,0,.1); p.update(8,0,.1);
    const before = [p.phase,p.frame,p.moving,p.facing]; p.update(8,0,0);
    expect([p.phase,p.frame,p.moving,p.facing]).toEqual(before);
    p.rebase(); p.update(800,800,.1); expect(p.phase).toBe(before[0]); expect(p.moving).toBe(false);
    p.update(1800,800,.1); expect(p.phase).toBe(before[0]); expect(p.moving).toBe(false);
  });
  it('oriente les sprites statiques vers le travail avec les huit orientations', () => {
    const vectors = [[0,1],[1,1],[1,0],[1,-1],[0,-1],[-1,-1],[-1,0],[-1,1]];
    vectors.forEach(([x,y],i) => {
      expect(facingToward(x,y)).toBe(profile.idle.orientations[i]);
      const p = new CharacterMotion(1, profile); p.update(10,10,.1,10+x,10+y);
      expect(p.frame).toBe(i); expect(p.moving).toBe(false);
    });
  });
  it('désynchronise les individus sans hasard et ne modifie aucune donnée sauvegardée', () => {
    const state = initialState(17), json = JSON.stringify(state), random = vi.spyOn(Math,'random');
    const poses = Array.from({length:100},(_,id) => new CharacterMotion(id,profile));
    expect(new Set(poses.map(p=>p.phase)).size).toBe(100);
    poses.forEach(p=>{p.update(0,0,.1);p.update(16,0,.2);});
    expect(new Set(poses.map(p=>p.frame)).size).toBe(8); expect(random).not.toHaveBeenCalled(); random.mockRestore();
    expect(JSON.stringify(state)).toBe(json);
  });
  it('positionne les cargaisons sous le visage et derrière les humains vers le nord', () => {
    expect(CARGO_ANCHORS.east.x).toBeGreaterThan(0); expect(CARGO_ANCHORS.west.x).toBeLessThan(0);
    expect(CARGO_ANCHORS.north.depth).toBeLessThan(4); expect(CARGO_ANCHORS.south.depth).toBeGreaterThan(4);
    Object.values(CARGO_ANCHORS).forEach(a=>expect(a.y-6).toBeGreaterThan(-22));
  });
});
