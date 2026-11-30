import { defineStore } from 'pinia';
import { reactive } from 'vue';

export const modalState = reactive<{
  active: string | null;
  mode: string | null;
}>({ active: null, mode: null });

export const useModalStore = defineStore('modal', () => ({
  modalState,
  open(id: string, mode: string | null = null) {
    modalState.active = id;
    modalState.mode = mode;
  },
  close() {
    modalState.active = null;
    modalState.mode = null;
  },
}));
