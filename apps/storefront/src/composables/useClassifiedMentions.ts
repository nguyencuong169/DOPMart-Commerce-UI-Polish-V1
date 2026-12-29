import { reactive } from 'vue';
import { applyMention, classifiedMentionOptions, mentionQuery, mentionToken, type MentionPerson } from '../utils/classifiedMentions';

export function useClassifiedReactors<Post, Reactor>(key: (post: Post) => string, count: (post: Post) => number, fetchPeople: (post: Post) => Promise<Reactor[]>, fingerprint?: (post: Post) => string) {
  interface Entry { open: boolean; loading: boolean; items: Reactor[]; error: boolean; loadedAt: number; failedAt: number; count: number; stamp: string }
  const entries = reactive(new Map<string, Entry>()) as Map<string, Entry>;
  const pendingRefresh = new Map<string, Post>();
  function reactorsOf(id: string) {
    if (!entries.has(id)) entries.set(id, { open: false, loading: false, items: [], error: false, loadedAt: -Infinity, failedAt: -Infinity, count: 0, stamp: '' });
    return entries.get(id)!;
  }
  async function prime(post: Post, explicit = false, force = false) {
    const id = key(post), total = count(post);
    if (!id || !total) return;
    const entry = reactorsOf(id), now = Date.now(), stamp = fingerprint?.(post) ?? '';
    if (entry.loading) { if (force) pendingRefresh.set(id, post); return; }
    if (!force && ((!entry.error && total === entry.count && stamp === entry.stamp && now - entry.loadedAt < 30_000) ||
        (!explicit && entry.error && now - entry.failedAt < 3_000))) return;
    entry.loading = true;
    entry.error = false;
    try {
      entry.items = await fetchPeople(post);
      entry.count = total;
      entry.stamp = stamp;
      entry.loadedAt = Date.now();
    } catch {
      entry.error = true;
      entry.failedAt = Date.now();
    } finally {
      entry.loading = false;
      const next = pendingRefresh.get(id);
      if (entries.get(id) === entry && next) {
        pendingRefresh.delete(id);
        if (entry.open) void prime(next, true, true);
      }
    }
  }
  function toggleReactors(post: Post) {
    const id = key(post);
    if (!id) return;
    const entry = reactorsOf(id);
    entry.open = !entry.open;
    if (entry.open) void prime(post, true, !!fingerprint);
  }
  function refreshOpen(post: Post) { if (entries.get(key(post))?.open) void prime(post, true, true); }
  function people(post: Post): readonly Reactor[] {
    const entry = entries.get(key(post));
    return entry && count(post) > 0 && count(post) === entry.count && (fingerprint?.(post) ?? '') === entry.stamp ? entry.items : [];
  }
  return { reactorsOf, toggleReactors, prime, people, refreshOpen, clear: () => { entries.clear(); pendingRefresh.clear(); } };
}

