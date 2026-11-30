<script setup lang="ts">import type {vouchers} from "../../data/dealsData";defineProps<{v:typeof vouchers[number];isSaved:boolean}>();const emit=defineEmits<{save:[code:string,amount:number]}>();</script><template>
                  <div class="voucher-ticket" :class="v.tone">
                    <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
                      <span class="voucher-icon-box"  :style="{background:v.iconBg}" style=" font-size: 18px; font-weight: 800; color: var(--primary);">
                        {{ v.icon }}
                      </span>
                      <div style="min-width: 0;">
                        <div style="font-family: 'Be Vietnam Pro', 'Inter', sans-serif; font-size: 15px; font-weight: 800; color: var(--text-main);">{{ v.title }}</div>
                        <div style="font-size: 11px; color: var(--text-muted); line-height: 1.3;">{{ v.desc }}</div>
                      </div>
                    </div>
                    <button class="btn-save-code" :class="{saved:isSaved}" @click="emit('save',v.code,v.amount)">
                      {{ isSaved ? '✓ Đã lưu' : 'Lưu mã' }}
                    </button>
                  </div>
                </template>