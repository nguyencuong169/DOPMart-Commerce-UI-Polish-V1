export type WishRow = { productId: string };

export function validWishlist(rows: WishRow[]) {
  if (!Array.isArray(rows) || rows.some(row => !row || typeof row.productId !== 'string' || !row.productId)) {
    throw Error('Chưa tải được danh sách yêu thích.');
  }
  return rows;
}

type WishlistChange = {
  id: string;
  expected: boolean | undefined;
  verifyOnly?: boolean;
  current: () => boolean;
  read: () => Promise<WishRow[]>;
  write: (method: 'PUT' | 'DELETE') => Promise<unknown>;
};

/** One click can issue at most one write. Refresh a stale view without inverting it. */
export async function changeWishlist({ id, expected, verifyOnly, current, read, write }: WishlistChange) {
  const check = () => { if (!current()) throw Error('Phiên đã thay đổi.'); };
  const contains = (rows: WishRow[]) => rows.some(row => row.productId === id);
  check();
  const before = validWishlist(await read());
  check();
  const saved = contains(before);
  if (verifyOnly || (expected !== undefined && saved !== expected)) {
    return { outcome: 'refreshed', saved, rows: before } as const;
  }

  let acknowledged = false;
  try {
    await write(saved ? 'DELETE' : 'PUT');
    acknowledged = true;
  } catch (error) {
    const status = (error as { status?: number })?.status;
    if (status && status !== 408 && status < 500) throw error;
  }
  check();
  let rows: WishRow[];
  try {
    rows = validWishlist(await read());
  } catch {
    check();
    // Acknowledgement confirms only this product if refreshing the list fails.
    return acknowledged
      ? { outcome: 'confirmed', saved: !saved, rows: null } as const
      : { outcome: 'unknown', saved, rows: null } as const;
  }
  check();
  const actual = contains(rows);
  return { outcome: actual !== saved ? 'confirmed' : 'unknown', saved: actual, rows } as const;
}
