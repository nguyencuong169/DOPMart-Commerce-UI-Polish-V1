import { reactive } from 'vue';
import { applyMention, mentionMatches, mentionQuery } from '../utils/classifiedMentions';

export function useClassifiedReactors<Post, Reactor>(key: (post: Post) => string, count: (post: Post) => number, fetchPeople: (post: Post) => Promise<Reactor[]>) {
  interface Entry { open: boolean; loading: boolean; items: Reactor[]; error: boolean; loadedAt: number; failedAt: number; count: number }
  const entries = reactive(new Map<string, Entry>()) as Map<string, Entry>;
  function reactorsOf(id: string) {
    if (!entries.has(id)) entries.set(id, { open: false, loading: false, items: [], error: false, loadedAt: -Infinity, failedAt: -Infinity, count: 0 });
    return entries.get(id)!;
  }
  async function prime(post: Post, explicit = false) {
    const id = key(post), total = count(post);
    if (!id || !total) return;
    const entry = reactorsOf(id), now = Date.now();
    if (entry.loading || (!entry.error && total === entry.count && now - entry.loadedAt < 30_000) ||
        (!explicit && entry.error && now - entry.failedAt < 3_000)) return;
    entry.loading = true;
    entry.error = false;
    try {
      entry.items = await fetchPeople(post);
      entry.count = total;
      entry.loadedAt = Date.now();
    } catch {
      entry.error = true;
      entry.failedAt = Date.now();
    } finally {
      entry.loading = false;
    }
  }
  function toggleReactors(post: Post) {
    const id = key(post);
    if (!id) return;
    const entry = reactorsOf(id);
    entry.open = !entry.open;
    if (entry.open) void prime(post, true);
  }
  function people(post: Post): readonly Reactor[] {
    const entry = entries.get(key(post));
    return entry && count(post) > 0 && count(post) === entry.count ? entry.items : [];
  }
  return { reactorsOf, toggleReactors, prime, people, clear: () => entries.clear() };
}

export function useClassifiedMentionPicker<Post>(config: {
  prefix: string; key: (post: Post) => string; text: (post: Post) => string; write: (post: Post, value: string) => void;
  names: (post: Post) => string[]; prime: (post: Post) => Promise<void>;
}) {
  interface Picker { focused: boolean; dismissed: boolean; picked: string }
  const entries = reactive(new Map<string, Picker>());
  function picker(post: Post) {
    const id = config.key(post);
    if (!entries.has(id)) entries.set(id, { focused: false, dismissed: false, picked: '' });
    return entries.get(id)!;
  }
  const mentionListId = (post: Post) => config.prefix + '-' + config.key(post);
  const mentionOptionId = (post: Post, index: number) => mentionListId(post) + '-option-' + index;
  function mentionOptions(post: Post) {
    const state = entries.get(config.key(post)), query = mentionQuery(config.text(post));
    return state?.focused && !state.dismissed && query !== null ? mentionMatches(config.names(post), query) : [];
  }
  function mentionIndex(post: Post, options = mentionOptions(post)) {
    return options.length ? Math.max(0, options.indexOf(entries.get(config.key(post))?.picked ?? '')) : -1;
  }
  function mentionActiveId(post: Post) {
    const index = mentionIndex(post);
    return index < 0 ? undefined : mentionOptionId(post, index);
  }
  function mentionFocus(post: Post, event: Event) {
    const state = picker(post);
    state.focused = true;
    if (!state.dismissed && mentionQuery((event.target as HTMLInputElement).value) !== null) void config.prime(post);
  }
  function mentionBlur(post: Post) { picker(post).focused = false; }
  function mentionInput(post: Post, event: Event) {
    if ((event as InputEvent).isComposing) return;
    const state = picker(post);
    state.dismissed = false;
    state.picked = '';
    if (mentionQuery((event.target as HTMLInputElement).value) !== null) void config.prime(post);
  }
  function pickMention(post: Post, name: string, input?: HTMLInputElement | null) {
    if (mentionQuery(config.text(post)) === null) return;
    config.write(post, applyMention(config.text(post), name));
    picker(post).picked = '';
    input?.focus();
  }
  function mentionKey(post: Post, event: KeyboardEvent) {
    if (event.isComposing) return;
    const state = picker(post);
    if (event.key === 'Escape' && state.focused && !state.dismissed && mentionQuery(config.text(post)) !== null) {
      event.preventDefault();
      event.stopPropagation();
      state.dismissed = true;
      state.picked = '';
      return;
    }
    const options = mentionOptions(post);
    if (!options.length) return;
    const at = mentionIndex(post, options);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      state.picked = options[(at + step + options.length) % options.length]!;
    } else if (event.key === 'Enter') {
      event.preventDefault();
      pickMention(post, options[at]!, event.target as HTMLInputElement);
    }
  }
  return { mentionOptions, mentionIndex, mentionListId, mentionOptionId, mentionActiveId, mentionFocus, mentionBlur, mentionInput, mentionKey, pickMention, clear: () => entries.clear() };
}
