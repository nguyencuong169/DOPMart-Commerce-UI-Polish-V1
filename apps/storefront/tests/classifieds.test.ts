import { describe, expect, it } from 'vitest';
import { CLASSIFIED_DETAIL, CLASSIFIED_TYPES, commentThreads, classifiedCommentOperation, detailSpec, CONTACT_FALLBACK, classifiedAgo, classifiedShortName, classifiedBodyParts, classifiedHotScore, classifiedRemaining, hotPostIds, leaderboard, recentAuthors, classifiedState, draftError, needsContact, newClassifiedRequestId, topAuthors, trendingTags, trimDraft } from '../src/services/classifieds';

const ok = { type: 'Cần bán', title: 'Bàn phím cơ', body: 'Còn mới 95%', contact: 'Tầng 3, bàn B02', detail: '300.000đ' };

describe('classifieds draft', () => {
  it('accepts a complete draft and trims it', () => {
    expect(draftError(ok)).toBe('');
    expect(trimDraft({ ...ok, title: '  Bàn phím  ' }).title).toBe('Bàn phím');
  });
  it('names the first invalid field', () => {
    expect(draftError({ ...ok, type: 'Khác' })).toMatch(/loại tin/);
    expect(draftError({ ...ok, title: '   ' })).toMatch(/tiêu đề/i);
    expect(draftError({ ...ok, title: 'a'.repeat(71) })).toMatch(/70/);
    expect(draftError({ ...ok, body: 'a'.repeat(501) })).toMatch(/500/);
    expect(draftError({ ...ok, contact: '' })).toMatch(/liên hệ/);
    expect(draftError({ ...ok, contact: 'a'.repeat(86) })).toMatch(/85/);
  });
  it('reuses one key for the exact comment intent, but never for changed text, target or mentions', () => {
    const a=classifiedCommentOperation(undefined,'  Xin chào ','root',['b','a']);
    expect(classifiedCommentOperation(a,'Xin chào','root',['a','b'])).toBe(a);
    expect(classifiedCommentOperation(a,'Xin chào khác','root',['a','b']).requestId).not.toBe(a.requestId);
    expect(classifiedCommentOperation(a,'Xin chào','other',['a','b']).requestId).not.toBe(a.requestId);
    expect(classifiedCommentOperation(a,'Xin chào','root',['a']).requestId).not.toBe(a.requestId);
  });
  it('creates request ids the API accepts', () => {
    const id = newClassifiedRequestId();
    expect(id).toMatch(/^[a-zA-Z0-9_-]{24,64}$/);
    expect(newClassifiedRequestId()).not.toBe(id);
  });
});

describe('classifieds lifetime', () => {
  const now = Date.UTC(2026, 11, 20, 12);
  it('reports closed states before the countdown', () => {
    expect(classifiedState({ ended: true, expired: true })).toBe('ended');
    expect(classifiedRemaining({ ended: false, expired: true, until: now - 1 }, now)).toBe('Đã hết hạn');
    expect(classifiedRemaining({ ended: true, expired: false, until: now + 9e9 }, now)).toBe('Đã kết thúc');
  });
  it('counts a partial day until the last 24 hours, including a newly published post', () => {
    expect(classifiedRemaining({ until: now + 7 * 86_400_000 - 1 }, now)).toBe('Còn 7 ngày');
    expect(classifiedRemaining({ until: now + 3 * 86_400_000 }, now)).toBe('Còn 3 ngày');
    expect(classifiedRemaining({ until: now + 86_400_000 }, now)).toBe('Còn 24 giờ');
    expect(classifiedRemaining({ until: now }, now)).toBe('Đã hết hạn');
    expect(classifiedRemaining({ ended: false, expired: false, until: now + 3 * 86_400_000 + 5 }, now)).toBe('Còn 4 ngày');
    expect(classifiedRemaining({ ended: false, expired: false, until: now + 5 * 3_600_000 + 5 }, now)).toBe('Còn 5 giờ');
    expect(classifiedRemaining({ ended: false, expired: false, until: now + 30 * 60_000 }, now)).toBe('Còn dưới 1 giờ');
  });
});

