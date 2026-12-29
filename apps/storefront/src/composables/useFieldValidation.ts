import { nextTick, shallowReactive } from 'vue';

/** Local-first field validation for task forms. The API remains authoritative. */
export function useFieldValidation<K extends string>(
  fields: readonly K[],
  validate: (field: K) => string,
  findField: (field: K) => HTMLElement | null,
) {
  const errors = shallowReactive(Object.fromEntries(fields.map(field => [field, '']))) as Record<K, string>;
  const touched = new Set<K>();
  const serverErrors = new Set<K>();

  function blur(field: K) {
    touched.add(field);
    if (!serverErrors.has(field)) errors[field] = validate(field);
    return !errors[field];
  }

  function change(field: K) {
    serverErrors.delete(field);
    if (touched.has(field)) errors[field] = validate(field);
  }

  function setServerError(field: K, message: string) {
    touched.add(field);
    serverErrors.add(field);
    errors[field] = message;
  }

  async function focus(field: K) {
    await nextTick();
    const el = findField(field);
    if (!el) return;
    el.focus({ preventScroll: true });
    // Center the field rather than leaving it under a sticky header or dock.
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  }

  async function validateAll(activeFields: readonly K[]) {
    for (const field of activeFields) blur(field);
    const first = activeFields.find(field => errors[field]);
    if (first) {
      await focus(first);
      return false;
    }
    return true;
  }

  function reset() {
    touched.clear();
    serverErrors.clear();
    for (const field of fields) errors[field] = '';
  }

  return { errors, blur, change, setServerError, focus, validateAll, reset };
}
