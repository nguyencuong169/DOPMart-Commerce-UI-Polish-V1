/** Comments mention colleagues as @[Full name]; the API pings people already in the post, up to three. */
export type MentionPart = { text: string; mention?: boolean };
const TOKEN = /@\[([^[\]\n]{1,60})\]/g;

export const mentionToken = (name: string) => `@[${name.trim()}]`;

/** Splits comment text so @[Name] renders as a highlighted @Name and everything else stays plain. */
export function mentionParts(text: string): MentionPart[] {
  const parts: MentionPart[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    const start = m.index ?? 0, name = m[1]!.trim();
    if (!name) continue;
    if (start > last) parts.push({ text: text.slice(last, start) });
    parts.push({ text: `@${name}`, mention: true });
    last = start + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

/** The "@xyz" the writer is typing at the very end of the box, or null when they are not mentioning anyone. */
export function mentionQuery(text: string): string | null {
  const at = text.lastIndexOf('@');
  if (at < 0 || (at > 0 && !/\s/.test(text[at - 1]!))) return null;
  const query = text.slice(at + 1);
  return query.length <= 30 && !/[[\]\n]/.test(query) ? query : null;
}

/** Replaces the trailing "@xyz" with a finished mention and a space. */
export function applyMention(text: string, name: string): string {
  const at = text.lastIndexOf('@');
  return `${text.slice(0, at)}${mentionToken(name)} `;
}

export const foldMention = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
/** Up to five colleagues whose name contains what was typed, best (prefix) matches first. */
export function mentionMatches(names: readonly string[], query: string, limit = 5): string[] {
  const q = foldMention(query.trim());
  const unique = [...new Set(names)];
  const hits = unique.filter(n => foldMention(n).includes(q));
  return hits.sort((a, b) => Number(!foldMention(a).startsWith(q)) - Number(!foldMention(b).startsWith(q))).slice(0, limit);
}

export type MentionPerson = { name: string; ref?: string; source?: string };
export function classifiedMentionOptions(people: readonly MentionPerson[], query: string) {
  const q = foldMention(query.trim());
  const unique = new Map<string, MentionPerson>();
  for (const entry of people) {
    const name = entry.name.trim();
    if (!name || name.length > 60 || /[\[\]\n]/.test(name)) continue;
    const key = entry.ref ?? 'name:' + name;
    if (!unique.has(key)) unique.set(key, { ...entry, name });
  }
  const entries = [...unique.entries()];
  const counts = new Map<string, number>();
  const sourceCounts = new Map<string, number>();
  const sourceKey = (entry: MentionPerson) => JSON.stringify([entry.name, entry.source]);
  for (const [, entry] of entries) {
    counts.set(entry.name, (counts.get(entry.name) ?? 0) + 1);
    const key = sourceKey(entry);
    sourceCounts.set(key, (sourceCounts.get(key) ?? 0) + 1);
  }
  return entries
    .filter(([, entry]) => foldMention(entry.name).includes(q))
    .sort(([, a], [, b]) => Number(!foldMention(a.name).startsWith(q)) - Number(!foldMention(b.name).startsWith(q)))
    .slice(0, 5)
    .map(([key, entry]) => ({
      ...entry, key,
      hint: counts.get(entry.name)! > 1
        ? [entry.source, sourceCounts.get(sourceKey(entry))! > 1 && entry.ref ? '#' + entry.ref.slice(0, 6) : ''].filter(Boolean).join(' · ')
        : '',
    }));
}
