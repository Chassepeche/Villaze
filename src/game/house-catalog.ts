import { discoverHouseVariants } from './house-appearance';
/** Filename discovery only. Phaser separately excludes failed loads and wrong sizes. */
export const HOUSE_VARIANTS = discoverHouseVariants(Object.keys(import.meta.glob('/public/assets/buildings/house*.png'))
  .map(path => path.replace('/public', '')));