describe('classifieds social feed', () => {
  it('offers the eight categories', () => {
    expect([...CLASSIFIED_TYPES]).toEqual(['Cần bán', 'Cần mua', 'Trao đổi', 'Tặng đồ', 'Chia sẻ', 'Tìm đồ thất lạc', 'Âm nhạc', 'Ăn uống']);
  });
  it('asks for contact only on trade-style categories', () => {
    for (const t of ['Cần bán', 'Cần mua', 'Trao đổi', 'Tặng đồ', 'Tìm đồ thất lạc']) expect(needsContact(t)).toBe(true);
    for (const t of ['Chia sẻ', 'Âm nhạc', 'Ăn uống']) expect(needsContact(t)).toBe(false);
  });
  it('fills the contact fallback for social categories only', () => {
    const social = { type: 'Âm nhạc', title: 'Hát acoustic', body: 'Chiều thứ Sáu', contact: '', detail: '' };
    expect(trimDraft(social).contact).toBe(CONTACT_FALLBACK);
    expect(draftError(social)).toBe('');
    expect(draftError({ ...social, type: 'Cần bán', detail: '90k' })).toMatch(/liên hệ/);
  });
  it('words the post age like a feed', () => {
    const now = Date.UTC(2026, 11, 20, 12);
    expect(classifiedAgo(now - 20_000, now)).toBe('Vừa xong');
    expect(classifiedAgo(now - 5 * 60_000, now)).toBe('5 phút trước');
    expect(classifiedAgo(now - 2 * 3_600_000, now)).toBe('2 giờ trước');
    expect(classifiedAgo(now - 30 * 3_600_000, now)).toBe('Hôm qua');
    expect(classifiedAgo(now - 3 * 86_400_000, now)).toBe('3 ngày trước');
  });
});

describe('classifieds trending', () => {
  const now = Date.UTC(2026, 11, 20, 12);
  const post = (likeCount: number, commentCount: number, hoursAgo: number) => ({ likeCount, commentCount, created: now - hoursAgo * 3_600_000 });
  it('keeps Hot rare: real engagement only, one flag per five posts, three at most', () => {
    const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, ...post(i % 2 ? 1 : 5, i % 2 ? 0 : 1, i + 1) }));
    // 8 posts: room for one flag, and the 1-heart posts never qualify.
    expect([...hotPostIds(rows(8), now)]).toEqual(['p0']);
    expect(hotPostIds(rows(12), now).size).toBe(2);
    expect(hotPostIds(rows(40), now).size).toBe(3);
    expect(hotPostIds([{ id: 'quiet', ...post(3, 0, 1) }], now).size).toBe(0);
  });
  it('scores a reply above a heart and ignores quiet posts', () => {
    expect(classifiedHotScore(post(0, 0, 1), now)).toBe(0);
    expect(classifiedHotScore(post(0, 1, 1), now)).toBeGreaterThan(classifiedHotScore(post(1, 0, 1), now));
  });
  it('lets a fresh post overtake an older one with the same engagement', () => {
    expect(classifiedHotScore(post(3, 1, 2), now)).toBeGreaterThan(classifiedHotScore(post(3, 1, 72), now));
  });
  it('reads tags without accents and ignores lone # or mid-word #', () => {
    const rows = [
      { title: 'Kèo hát', body: 'Rủ nhau #Acoustic và #chiềuthứsáu nhé' },
      { title: 'Mẹo', body: '#acoustic lần nữa, mã#abc, C# và # trống' },
    ];
    expect(trendingTags(rows)).toEqual([{ tag: 'acoustic', count: 2 }, { tag: 'chieuthusau', count: 1 }]);
  });
  it('splits a body into text and tag parts that rebuild the original', () => {
    const text = '#goichung chốt lúc 15h #anvat!';
    const parts = classifiedBodyParts(text);
    expect(parts.map(p => p.text).join('')).toBe(text);
    expect(parts.filter(p => p.tag).map(p => p.tag)).toEqual(['goichung', 'anvat']);
  });
  it('ranks authors by engagement and leaves out quiet ones', () => {
    const rows = [
      { author: 'An', likeCount: 1, commentCount: 0 }, { author: 'Bình', likeCount: 0, commentCount: 3 },
      { author: 'An', likeCount: 1, commentCount: 1 }, { author: 'Chi', likeCount: 0, commentCount: 0 },
    ];
    expect(topAuthors(rows)).toEqual([{ author: 'Bình', posts: 1, hearts: 0 }, { author: 'An', posts: 2, hearts: 2 }]);
  });
});

