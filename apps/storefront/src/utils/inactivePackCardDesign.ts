// V1 / V2 have separate card presentation and do not load V3 motifs.
export function packCardPaint(_product?: unknown): undefined { return undefined; }
export function packCardMotif(_product?: unknown): undefined { return undefined; }
export function packCardWord(_product?: unknown): undefined { return undefined; }
export function packComboStagePaint(_items?: unknown): undefined { return undefined; }

export function arrangeComboCardPacks<T>(items: readonly T[]): T[] { return [...items]; }
