import { describe, expect, it } from 'vitest';
import { isGroupFinished, groupCreateNotice } from '../src/utils/groupLifecycle';
describe('group cart lifetime', () => {
  it.each(['pending','confirmed','shipping'])('keeps the group active while order is %s', status => {
    expect(isGroupFinished({ status: 'ORDERED', order: { status } })).toBe(false);
  });
  it.each(['completed','cancelled'])('archives the active cart when order is %s', status => {
    expect(isGroupFinished({ status: 'ORDERED', order: { status } })).toBe(true);
  });
  it('archives expired rooms and keeps open or locked rooms', () => {
    expect(isGroupFinished({ status: 'EXPIRED' })).toBe(true);
    for(const status of ['OPEN','LOCKED'])expect(isGroupFinished({status})).toBe(false);
  });
});

describe('group creation feedback', () => {
  it('keeps the exact count for a confirmed initial copy and no warning for zero', () => {
    expect(groupCreateNotice({ inviteCode: 'room', skippedCartLineCount: 2 })).toBe('Đã tạo nhóm. 2 dòng không khả dụng vẫn ở giỏ cá nhân.');
    expect(groupCreateNotice({ inviteCode: 'room', skippedCartLineCount: 0 })).toBe('');
  });
  it('replaces the old error with a truthful recovery notice when the original count is unknown', () => {
    const recovered = groupCreateNotice({ inviteCode: 'room' });
    expect(recovered).toContain('Đã xác nhận nhóm');
    expect(recovered).toContain('giỏ cá nhân');
    expect(recovered).not.toMatch(/\d+ dòng/);
  });
});
