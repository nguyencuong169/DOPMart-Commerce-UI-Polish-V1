<script setup lang="ts">export interface VoucherItem{code:string;title:string;desc:string;amount:number;tone?:string;icon?:string;iconBg?:string;}defineProps<{v:VoucherItem;isSaved:boolean;busy?:boolean}>();const emit=defineEmits<{save:[code:string,amount:number]}>();</script><template>
                  <div class="voucher-ticket" :class="v.tone">
                    <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
                      <span class="voucher-icon-box" :style="{background:v.iconBg}" style=" font-size: 18px; font-weight: 800; color: var(--primary);">
                        <svg v-if="v.icon === 'ticket'" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <rect x="3" y="4" width="18" height="16" rx="2" ry="2"></rect>
                          <line x1="7" y1="8" x2="7" y2="8.01"></line>
                          <line x1="7" y1="12" x2="7" y2="12.01"></line>
                          <line x1="7" y1="16" x2="7" y2="16.01"></line>
                          <line x1="11" y1="8" x2="11" y2="8.01"></line>
                          <line x1="11" y1="12" x2="11" y2="12.01"></line>
                          <line x1="11" y1="16" x2="11" y2="16.01"></line>
                        </svg>
                        <svg v-else-if="v.icon === '%'" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
                          <circle cx="12" cy="12" r="10"></circle>
                          <line x1="12" y1="4" x2="12" y2="20"></line>
                          <line x1="4" y1="12" x2="20" y2="12"></line>
                        </svg>
                        <svg v-else-if="v.icon === 'gift'" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <rect x="3" y="8" width="18" height="12" rx="2" ry="2"></rect>
                          <path d="M12 8v12"></path>
                          <path d="M6 14h12"></path>
                          <path d="M12 4v4"></path>
                        </svg>
                      </span>
                      <div style="min-width: 0;">
                        <div style="font-family: 'Be Vietnam Pro', 'Inter', sans-serif; font-size: 15px; font-weight: 800; color: var(--text-main);">{{ v.title }}</div>
                        <span v-if="v.title !== v.code" class="voucher-code">{{v.code}}</span>
                        <div class="voucher-ticket-description">{{ v.desc.split(" ·")[0].split(" ").slice(0,-1).join(" ") }} <span class="voucher-ticket-value">{{ v.desc.split(" ·")[0].split(" ").at(-1) }}</span>{{ v.desc.includes(" ·") ? " ·" + v.desc.split(" ·").slice(1).join(" ·") : "" }}</div>
                      </div>
                    </div>
                    <button class="btn-save-code" :class="{saved:isSaved}" :disabled="isSaved || busy" :aria-label="(isSaved ? 'Đã lưu ' : 'Lưu mã ') + v.code" @click="emit('save',v.code,v.amount)">
                      {{ isSaved ? '✓ Đã lưu' : 'Lưu mã' }}
                    </button>
                  </div>
                </template>
<style scoped>
.voucher-ticket-value { display: inline-block; white-space: nowrap; overflow-wrap: normal; font-variant-numeric: tabular-nums; }
</style>
