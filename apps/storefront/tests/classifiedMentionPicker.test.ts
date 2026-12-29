import { describe, expect, it, vi } from 'vitest';
import { useClassifiedMentionPicker, useClassifiedReactors } from '../src/composables/useClassifiedMentions';

describe('classified mentions', () => {
  it('shares pending results with the reactor list instead of issuing a second request', async () => {
    type Post = { id: string; count: number };
    const post = { id: 'p', count: 1 };
    let finish!: (items: string[]) => void;
    const fetchPeople = vi.fn(() => new Promise<string[]>(resolve => { finish = resolve; }));
    const reactors = useClassifiedReactors<Post, string>(p => p.id, p => p.count, fetchPeople);
    const pending = reactors.prime(post);
    reactors.toggleReactors(post);
    expect(fetchPeople).toHaveBeenCalledTimes(1);
    finish(['Quỳnh Mai']);
    await pending;
    await reactors.prime(post);
    expect(fetchPeople).toHaveBeenCalledTimes(1);
    expect(reactors.people(post)).toEqual(['Quỳnh Mai']);
    reactors.clear();
    expect(reactors.people(post)).toEqual([]);
  });

  it('refreshes an open roster when the reaction changes without changing the total', async () => {
    const post = { id: 'p', count: 1, reaction: 'heart' };
    const fetchPeople = vi.fn().mockResolvedValueOnce(['heart']).mockResolvedValueOnce(['wow']).mockResolvedValueOnce(['another wow']);
    const reactors = useClassifiedReactors<typeof post, string>(p => p.id, p => p.count, fetchPeople, p => p.reaction);
    await reactors.prime(post);
    expect(reactors.people(post)).toEqual(['heart']);
    post.reaction = 'wow';
    expect(reactors.people(post)).toEqual([]);
    await reactors.prime(post);
    expect(reactors.people(post)).toEqual(['wow']);
    reactors.reactorsOf(post.id).open = true;
    reactors.refreshOpen(post);
    await vi.waitFor(() => expect(reactors.people(post)).toEqual(['another wow']));
    expect(fetchPeople).toHaveBeenCalledTimes(3);
  });

  it('announces the selected option; Tab and Escape do not edit the draft', () => {
    const post = { id: 'p', text: 'Hẹn bạn @ha' };
    const picker = useClassifiedMentionPicker<typeof post>({
      prefix: 'qa', key: p => p.id, text: p => p.text,
      write: (p, value) => { p.text = value; }, names: () => [{ name: 'Hà Linh' }, { name: 'Hà Lan' }], prime: async () => {},
    });
    const input = { value: post.text, focus: vi.fn() };
    const keyboard = (key: string) => ({
      key, target: input, isComposing: false, preventDefault: vi.fn(), stopPropagation: vi.fn(),
    }) as unknown as KeyboardEvent;
    picker.mentionFocus(post, { target: input } as unknown as Event);
    picker.mentionKey(post, keyboard('ArrowDown'));
    expect(picker.mentionActiveId(post)).toBe('qa-p-option-1');
    const tab = keyboard('Tab');
    picker.mentionKey(post, tab);
    expect(tab.preventDefault).not.toHaveBeenCalled();
    expect(post.text).toBe('Hẹn bạn @ha');
    const escape = keyboard('Escape');
    picker.mentionKey(post, escape);
    expect(escape.stopPropagation).toHaveBeenCalledOnce();
    expect(post.text).toBe('Hẹn bạn @ha');
    expect(picker.mentionActiveId(post)).toBeUndefined();
    picker.mentionInput(post, { target: input } as unknown as Event);
    picker.mentionKey(post, keyboard('Enter'));
    expect(post.text).toBe('Hẹn bạn @[Hà Linh] ');
    const submit = keyboard('Enter');
    picker.mentionKey(post, submit);
    expect(submit.preventDefault).not.toHaveBeenCalled();
  });
  it('keeps distinct references for identical visible names and removes only the edited token', () => {
    const post = { id: 'same-post', text: '@mai' };
    const names = [
      { name: 'Quỳnh Mai', ref: 'a'.repeat(24), source: 'Đã bình luận' },
      { name: 'Quỳnh Mai', ref: 'b'.repeat(24), source: 'Đã thả cảm xúc' },
    ];
    const picker = useClassifiedMentionPicker<typeof post>({
      prefix: 'qa', key: p => p.id, text: p => p.text,
      write: (p, value) => { p.text = value; }, names: () => names, prime: async () => {},
    });
    const input = (target: Record<string, unknown>) => ({ target } as unknown as InputEvent);
    picker.mentionFocus(post, input({ value: post.text }));
    const choices = picker.mentionOptions(post);
    expect(choices.map(x => x.hint)).toEqual(['Đã bình luận', 'Đã thả cảm xúc']);
    picker.pickMention(post, choices[0]!);
    post.text += '@mai';
    picker.mentionInput(post, input({ value: post.text }));
    picker.pickMention(post, choices[1]!);
    expect(picker.selectedMentionRefs(post)).toEqual(names.map(x => x.ref));
    const boundary = post.text.indexOf('@', 1);
    picker.mentionBeforeInput(post, { ...input({ selectionStart: 0, selectionEnd: boundary }), inputType: 'deleteContentBackward' });
    post.text = post.text.slice(boundary);
    picker.mentionInput(post, input({ value: post.text }));
    expect(post.text).toBe('@[Quỳnh Mai] ');
    expect(picker.selectedMentionRefs(post)).toEqual([names[1]!.ref]);
  });

});
