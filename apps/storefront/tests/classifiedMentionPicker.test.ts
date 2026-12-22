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

  it('announces the selected option; Tab and Escape do not edit the draft', () => {
    const post = { id: 'p', text: 'Hẹn bạn @ha' };
    const picker = useClassifiedMentionPicker<typeof post>({
      prefix: 'qa', key: p => p.id, text: p => p.text,
      write: (p, value) => { p.text = value; }, names: () => ['Hà Linh', 'Hà Lan'], prime: async () => {},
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
});
