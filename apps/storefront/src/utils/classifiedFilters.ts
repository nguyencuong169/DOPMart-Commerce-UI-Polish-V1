import { CLASSIFIED_TYPES, type ClassifiedType } from './classifiedRules';

/** Everything that narrows the board, mirrored in the address so a filtered board survives a reload and can be shared. */
export interface BoardFilters { view: 'new' | 'hot' | 'mine'; type: 'all' | ClassifiedType; tag: string; author: string; query: string }
type Query = Record<string, unknown>;

const slug = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, '-');
const VIEWS = new Map<unknown, BoardFilters['view']>([['xu-huong', 'hot'], ['cua-toi', 'mine']]);
const KEYS = ['xem', 'muc', 'the', 'nguoi', 'tim'];
const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

export function filtersFromQuery(query: Query): BoardFilters {
  const tag = text(query.the, 24);
  return {
    view: VIEWS.get(query.xem) ?? 'new',
    type: CLASSIFIED_TYPES.find(t => slug(t) === query.muc) ?? 'all',
    tag: /^[\p{L}\p{N}_]{2,24}$/u.test(tag) ? tag : '',
    author: text(query.nguoi, 80),
    query: text(query.tim, 80),
  };
}

/** Keeps unrelated parameters, drops defaults, so a plain board stays `/rao-vat`. */
export function filtersToQuery(filters: BoardFilters, current: Query = {}): Query {
  const next: Query = Object.fromEntries(Object.entries(current).filter(([key]) => !KEYS.includes(key)));
  if (filters.view !== 'new') next.xem = filters.view === 'hot' ? 'xu-huong' : 'cua-toi';
  if (filters.type !== 'all') next.muc = slug(filters.type);
  if (filters.tag) next.the = filters.tag;
  if (filters.author) next.nguoi = filters.author;
  if (filters.query.trim()) next.tim = filters.query.trim().slice(0, 80);
  return next;
}
