import type { StagePaint } from '../design-v3/packTone';

/** V1 and V2 keep their own card colours; only the V3 build reads the real pack colour. */
export function stageTone(_product?: unknown): StagePaint | undefined {
  return undefined;
}
export function stageTones(_products?: unknown): StagePaint[] {
  return [];
}
