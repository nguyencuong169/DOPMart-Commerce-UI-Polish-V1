import { beforeEach, describe, expect, it, vi } from 'vitest';
import { contactAction, contactPhone } from '../src/utils/classifiedContact';
import { dropDraft, readDraft, saveDraft, readPendingCreate, savePendingCreate, clearPendingCreate, readPendingComment, savePendingComment, clearPendingComment } from '../src/utils/classifiedDraftStore';
import { filtersFromQuery, filtersToQuery } from '../src/utils/classifiedFilters';
import { holdNewPosts } from '../src/utils/classifiedRefresh';

describe('contact action', () => {
  it('links a Vietnamese phone number from its digits only', () => {
    expect(contactPhone('Zalo +84 912.345.678')).toBe('0912345678');
    expect(contactAction('Cần bán', 'Zalo 0912 345 678')).toEqual({ label: 'Nhắn Zalo', href: 'https://zalo.me/0912345678' });
    expect(contactAction('Cần bán', '0912345678')).toEqual({ label: 'Gọi điện', href: 'tel:0912345678' });
    expect(contactAction('Cần mua', 'hang.le@dop.vn')).toEqual({ label: 'Gửi email', href: 'mailto:hang.le@dop.vn' });
  });
  it('never turns other text into a link', () => {
    for (const text of ['Tầng 3, bàn A05', 'javascript:alert(1)', 'https://zalo.me/abc', 'Mã 123456789012345']) {
      expect(contactAction('Tặng đồ', text)).toEqual({ label: 'Hỏi nhận' });
    }
    expect(contactAction('Chia sẻ', 'Nhắn trong bình luận')).toBeNull();
  });
});

describe('board filters in the address', () => {
  const plain = { view: 'new', type: 'all', tag: '', author: '', query: '' } as const;
  it('round-trips every filter and keeps unrelated parameters', () => {
    const filters = { view: 'hot', type: 'Tìm đồ thất lạc', tag: 'thexe', author: 'Lê Thị Thu Hà', query: 'thẻ xe' } as const;
    const query = filtersToQuery(filters, { ui: 'v3', muc: 'can-ban' });
    expect(query).toEqual({ ui: 'v3', xem: 'xu-huong', muc: 'tim-do-that-lac', the: 'thexe', nguoi: 'Lê Thị Thu Hà', tim: 'thẻ xe' });
    expect(filtersFromQuery(query)).toEqual(filters);
  });
  it('drops defaults and ignores values it does not know', () => {
    expect(filtersToQuery(plain, { muc: 'can-ban', xem: 'cua-toi' })).toEqual({});
    expect(filtersFromQuery({ xem: 'constructor', muc: 'khac', the: '<b>', nguoi: ['a'], tim: null })).toEqual(plain);
  });
});

describe('background refresh', () => {
  const post = (id: string, own = false, likes = 0) => ({ id, own, likes });
  const board = (entries: ReturnType<typeof post>[]) => ({ entries, mine: [], hiddenCount: 0 });
  it('updates posts in place, drops removed ones and only counts new ones', () => {
    const { snapshot, waiting } = holdNewPosts(board([post('a'), post('b'), post('c')]), board([post('new'), post('c', false, 4), post('a')]));
    expect(snapshot.entries).toEqual([post('a'), post('c', false, 4)]);
    expect(waiting).toBe(1);
  });
  it('shows the first posts of an empty board and the reader’s own posts at once', () => {
    expect(holdNewPosts(board([]), board([post('a')]))).toEqual({ snapshot: board([post('a')]), waiting: 0 });
    expect(holdNewPosts(board([post('a')]), board([post('mine', true), post('a')])).snapshot.entries.map(p => p.id)).toEqual(['mine', 'a']);
  });
});

describe('post draft', () => {
  const draft = { type: 'Cần bán', title: 'Màn hình', body: '', contact: '', detail: '' };
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v), removeItem: (k: string) => kept.delete(k) });
  });
  it('comes back only for its writer and only for seven days', () => {
    saveDraft('vy@dop.vn', draft, 1_000);
    expect(readDraft('vy@dop.vn', 2_000)).toEqual({ draft, savedAt: 1_000 });
    expect(readDraft('ha@dop.vn', 2_000)).toBeNull();
    expect(readDraft('vy@dop.vn', 1_000 + 8 * 86_400_000)).toBeNull();
  });
  it('is dropped when emptied or posted, never by another colleague', () => {
    saveDraft('vy@dop.vn', draft, 1_000);
    dropDraft('ha@dop.vn');
    expect(readDraft('vy@dop.vn', 2_000)).not.toBeNull();
    saveDraft('vy@dop.vn', { ...draft, title: ' ' }, 1_500);
    expect(readDraft('vy@dop.vn', 2_000)).toBeNull();
  });
  it('keeps the submitted create key separate from edited or removed draft text', () => {
    const pending={requestId:'a'.repeat(36),draft};
    expect(savePendingCreate('vy@dop.vn',pending)).toBe(true);
    saveDraft('vy@dop.vn',{...draft,title:'Khác'});
    dropDraft('vy@dop.vn');
    expect(readPendingCreate('vy@dop.vn')).toEqual(pending);
    expect(readPendingCreate('other@dop.vn')).toBeNull();
    clearPendingCreate('vy@dop.vn','b'.repeat(36));
    expect(readPendingCreate('vy@dop.vn')).toEqual(pending);
    clearPendingCreate('vy@dop.vn',pending.requestId);
    expect(readPendingCreate('vy@dop.vn')).toBeNull();
  });
  it('survives a broken or blocked store', () => {
    localStorage.setItem('dop_classified_draft', '{');
    expect(readDraft('vy@dop.vn')).toBeNull();
    vi.stubGlobal('localStorage', undefined);
    expect(() => saveDraft('vy@dop.vn', draft)).not.toThrow();
  });
});

describe('unacknowledged thread comment',()=>{
  it('isolates exact operation by account and post, and clears only its own acknowledged key',()=>{
    const values=new Map<string,string>();
    vi.stubGlobal('sessionStorage',{getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v),removeItem:(k:string)=>values.delete(k)});
    const one={requestId:'a'.repeat(36),intent:JSON.stringify(['Xin chào','root',['m1']])};
    const two={requestId:'b'.repeat(36),intent:JSON.stringify(['Ý khác',null,[]])};
    savePendingComment('owner','post',one);expect(readPendingComment('owner','post')).toEqual(one);
    expect(readPendingComment('other','post')).toBeUndefined();expect(readPendingComment('owner','other')).toBeUndefined();
    savePendingComment('owner','post',two);clearPendingComment('owner','post',one.requestId);
    expect(readPendingComment('owner','post')).toEqual(two);
    clearPendingComment('owner','post',two.requestId);expect(readPendingComment('owner','post')).toBeUndefined();
    vi.unstubAllGlobals();
  });
});
