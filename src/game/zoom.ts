import { CONFIG as C } from './config';
export function wheelZoom(current: number, delta: number): number {
  return Math.max(C.zoomMin, Math.min(C.zoomMax, current * Math.exp(-delta * C.zoomWheelRate)));
}

/** Camera bounds include exterior only when the viewport is larger than the map.
 * This centres that axis without changing a single world or gameplay coordinate.
 */
export function cameraAxisBounds(worldSize: number, viewportPixels: number, zoom: number) {
  const visible = viewportPixels / zoom;
  return visible > worldSize ? { start: (worldSize - visible) / 2, size: visible } : { start: 0, size: worldSize };
}
