import type { StorageLike } from './storage';
export const UI_KEY = 'villaze-ui';
export function loadGridPreference(storage: StorageLike): boolean {
  try { const settings = JSON.parse(storage.getItem(UI_KEY) ?? 'null'); return typeof settings?.gridVisible === 'boolean' ? settings.gridVisible : false; }
  catch { return false; }
}
export function saveGridPreference(storage: StorageLike, visible: boolean): boolean {
  try { storage.setItem(UI_KEY, JSON.stringify({ gridVisible: visible })); return true; }
  catch { return false; }
}
