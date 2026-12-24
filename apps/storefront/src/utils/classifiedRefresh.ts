interface Post { id: string; own: boolean }
interface Snapshot<P extends Post> { entries: P[]; mine: P[]; hiddenCount: number }

/**
 * A background refresh must not move the post someone is reading. Posts already on screen take their new
 * totals in place and removed ones go; colleagues' new posts wait and are only counted.
 */
export function holdNewPosts<P extends Post>(current: Snapshot<P>, next: Snapshot<P>): { snapshot: Snapshot<P>; waiting: number } {
  if (!current.entries.length) return { snapshot: next, waiting: 0 };
  const known = new Set(current.entries.map(p => p.id));
  const latest = new Map(next.entries.map(p => [p.id, p]));
  const own = next.entries.filter(p => p.own && !known.has(p.id));
  const kept = current.entries.flatMap(p => latest.get(p.id) ?? []);
  return {
    snapshot: { ...next, entries: [...own, ...kept] },
    waiting: next.entries.filter(p => !p.own && !known.has(p.id)).length,
  };
}