describe('classifieds standings', () => {
  it('awards 5 per post, 1 per like and 2 per reply, and keeps quiet posters on the board', () => {
    const rows = [
      { author: 'An', likeCount: 2, commentCount: 1 }, { author: 'An', likeCount: 0, commentCount: 0 },
      { author: 'Bình', likeCount: 0, commentCount: 0 },
    ];
    expect(leaderboard(rows)).toEqual([
      { author: 'An', posts: 2, hearts: 2, comments: 1, points: 5 + 2 + 2 + 5 },
      { author: 'Bình', posts: 1, hearts: 0, comments: 0, points: 5 },
    ]);
  });
  it('lists recent posters newest first and drops old ones', () => {
    const now = Date.UTC(2026, 11, 20, 12), h = 3_600_000;
    const rows = [{ author: 'An', created: now - 30 * h }, { author: 'Bình', created: now - 2 * h }, { author: 'An', created: now - 5 * h }, { author: 'Chi', created: now - 60 * h }];
    expect(recentAuthors(rows, now)).toEqual([{ author: 'Bình', posts: 1, latest: now - 2 * h }, { author: 'An', posts: 2, latest: now - 5 * h }]);
  });
});

describe('chuyên mục fields and comment threads', () => {
  const base = { title: 'Tiêu đề', body: 'Nội dung', contact: 'Tầng 3', detail: '' };
  it('requires the detail line only where the category needs it', () => {
    for (const type of ['Cần bán', 'Trao đổi', 'Tìm đồ thất lạc']) expect(draftError({ ...base, type })).toMatch(/^Nhập /);
    for (const type of ['Cần mua', 'Tặng đồ', 'Âm nhạc', 'Ăn uống', 'Chia sẻ']) expect(draftError({ ...base, type, contact: type === 'Chia sẻ' ? '' : 'Tầng 3' })).toBe('');
    expect(draftError({ ...base, type: 'Cần bán', detail: 'Thương lượng' })).toBe('');
    expect(draftError({ ...base, type: 'Cần bán', detail: 'a'.repeat(81) })).toMatch(/80/);
  });
  it('drops the detail line for a category that has none', () => {
    expect(trimDraft({ ...base, type: 'Chia sẻ', detail: ' giá 1 triệu ' }).detail).toBe('');
    expect(trimDraft({ ...base, type: 'Cần bán', detail: ' 90k ' }).detail).toBe('90k');
  });
  it('describes every category except the plain-talk one', () => {
    for (const t of CLASSIFIED_TYPES) expect(!!detailSpec(t)).toBe(t !== 'Chia sẻ');
    expect(Object.keys(CLASSIFIED_DETAIL)).toHaveLength(CLASSIFIED_TYPES.length - 1);
  });
  it('nests replies under their comment and keeps orphans visible', () => {
    const c = (id: string, parentId: string | null) => ({ id, author: 'An', own: false, body: id, created: 0, parentId, likeCount: 0, liked: false });
    const threads = commentThreads([c('a', null), c('b', 'a'), c('c', null), c('d', 'a'), c('e', 'gone')]);
    expect(threads.map(t => [t.comment.id, t.replies.map(r => r.id)])).toEqual([['a', ['b', 'd']], ['c', []], ['e', []]]);
  });

  it('shortens names for tight rows', () => {
    expect(classifiedShortName('Khách hàng kiểm thử 01')).toBe('thử 01');
    expect(classifiedShortName('Nguyễn Văn An')).toBe('An');
    expect(classifiedShortName('An')).toBe('An');
    expect(classifiedShortName(' Đồng nghiệp ')).toBe('Đồng nghiệp');
    expect(classifiedShortName('Người mua')).toBe('Người mua');
  });
});
