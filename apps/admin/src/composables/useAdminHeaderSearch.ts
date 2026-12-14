import { inject, ref, type Ref } from 'vue';

export function useAdminHeaderSearch(): Ref<string> {
  return inject<Ref<string>>('adminHeaderSearch', ref(''));
}
