// Pure ranking and #tag helpers for the office board. V1, V3 and V43 all read from here so they rank alike.
export interface Engaged { likeCount: number; commentCount: number }
type Titled = { title: string; body: string }

/** Engagement a post has earned; a reply says more than a heart. */
export const classifiedEngagement = (p: Engaged) => p.likeCount + p.commentCount * 2;

/** Trending score: engagement decays with age (gravity 1.4), so last week's hit cannot sit on top forever. */
export function classifiedHotScore(p: Engaged & { created: number }, now = Date.now()): number {
  const engagement = classifiedEngagement(p);
  if (engagement <= 0) return 0;
  const hours = Math.max(0, (now - p.created) / 3_600_000);
  return engagement / Math.pow(hours + 2, 1.4);
}

/** Engagement a post needs before it can be called Hot (for example two replies and a heart). */
export const HOT_MIN_ENGAGEMENT = 4;
/** One Hot flag per this many posts on the board, so the flag stays rare; never more than three. */
export const HOT_POSTS_PER_FLAG = 5;
/** Ids of the posts that earn a Hot flag: the best trending scores among posts with real engagement. */
export function hotPostIds(posts: readonly (Engaged & { id: string; created: number })[], now = Date.now()): Set<string> {
  const room = Math.min(3, Math.max(1, Math.floor(posts.length / HOT_POSTS_PER_FLAG)));
  return new Set(posts.filter(p => classifiedEngagement(p) >= HOT_MIN_ENGAGEMENT)
    .sort((a, b) => classifiedHotScore(b, now) - classifiedHotScore(a, now) || b.created - a.created)
    .slice(0, room).map(p => p.id));
}

const TAG = /(^|[^\p{L}\p{N}_#])#([\p{L}\p{N}_]{2,24})/gu;
const tagKey = (tag: string) => tag.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();
/** Lower-cased #tags written in a post, without accents so #meohay and #mẹohay count as one. */
export function classifiedTags(post: Titled): string[] {
  const found = new Set<string>();
  for (const m of `${post.title} ${post.body}`.matchAll(TAG)) found.add(tagKey(m[2]!));
  return [...found];
}
export interface TagCount { tag: string; count: number }
/** Most used tags across the given posts, busiest first. */
export function trendingTags(posts: readonly Titled[], limit = 6): TagCount[] {
  const counts = new Map<string, number>();
  for (const post of posts) for (const tag of classifiedTags(post)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag)).slice(0, limit);
}
export type BodyPart = { text: string; tag?: string };
/** Splits post text so #tags can render as buttons while everything else stays plain text. */
export function classifiedBodyParts(text: string): BodyPart[] {
  const parts: BodyPart[] = [];
  let last = 0;
  for (const m of text.matchAll(TAG)) {
    const start = (m.index ?? 0) + m[1]!.length;
    if (start > last) parts.push({ text: text.slice(last, start) });
    parts.push({ text: `#${m[2]}`, tag: tagKey(m[2]!) });
    last = start + 1 + m[2]!.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}
export interface TopAuthor { author: string; posts: number; hearts: number }
/** Authors whose posts earned the most engagement; people with no engagement are left out. */
export function topAuthors(posts: readonly (Engaged & { author: string })[], limit = 3): TopAuthor[] {
  const by = new Map<string, TopAuthor & { score: number }>();
  for (const p of posts) {
    const row = by.get(p.author) ?? { author: p.author, posts: 0, hearts: 0, score: 0 };
    row.posts += 1; row.hearts += p.likeCount; row.score += classifiedEngagement(p);
    by.set(p.author, row);
  }
  return [...by.values()].filter(r => r.score > 0).sort((a, b) => b.score - a.score || b.posts - a.posts || a.author.localeCompare(b.author))
    .slice(0, limit).map(({ author, posts: n, hearts }) => ({ author, posts: n, hearts }));
}


/** Scoring shown to everyone on the board, so nobody has to guess how the ranking works. */
export const BOARD_POINTS = { post: 5, like: 1, comment: 2 } as const;
export interface Standing { author: string; posts: number; hearts: number; comments: number; points: number }
/** Weekly standings: points for each post, plus points for every like and reply it received. */
export function leaderboard(posts: readonly (Engaged & { author: string })[], limit = 5): Standing[] {
  const by = new Map<string, Standing>();
  for (const p of posts) {
    const row = by.get(p.author) ?? { author: p.author, posts: 0, hearts: 0, comments: 0, points: 0 };
    row.posts += 1; row.hearts += p.likeCount; row.comments += p.commentCount;
    row.points += BOARD_POINTS.post + p.likeCount * BOARD_POINTS.like + p.commentCount * BOARD_POINTS.comment;
    by.set(p.author, row);
  }
  return [...by.values()].sort((a, b) => b.points - a.points || b.posts - a.posts || a.author.localeCompare(b.author)).slice(0, limit);
}
export interface RecentAuthor { author: string; posts: number; latest: number }
/** People who posted lately, most recent first; the "stories" row on the board. */
export function recentAuthors(posts: readonly { author: string; created: number }[], now = Date.now(), hours = 48, limit = 8): RecentAuthor[] {
  const since = now - hours * 3_600_000;
  const by = new Map<string, RecentAuthor>();
  for (const p of posts) {
    if (p.created < since) continue;
    const row = by.get(p.author) ?? { author: p.author, posts: 0, latest: 0 };
    row.posts += 1; row.latest = Math.max(row.latest, p.created);
    by.set(p.author, row);
  }
  return [...by.values()].sort((a, b) => b.latest - a.latest || a.author.localeCompare(b.author)).slice(0, limit);
}