export function useClassifiedMentionPicker<Post>(config: {
  prefix: string; key: (post: Post) => string; text: (post: Post) => string; write: (post: Post, value: string) => void;
  names: (post: Post) => MentionPerson[]; prime: (post: Post) => Promise<void>;
}) {
  interface Selection { start: number; token: string; ref: string }
  interface Picker {
    focused: boolean; dismissed: boolean; picked: string; draft: string; selections: Selection[];
    edit?: { start: number; end: number; type: string };
  }
  const entries = reactive(new Map<string, Picker>());
  function picker(post: Post) {
    const id = config.key(post);
    if (!entries.has(id)) entries.set(id, { focused: false, dismissed: false, picked: '', draft: config.text(post), selections: [] });
    return entries.get(id)!;
  }
  const mentionListId = (post: Post) => config.prefix + '-' + config.key(post);
  const mentionOptionId = (post: Post, index: number) => mentionListId(post) + '-option-' + index;
  function mentionOptions(post: Post) {
    const state = entries.get(config.key(post)), query = mentionQuery(config.text(post));
    return state?.focused && !state.dismissed && query !== null ? classifiedMentionOptions(config.names(post), query) : [];
  }
  function mentionIndex(post: Post, options = mentionOptions(post)) {
    return options.length ? Math.max(0, options.findIndex(option => option.key === entries.get(config.key(post))?.picked)) : -1;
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
  function mentionBeforeInput(post: Post, event: InputEvent) {
    const input = event.target as HTMLInputElement;
    const state = picker(post);
    state.edit = input.selectionStart === null || input.selectionEnd === null ? undefined
      : { start: input.selectionStart, end: input.selectionEnd, type: event.inputType };
  }
  function mentionInput(post: Post, event: Event) {
    if ((event as InputEvent).isComposing) return;
    const state = picker(post);
    state.dismissed = false;
    state.picked = '';
    const text = (event.target as HTMLInputElement).value, before = state.draft;
    const edit = state.edit;
    state.edit = undefined;
    if (text !== before) {
      let start = 0, end = before.length, nextEnd = text.length;
      // Respect the actual edit bounds when available, especially when two visible tokens are identical.
      const delta = text.length - before.length;
      const startHint = edit && edit.start === edit.end && edit.type === 'deleteContentBackward' ? Math.max(0, edit.start + Math.min(delta, 0)) : edit?.start;
      const endHint = edit && edit.start === edit.end && edit.type === 'deleteContentForward' ? Math.min(before.length, edit.end - Math.min(delta, 0)) : edit?.end;
      const bounded = startHint !== undefined && endHint !== undefined && endHint + delta >= startHint &&
        text.slice(0, startHint) === before.slice(0, startHint) && text.slice(endHint + delta) === before.slice(endHint);
      if (bounded) {
        start = startHint!; end = endHint!; nextEnd = end + delta;
      } else {
        while (start < end && start < nextEnd && before[start] === text[start]) start++;
        while (end > start && nextEnd > start && before[end - 1] === text[nextEnd - 1]) { end--; nextEnd--; }
      }
      state.selections = state.selections.flatMap(value => {
        if (!bounded && before.split(value.token).length !== text.split(value.token).length && before.split(value.token).length > 2) return [];
        if (value.start + value.token.length <= start) return [value];
        if (value.start >= end) return [{ ...value, start: value.start + delta }];
        return [];
      });
      state.draft = text;
    }
    if (mentionQuery(text) !== null) void config.prime(post);
  }
  function pickMention(post: Post, person: MentionPerson, input?: HTMLInputElement | null) {
    const draft = config.text(post);
    if (mentionQuery(draft) === null) return;
    const state = picker(post), next = applyMention(draft, person.name);
    if (next.length > 300) return;
    const at = draft.lastIndexOf('@');
    state.draft = next;
    if (person.ref) state.selections.push({ start: at, token: mentionToken(person.name), ref: person.ref });
    config.write(post, next);
    state.picked = '';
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
      state.picked = options[(at + step + options.length) % options.length]!.key;
    } else if (event.key === 'Enter') {
      event.preventDefault();
      pickMention(post, options[at]!, event.target as HTMLInputElement);
    }
  }
  function selectedMentionRefs(post: Post) {
    const text = config.text(post), state = entries.get(config.key(post));
    if (!state || state.draft !== text) return [];
    return [...new Set(state.selections.filter(value => text.startsWith(value.token, value.start))
      .sort((a, b) => a.start - b.start).map(value => value.ref))].slice(0, 3);
  }
  function clearMentionDraft(post: Post) {
    const state = picker(post);
    state.draft = '';
    state.selections = [];
    state.edit = undefined;
  }
  return { selectedMentionRefs, clearMentionDraft, mentionOptions, mentionIndex, mentionListId, mentionOptionId, mentionActiveId, mentionFocus, mentionBlur, mentionBeforeInput, mentionInput, mentionKey, pickMention, clear: () => entries.clear() };
}
