import { CONFIG as C } from './config';
export function wheelZoom(current: number, delta: number): number {
  return Math.max(C.zoomMin, Math.min(C.zoomMax, current * Math.exp(-delta * C.zoomWheelRate)));
}
