<script setup lang="ts">
interface TableColumn { key: string; label: string; align?: 'left' | 'center' | 'right'; wrap?: boolean; }
interface RowAction {
  label: string; tone?: 'primary' | 'amber' | 'coral' | 'sky' | 'ghost';
  condition?: (row: any) => boolean;
  disabled?: boolean | ((row: any) => boolean);
  loading?: boolean | ((row: any) => boolean);
  handler: (row: any) => void;
}
withDefaults(defineProps<{
  columns?: TableColumn[]; rows?: any[]; actions?: RowAction[]; rowClick?: (row: any) => void;
  emptyMessage?: string; loading?: boolean; error?: string;
}>(), { columns: () => [], rows: () => [], actions: () => [], emptyMessage: 'Không có dữ liệu', loading: false, error: '' });
const emit = defineEmits<{ (e: 'row-click', row: any): void; (e: 'action', payload: { action: RowAction; row: any }): void; }>();
function showAction(action: RowAction, row: any): boolean { return !action.condition || action.condition(row); }
function actionState(value: boolean | ((row: any) => boolean) | undefined, row: any): boolean {
  return typeof value === 'function' ? value(row) : Boolean(value);
}
</script>
<template>
  <div v-if="loading" class="pos-skeleton" />
  <div v-else-if="error" role="alert" class="pos-error">{{ error }}</div>
  <div v-else-if="rows.length === 0" class="pos-empty">{{ emptyMessage }}</div>
  <div v-else class="table-wrap">
    <table class="pos-table">
      <thead><tr>
        <th v-for="col in columns" :key="col.key" :class="['pos-table-th', col.align ? `text-${col.align}` : '', col.wrap === false ? 'whitespace-nowrap' : '']">{{ col.label }}</th>
        <th v-if="actions.length" class="pos-table-th">Thao tác</th>
      </tr></thead>
      <tbody>
        <tr v-for="row in rows" :key="row.id" class="pos-table-row" :class="{ clickable: rowClick }" @click="rowClick && emit('row-click', row)">
          <td v-for="col in columns" :key="col.key" :class="['pos-table-td', col.align ? `text-${col.align}` : '', col.wrap === false ? 'whitespace-nowrap' : '']">{{ row[col.key] }}</td>
          <td v-if="actions.length" class="pos-table-td"><div class="act-group">
            <template v-for="(act, idx) in actions" :key="idx">
              <button v-if="showAction(act, row)" type="button" class="act-btn"
                :class="[act.tone ? 'act-btn--' + act.tone : '', { 'is-loading': actionState(act.loading, row) }]"
                :disabled="actionState(act.disabled, row) || actionState(act.loading, row)"
                :aria-busy="actionState(act.loading, row) ? 'true' : undefined"
                @click.stop="emit('action', { action: act, row: row })">
                <span v-if="actionState(act.loading, row)" class="act-btn__loading" aria-hidden="true"></span>{{ act.label }}
              </button>
            </template>
          </div></td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
<style scoped>
.table-wrap{width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain}
.pos-table{width:100%;border-collapse:collapse;font-size:var(--fs-sm)}
.pos-table-th{text-align:left;font-family:var(--font-mono);font-size:var(--fs-2xs);font-weight:700;color:var(--text-dim);text-transform:uppercase;letter-spacing:.04em;padding:0 12px 10px;border-bottom:1.5px solid var(--line-crisp);white-space:nowrap;position:sticky;top:0;z-index:1;background-color:var(--surface-pos)}
.pos-table-td{padding:12px;border-bottom:1.5px dashed var(--line-crisp);color:var(--text-sub);font-weight:600;vertical-align:middle}
.pos-table-th.text-left,.pos-table-td.text-left{text-align:left}.pos-table-th.text-center,.pos-table-td.text-center{text-align:center}.pos-table-th.text-right,.pos-table-td.text-right{text-align:right}
.pos-table-th.whitespace-nowrap,.pos-table-td.whitespace-nowrap{white-space:nowrap}
.pos-table-row{cursor:pointer;transition:background-color .14s ease}.pos-table-row.clickable:hover,.pos-table-row:hover td{background:rgba(255,255,255,.03)}
.pos-empty{text-align:center;color:var(--text-dim);padding:24px;font-size:var(--fs-xs);font-family:var(--font-mono)}
@media(max-width:640px){.pos-table-th,.pos-table-td{padding:10px 8px}.pos-table-td .act-btn{min-height:44px}}
</style>