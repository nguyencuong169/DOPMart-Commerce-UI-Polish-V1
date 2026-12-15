import { describe, expect, it } from 'vitest';
import { isGroupFinished } from '../src/utils/groupLifecycle';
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
