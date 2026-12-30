// Persist only the identity of the attempted purchase, never a cart snapshot or token.
// A durable marker is written before every potentially committed mutation.
export type MoodRecovery = {
  id: string;
  destination: string;
  picks: [{ productId: string; unitId: string }, { productId: string; unitId: string }];
  confirmed: 0 | 1 | 2;
  uncertain: boolean;
  // Only used on non-secure office HTTP where Web Locks are unavailable.
  activeUntil?: number;
};
export const moodRecoveryKey = (owner: string) => 'dop.home-mood.v1:' + JSON.stringify(owner);
const validPick = (p: unknown): p is MoodRecovery['picks'][0] =>
  !!p && typeof p === 'object' && typeof (p as MoodRecovery['picks'][0]).productId === 'string' &&
  !!(p as MoodRecovery['picks'][0]).productId && typeof (p as MoodRecovery['picks'][0]).unitId === 'string';
export function readMoodRecovery(storage: Pick<Storage,'getItem'>, key: string): MoodRecovery | null {
  const raw = storage.getItem(key);
  if (raw === null) return null;
  const p = JSON.parse(raw) as Partial<MoodRecovery>;
  if (!p || typeof p.id !== 'string' || !p.id || typeof p.destination !== 'string' || !Array.isArray(p.picks) || p.picks.length !== 2 ||
    !p.picks.every(validPick) || p.picks[0].productId === p.picks[1].productId ||
    ![0,1,2].includes(p.confirmed as number) || typeof p.uncertain !== 'boolean' || (p.activeUntil !== undefined && !Number.isSafeInteger(p.activeUntil))) throw Error('Invalid Mood recovery');
  return p as MoodRecovery;
}
export function writeMoodRecovery(storage: Pick<Storage,'getItem'|'setItem'>, key: string, value: MoodRecovery) {
  const raw = JSON.stringify(value);
  storage.setItem(key, raw);
  if (storage.getItem(key) !== raw) throw Error('Mood recovery unavailable');
}
export function clearMoodRecovery(storage: Pick<Storage,'getItem'|'removeItem'>, key: string) {
  storage.removeItem(key);
  if (storage.getItem(key) !== null) throw Error('Mood recovery unavailable');
}
