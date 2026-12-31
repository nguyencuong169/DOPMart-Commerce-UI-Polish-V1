<script setup lang="ts">
import { SwitchRoot } from "reka-ui";
import DopTaskHeading from "./DopTaskHeading.vue";
import DopAsyncButton from './DopAsyncButton.vue';
import { Bell, Newspaper, Tag, LoaderCircle, ChevronDown } from '@lucide/vue';
import { onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { connected, request, subscribeCustomerCommerce } from '../../services/customer';

defineProps<{pageHeading?: boolean;settingsSection?:boolean;mobileAccordion?:boolean;expanded?:boolean}>();
const emit=defineEmits<{toggleSettings:[]}>();

type Preferences = { news: boolean; promotions: boolean };
type PreferenceChange = { key: keyof Preferences; enabled: boolean };

const endpoint = '/commerce/notification-preferences';
const choices = [
  { key: 'news', title: 'Tin DOP Mart', description: 'Tin mới từ cửa hàng.', icon: Newspaper },
  { key: 'promotions', title: 'Khuyến mãi', description: 'Ưu đãi và chương trình giảm giá.', icon: Tag },
] as const;
const headingId = useId();
const preferences = ref<Preferences | null>(null);
const loading = ref(false);
const saving = ref(false);
const savingKey=ref<keyof Preferences|null>(null);
const failedLoad = ref(false);
const failedChange = ref<PreferenceChange | null>(null);
const retryingChange = ref<PreferenceChange | null>(null);
const notice = ref('');
let mounted = false;
let session = 0;
let changes: BroadcastChannel | undefined;
let refreshPending = false;
let refreshTimer:ReturnType<typeof setTimeout>|undefined;
let stopEvents:(()=>void)|undefined;
const v1=__STOREFRONT_DESIGN__==='v1';

// Re-read the current session's settings, never share account data between tabs.
function refreshFromPeer() {
  if (!isActive(session)) return;
  refreshPending = true;
  if (loading.value || saving.value || refreshTimer) return;
  refreshTimer=setTimeout(()=>{
    refreshTimer=undefined;
    if(!isActive(session)||loading.value||saving.value)return;
    refreshPending=false;
    void load();
  },80);
}

function isActive(owner: number) {
  return mounted && connected.value && session === owner;
}

function validate(value: Preferences) {
  if (typeof value?.news !== 'boolean' || typeof value?.promotions !== 'boolean') {
    throw Error('Invalid notification preferences');
  }
  return value;
}

function acceptSnapshot(result: Preferences) {
  preferences.value=result;
  const failed=failedChange.value;
  if(v1&&failed&&result[failed.key]===failed.enabled){
    failedChange.value=null;
    notice.value='Đã lưu tùy chọn.';
  }
}

async function load() {
  if (!isActive(session) || loading.value || saving.value) return;
  const owner = session;
  loading.value = true;
  if(!v1)failedLoad.value = false;
  try {
    const result = validate(await request<Preferences>(endpoint));
    if (isActive(owner)) { failedLoad.value=false; acceptSnapshot(result); }
  } catch {
    if (isActive(owner)) failedLoad.value = true;
  } finally {
    if (isActive(owner)) {
      loading.value = false;
      if (refreshPending) refreshFromPeer();
    }
  }
}

async function save(change: PreferenceChange, retry = false) {
  if (!isActive(session) || !preferences.value || saving.value || loading.value) return;
  const owner = session;
  saving.value = true;
  savingKey.value=change.key;
  retryingChange.value=v1&&retry?change:null;
  failedChange.value = null;
  notice.value = '';
  try {
    // An explicit retry starts with the latest server state. Never replay a
    // possibly committed write just because the acknowledgement was lost.
    if(v1&&retry){
      const current=validate(await request<Preferences>(endpoint));
      if(!isActive(owner))return;
      preferences.value=current;
      if(current[change.key]===change.enabled){
        notice.value='Đã lưu tùy chọn.';
        return;
      }
    }
    // Keep the last confirmed setting visible until the server confirms the new choice.
    const result = validate(await request<Preferences>(endpoint, 'PATCH', { [change.key]: change.enabled }));
    if (isActive(owner)) {
      preferences.value = result;
      notice.value = 'Đã lưu tùy chọn.';
      changes?.postMessage('saved');
    }
  } catch(error) {
    if(!isActive(owner))return;
    const status=(error as {status?:number})?.status;
    if(v1&&(!status||status===408||status>=500)){
      try {
        const current=validate(await request<Preferences>(endpoint));
        if(!isActive(owner))return;
        preferences.value=current;
        if(current[change.key]===change.enabled){
          notice.value='Đã lưu tùy chọn.';
          changes?.postMessage('saved');
          return;
        }
      }catch{/* Keep the last confirmed values and require an explicit retry. */}
    }
    if (isActive(owner)) failedChange.value = change;
  } finally {
    if (isActive(owner)) {
      saving.value = false;
      savingKey.value=null;
      retryingChange.value=null;
      if (refreshPending) refreshFromPeer();
    }
  }
}

function refreshVisible(){if(document.visibilityState==='visible')refreshFromPeer();}

function toggle(key: keyof Preferences) {
  if (preferences.value) void save({ key, enabled: !preferences.value[key] });
}

watch(connected, signedIn => {
  ++session;
  clearTimeout(refreshTimer);refreshTimer=undefined;
  refreshPending = false;
  preferences.value = null;
  loading.value = false;
  saving.value = false;
  savingKey.value=null;
  failedLoad.value = false;
  failedChange.value = null;
  retryingChange.value=null;
  notice.value = '';
  if (signedIn) void load();
}, { flush: 'sync' });

onMounted(() => {
  mounted = true;
  if(v1){
    stopEvents=subscribeCustomerCommerce(kind=>{if(kind==='customer-preferences'||kind==='customer-resync')refreshFromPeer();});
    window.addEventListener('online',refreshVisible);
    window.addEventListener('focus',refreshVisible);
    document.addEventListener('visibilitychange',refreshVisible);
  }
  if (v1 && typeof BroadcastChannel !== 'undefined') {
    changes = new BroadcastChannel('dop-notification-preferences');
    changes.onmessage = event => {
      if (event.data === 'saved') refreshFromPeer();
    };
  }
  void load();
});
onBeforeUnmount(() => {
  changes?.close();
  changes = undefined;
  stopEvents?.();
  clearTimeout(refreshTimer);refreshTimer=undefined;
  if(v1){
    window.removeEventListener('online',refreshVisible);
    window.removeEventListener('focus',refreshVisible);
    document.removeEventListener('visibilitychange',refreshVisible);
  }
  mounted = false;
  ++session;
});
</script>

<template>
  <component :is="settingsSection?'details':'section'" :id="settingsSection?'account-settings-notifications':undefined" class="purchase-panel notification-preferences" :class="{ 'v1-settings-item': settingsSection }"
    :open="settingsSection ? expanded : undefined" :data-retail="v1?'v1':undefined" :aria-busy="settingsSection && loading || undefined"
    :aria-labelledby="settingsSection&&mobileAccordion?headingId+'-disclosure':headingId" :aria-describedby="headingId + '-summary'">
    <summary v-if="settingsSection" class="v1-settings-summary" @click.prevent="emit('toggleSettings')">
      <DopTaskHeading :id="headingId+'-disclosure'" level="h2" :icon="Bell" title="Tùy chọn nhận tin"/><ChevronDown class="v1-settings-chevron" :size="20" aria-hidden="true"/>
    </summary>
    <div class="customer26-section-heading">
      <div>
        <DopTaskHeading v-if="v1" v-show="!settingsSection || !mobileAccordion" :level="pageHeading ? 'h1' : 'h2'" :id="headingId" :class="{ 'commerce-page-title': pageHeading }" :icon="Bell" title="Tùy chọn nhận tin"/><component v-else :is="pageHeading ? 'h1' : 'h2'" :id="headingId" :class="{ 'commerce-page-title': pageHeading }">Tùy chọn nhận tin</component>
        <p :id="headingId + '-summary'">Chỉ nhận tin trong DOP Mart. Thông báo đơn hàng luôn hoạt động.</p>
      </div>
      <Bell v-if="!v1" :size="24" class="customer26-accent" aria-hidden="true" />
    </div>

    <p v-if="loading&&(!v1||!failedLoad)" class="preference-feedback" role="status">Đang tải tùy chọn…</p>
    <div v-else-if="failedLoad" class="preference-feedback preference-feedback--error" role="status">
      <span>Chưa tải được tùy chọn nhận tin.</span>
      <DopAsyncButton v-if="v1" class="purchase-btn purchase-btn-outline" variant="outline" icon="refresh"
        :reserve-labels="['Đang tải…', 'Thử lại']" :phase="loading?'checking':'retry'" :label="loading?'Đang tải…':'Thử lại'" :disabled="saving" @click="load"/>
      <button v-else type="button" class="purchase-btn purchase-btn-outline" @click="load">Thử lại</button>
    </div>

    <div v-if="preferences" class="preference-list" :aria-busy="saving || undefined">
      <component :is="v1 ? SwitchRoot : 'button'"
        v-for="choice in choices"
        :key="choice.key"
        type="button"
        class="preference-choice"
        role="switch"
        :aria-label="choice.title"
        :aria-describedby="`${headingId}-${choice.key}`"
        :aria-checked="preferences[choice.key]"
        :model-value="v1 ? preferences[choice.key] : undefined"
        :disabled="v1 && (saving || loading) || undefined"
        :aria-disabled="(saving || loading) || undefined" :aria-busy="v1&&savingKey===choice.key||undefined"
        @click="!v1 && toggle(choice.key)"
        @update:model-value="v1 && toggle(choice.key)"
      >
        <span class="preference-icon">
          <component :is="choice.icon" :size="20" aria-hidden="true" />
        </span>
        <span class="preference-copy">
          <strong>{{ choice.title }}</strong>
          <small :id="`${headingId}-${choice.key}`">{{ choice.description }}</small>
        </span>
        <span class="preference-indicator" aria-hidden="true">
          <span class="preference-track"></span>
          <small v-if="v1&&savingKey===choice.key" class="dop-inline-action" data-phase="pending"><LoaderCircle class="dop-action-icon" :size="13" aria-hidden="true"/> Đang lưu…</small>
          <small v-else>{{ preferences[choice.key] ? 'Bật' : 'Tắt' }}</small>
        </span>
      </component>
    </div>

    <p v-if="(!v1&&saving) || notice" class="preference-feedback" :data-tone="v1&&notice==='Đã lưu tùy chọn.'?'success':undefined" role="status">{{ saving ? 'Đang lưu…' : notice }}</p>
    <div v-if="failedChange || retryingChange" class="preference-feedback preference-feedback--error" :data-tone="v1?'recovery':undefined" role="status">
      <span>Chưa xác nhận được thay đổi.</span>
      <DopAsyncButton v-if="v1" class="purchase-btn purchase-btn-outline" variant="outline" icon="refresh"
        :label="retryingChange?'Đang kiểm tra…':'Thử lưu lại'" :reserve-labels="['Đang kiểm tra…', 'Thử lưu lại']" :phase="retryingChange?'checking':'retry'"
        :disabled="loading||saving" @click="failedChange && save(failedChange,true)" />
      <button v-else-if="failedChange" type="button" class="purchase-btn purchase-btn-outline" @click="save(failedChange, true)">Thử lưu lại</button>
    </div>
  </component>
</template>

<style scoped>
.notification-preferences .customer26-section-heading {
  align-items: flex-start;
}
.notification-preferences .customer26-section-heading > svg { flex-shrink: 0; }
.preference-list {
  display: grid;
  gap: 8px;
}
.preference-choice {
  display: flex;
  align-items: center;
  min-height: 64px;
  gap: 10px;
  padding: 9px 12px;
  border: 1px solid var(--commerce-line);
  border-radius: var(--commerce-control-radius);
  background: var(--commerce-paper);
  color: var(--commerce-ink);
  font: inherit;
  text-align: start;
  cursor: pointer;
}
.preference-choice:hover:not([aria-disabled='true']) { background: var(--commerce-neutral); }
.preference-choice:focus-visible {
  outline: 2px solid var(--commerce-focus);
  outline-offset: 2px;
}
.preference-choice[aria-disabled='true'] { cursor: wait; }
.preference-icon {
  display: grid;
  place-items: center;
  flex: 0 0 34px;
  height: 34px;
  border-radius: var(--commerce-control-radius);
  background: var(--commerce-neutral);
  color: var(--commerce-action);
}
.preference-copy { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.preference-copy strong,
.preference-copy small { display: block; }
.preference-copy strong { font-size: 14px; font-weight: 700; }
.preference-copy small,
.preference-indicator small { color: var(--commerce-muted); font-size: 12px; }
.preference-indicator {
  display: grid;
  flex-shrink: 0;
  justify-items: center;
  gap: 2px;
}
.preference-track {
  position: relative;
  width: 38px;
  height: 22px;
  border: 1px solid var(--commerce-muted);
  border-radius: 999px;
  background: var(--commerce-muted);
}
.preference-track::before {
  content: '';
  position: absolute;
  inset-block-start: 2px;
  inset-inline-start: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--commerce-paper);
}
.preference-choice[aria-checked='true'] .preference-track {
  background: var(--commerce-action);
  border-color: var(--commerce-action);
}
.preference-choice[aria-checked='true'] .preference-track::before { inset-inline-start: auto; inset-inline-end: 2px; }
.preference-feedback {
  display: flex;
  align-items: center;
  gap: 8px 12px;
  flex-wrap: wrap;
  margin: 10px 0 0;
  color: var(--commerce-muted);
  font-size: 13px;
}
.preference-feedback--error { color: var(--commerce-action-hover); }
[data-retail="v1"] .preference-indicator { min-inline-size:80px; }
[data-retail="v1"] .preference-indicator .dop-inline-action {
  display:inline-flex; align-items:center; gap:var(--space-1); white-space:nowrap;
}
</style>
