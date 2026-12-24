/** CSS is the single source for the DOM and Phaser interface colors. */
export function uiColor(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim();
}
export function uiColorNumber(name: string): number {
  return Number.parseInt(uiColor(name).slice(1), 16);
}
