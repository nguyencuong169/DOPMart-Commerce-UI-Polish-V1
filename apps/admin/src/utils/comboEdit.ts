import { vietnamDayKey } from '../composables/periodFilter';
import type { Combo, ComboItem } from '../store';

export function comboDateInput(value?: string) {
  const date = new Date(value ?? '');
  return Number.isFinite(+date) ? vietnamDayKey(date) : '';
}

export function comboScheduleDate(day: string, end = false) {
  return day ? day + (end ? 'T23:59:59+07:00' : 'T00:00:00+07:00') : '';
}

export function sameComboItems(current: ComboItem[], original: ComboItem[]) {
  return current.length === original.length && new Set(current.map(item => item.productId)).size === current.length && current.every(item =>
    original.some(before => before.productId === item.productId && before.qty === item.qty &&
      (before.discountPct ?? null) === (item.discountPct ?? null)));
}

export function comboEditPatch(original: Combo, draft: Pick<Combo,
  'name' | 'desc' | 'items' | 'quantityLimit' | 'startDate' | 'endDate' | 'dailyHours'>,
  newPrice?: number,
): Partial<Combo> {
  const patch: Partial<Combo> = {};
  if (draft.name.trim() !== original.name.trim()) patch.name = draft.name.trim();
  if ((draft.desc ?? '').trim() !== (original.desc ?? '').trim()) patch.desc = draft.desc?.trim() ?? '';
  if (draft.quantityLimit !== original.quantityLimit) patch.quantityLimit = draft.quantityLimit;
  if ((draft.dailyHours ?? '').trim() !== (original.dailyHours ?? '').trim()) patch.dailyHours = draft.dailyHours?.trim() ?? '';
  if (draft.startDate !== comboDateInput(original.startDate)) patch.startDate = comboScheduleDate(draft.startDate ?? '');
  if (draft.endDate !== comboDateInput(original.endDate)) patch.endDate = comboScheduleDate(draft.endDate ?? '', true);
  if (newPrice !== undefined) {
    patch.comboPrice = newPrice;
    if (!sameComboItems(draft.items, original.items)) patch.items = draft.items.map(item => ({ ...item }));
  }
  return patch;
}
