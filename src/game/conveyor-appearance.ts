import { opposite, type Direction } from './automation';
/** Inputs are cell sides, not travel vectors. Source corner flows west -> north. */
export function conveyorAppearance(output: Direction, inputs: readonly Direction[]) {
  const entry = inputs.length === 1 ? inputs[0] : opposite(output);
  if (entry === output || entry === opposite(output)) {
    return { clip: 'straight' as const, rotation: ((output + 3) % 4) * Math.PI / 2, reverse: false };
  }
  const reverse = entry === (output + 1) % 4;
  return { clip: 'corner' as const, rotation: ((output + (reverse ? 1 : 0)) % 4) * Math.PI / 2, reverse };
}
