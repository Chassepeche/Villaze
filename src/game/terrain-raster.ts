import { TERRAIN, TERRAIN_RULES as R } from './terrain-catalog';
import { terrainHash } from './terrain';
export interface TerrainPixels { readonly data: Uint8ClampedArray }

/** Pure pixel selection. Global coordinates guarantee identical results across chunks.
 * Blends material labels between tile centres using deterministic pixel dithering.
 * All output colors are original source pixels; no alpha blends or smoothing.
 */
export function rasterTerrain(data: readonly (readonly number[])[], sources: readonly TerrainPixels[], seed: number,
  startX: number, startY: number, width: number, height: number): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(width * height * 4), tile = R.transition.tilePixels;
  const maxY = data.length - 1, maxX = data[0].length - 1;
  for (let y = 0; y < height; y++) {
    const wy = startY + y, ty = (wy + .5) / tile - .5, iy = Math.floor(ty);
    const fy = ty - iy, v = fy * fy * (3 - 2 * fy);
    for (let x = 0; x < width; x++) {
      const wx = startX + x, tx = (wx + .5) / tile - .5, ix = Math.floor(tx);
      const fx = tx - ix, u = fx * fx * (3 - 2 * fx);
      const h = terrainHash(seed ^ R.transition.ditherSalt, wx, wy);
      const roll = h / 0x100000000;
      let cx = ix, cy = iy;
      const topLeft = (1 - u) * (1 - v), topRight = u * (1 - v);
      if (roll >= topLeft) {
        if (roll < topLeft + topRight) cx++;
        else { cy++; if (roll >= topLeft + topRight + (1 - u) * v) cx++; }
      }
      cx = Math.max(0, Math.min(maxX, cx)); cy = Math.max(0, Math.min(maxY, cy));
      let id = data[cy][cx];
      if (TERRAIN[id].strength < 1 && terrainHash(seed ^ 0x8c17, wx, wy) / 0x100000000 > TERRAIN[id].strength) id = 0;
      // Repeat-resistant orientations and translations, blended across tile centres.
      const transform = terrainHash(seed ^ 0x421f, cx, cy);
      let sx = (wx + (transform & 31)) & 31, sy = (wy + (transform >>> 5 & 31)) & 31;
      if (transform & 1024) sx = 31 - sx;
      if (transform & 2048) sy = 31 - sy;
      const src = sources[id].data, offset = (sy * tile + sx) * 4, dest = (y * width + x) * 4;
      out[dest] = src[offset]; out[dest + 1] = src[offset + 1]; out[dest + 2] = src[offset + 2]; out[dest + 3] = 255;
    }
  }
  return out;
}
