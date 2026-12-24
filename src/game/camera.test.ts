import { describe, it, expect } from 'vitest';
import { cameraAxisBounds, wheelZoom } from './zoom';

describe('camera V0.4.3', () => {
  it('centre chaque axe dont la carte est plus petite que la vue', () => {
    for (const pixels of [1046, 1584, 2224, 688, 1000, 1360]) {
      for (const zoom of [.2, .5, 1, 3]) {
        const bounds = cameraAxisBounds(3200, pixels, zoom), visible = pixels / zoom;
        if (visible >= 3200) {
          expect(bounds.start + bounds.size / 2).toBeCloseTo(1600);
          expect(bounds.size).toBeCloseTo(visible);
          // Phaser clampX/Y adds (visible - viewportPixels) / 2.
          const scroll = bounds.start + (visible - pixels) / 2;
          expect(scroll + pixels / 2).toBeCloseTo(1600);
        } else expect(bounds).toEqual({ start: 0, size: 3200 });
      }
    }
  });
  it('garde les bornes du monde quand il dépasse la vue, sans changer les zooms', () => {
    expect(cameraAxisBounds(3200, 1000, 1)).toEqual({ start: 0, size: 3200 });
    expect(cameraAxisBounds(3200, 640, .2)).toEqual({ start: 0, size: 3200 });
    expect(wheelZoom(1, 1e5)).toBe(.2); expect(wheelZoom(1, -1e5)).toBe(3);
  });
});
