<script setup lang="ts">
interface TableColumn {
  key: string;
  label: string;
  align?: 'left' | 'center' | 'right';
  wrap?: boolean;
}

interface RowAction {
  label: string;
  tone?: 'primary' | 'amber' | 'coral' | 'sky' | 'ghost';
  condition?: (row: any) => boolean;
  handler: (row: any) => void;
}

const props = withDefaults(
  defineProps<{
    columns?: TableColumn[];
    rows?: any[];
    actions?: RowAction[];
    rowClick?: (row: any) => void;
    emptyMessage?: string;
    loading?: boolean;
    error?: string;
  }>(),
  {
    columns: () => [],
    rows: () => [],
    actions: () => [],
    emptyMessage: 'Không có dữ liệu',
    loading: false,
    error: '',
  }
);

const emit = defineEmits<{
  (e: 'row-click', row: any): void;
  (e: 'action', payload: { action: RowAction; row: any }): void;
}>();

function showAction(action: RowAction, row: any): boolean {
  if (!action.condition) return true;
  return action.condition(row);
}
</script>

<template>
  <div v-if="loading" class="pos-skeleton" />
  <div v-else-if="error" role="alert" class="pos-error">{{ error }}</div>
  <div v-else-if="rows.length === 0" class="pos-empty">
    {{ emptyMessage }}
  </div>
  <div v-else class="table-wrap">
    <table class="pos-table">
      <thead>
        <tr>
          <th
            v-for="col in columns"
            :key="col.key"
            :class="[
              'pos-table-th',
              col.align ? `text-${col.align}` : '',
              col.wrap === false ? 'whitespace-nowrap' : '',
            ]"
          >
            {{ col.label }}
          </th>
          <th v-if="actions.length" class="pos-table-th">Thao tác</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in rows"
          :key="row.id"
          class="pos-table-row"
          :class="{ clickable: rowClick }"
          @click="rowClick && emit('row-click', row)"
        >
          <td
            v-for="col in columns"
            :key="col.key"
            :class="[
              'pos-table-td',
              col.align ? `text-${col.align}` : '',
              col.wrap === false ? 'whitespace-nowrap' : '',
            ]"
          >
            {{ row[col.key] }}
          </td>
          <td v-if="actions.length" class="pos-table-td">
            <div class="act-group">
              <template v-for="(act, idx) in actions">
                <button
                  v-if="showAction(act, row)"
                  :key="idx"
                  type="button"
                  class="act-btn"
                  :class="[
                    act.tone ? 'act-btn--' + act.tone : '',
                  ]"
                  @click.stop="emit('action', { action: act, row: row })"
                >
                  {{ act.label }}
                </button>
              </template>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.table-wrap {
  width: 100%;
  overflow-x: auto;
}
.pos-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--fs-sm);
}
.pos-table-th {
  text-align: left;
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  color: var(--text-dim);
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 0 12px 10px;
  border-bottom: 1.5px solid var(--line-crisp);
  white-space: nowrap;
  position: sticky;
  top: 0;
  z-index: 1;
  background-color: var(--surface-pos);
}
.pos-table-th.text-left { text-align: left; }
.pos-table-th.text-center { text-align: center; }
.pos-table-th.text-right { text-align: right; }
.pos-table-th.whitespace-nowrap { white-space: nowrap; }
.pos-table-td {
  padding: 12px;
  border-bottom: 1.5px dashed var(--line-crisp);
  color: var(--text-sub);
  font-weight: 600;
  vertical-align: middle;
}
.pos-table-td.text-left { text-align: left; }
.pos-table-td.text-center { text-align: center; }
.pos-table-td.text-right { text-align: right; }
.pos-table-td.whitespace-nowrap { white-space: nowrap; }
.pos-table-row {
  cursor: pointer;
  transition: background-color 0.14s ease;
}
.pos-table-row.clickable:hover {
  background: rgba(74, 222, 128, 0.04);
}
.pos-table-row:hover td {
  background: rgba(255, 255, 255, 0.03);
}
.act-group {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.act-btn {
  padding: 5px 9px;
  border-radius: var(--radius-sm);
  border: 1.5px solid var(--line-bright);
  background: var(--surface-elev);
  color: var(--text-ink);
  font-family: var(--font-mono);
  font-size: var(--fs-2xs);
  font-weight: 700;
  cursor: pointer;
  transition: all 0.14s ease;
  white-space: nowrap;
}
.act-btn:hover {
  border-color: var(--neon);
  color: var(--neon);
}
.act-btn:active {
  transform: scale(0.97);
  border-color: var(--neon);
}
.act-btn--primary {
  background: var(--neon);
  color: #07110A;
  border-style: solid;
  border-color: var(--neon);
  font-weight: 800;
}
.act-btn--primary:hover {
  background: #6EE79B;
  color: #07110A;
}
.act-btn--amber {
  border-color: var(--line-coral-border);
  color: var(--coral);
  background: var(--coral-soft);
}
.act-btn--amber:hover {
  background: var(--coral);
  color: #ffffff;
}
.act-btn--coral {
  border-color: var(--line-coral-border);
  color: var(--coral);
  background: var(--coral-soft);
}
.act-btn--coral:hover {
  background: var(--coral);
  color: #ffffff;
}
.act-btn--sky {
  background: var(--sky-soft);
  color: var(--sky);
  border-color: var(--line-sky-border);
}
.act-btn--sky:hover {
  background: var(--sky);
  color: #07110A;
}
.act-btn--ghost {
  background: transparent;
  color: var(--text-sub);
}
.act-btn--ghost:hover {
  background: var(--surface-elev);
}
.pos-empty {
  text-align: center;
  color: var(--text-dim);
  padding: 24px;
  font-size: var(--fs-xs);
  font-family: var(--font-mono);
}
</style>
