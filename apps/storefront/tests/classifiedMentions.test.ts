import { describe, expect, it } from 'vitest';
import { applyMention, mentionMatches, mentionParts, mentionQuery, mentionToken } from '../src/utils/classifiedMentions';

describe('classified mentions', () => {
  it('renders @[Name] as a mention and keeps the rest plain', () => {
    expect(mentionParts('Nhờ @[Hà Nguyễn] xem giúp, cảm ơn @[An]!')).toEqual([
      { text: 'Nhờ ' }, { text: '@Hà Nguyễn', mention: true }, { text: ' xem giúp, cảm ơn ' }, { text: '@An', mention: true }, { text: '!' },
    ]);
    expect(mentionParts('không có @ngoặc và @[] trống')).toEqual([{ text: 'không có @ngoặc và @[] trống' }]);
  });

  it('finds the mention being typed only at the end and after whitespace', () => {
    expect(mentionQuery('Chào @')).toBe('');
    expect(mentionQuery('Chào @Hà N')).toBe('Hà N');
    expect(mentionQuery('mail@host')).toBeNull();
    expect(mentionQuery('Xong @[An] rồi')).toBeNull();
    expect(mentionQuery('không nhắc ai')).toBeNull();
  });

  it('completes the mention with a trailing space', () => {
    expect(applyMention('Chào @Hà', 'Hà Nguyễn')).toBe('Chào @[Hà Nguyễn] ');
    expect(mentionToken(' An ')).toBe('@[An]');
  });

  it('matches names without accents, prefix first, at most five', () => {
    const names = ['Nguyễn An', 'Hà Anh', 'Anh Dũng', 'Bình', 'Chi', 'Đạt', 'Ân', 'Anh Tú'];
    expect(mentionMatches(names, 'anh')).toEqual(['Anh Dũng', 'Anh Tú', 'Hà Anh']);
    expect(mentionMatches(names, 'dat')).toEqual(['Đạt']);
    expect(mentionMatches(names, '', 3)).toHaveLength(3);
  });
});
