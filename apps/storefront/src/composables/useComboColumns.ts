import { onBeforeUnmount, onMounted, ref } from 'vue';

/** Product columns in one row of V2 combo cards. Matches --v2-combo-columns in product-tones-v2.css. */
export function useComboColumns() {
  const columns = ref(6);
  let query: MediaQueryList | undefined;
  const read = () => { columns.value = query?.matches ? 4 : 6; };
  onMounted(() => {
    query = window.matchMedia?.('(max-width: 900px)');
    query?.addEventListener('change', read);
    read();
  });
  onBeforeUnmount(() => query?.removeEventListener('change', read));
  return columns;
}
