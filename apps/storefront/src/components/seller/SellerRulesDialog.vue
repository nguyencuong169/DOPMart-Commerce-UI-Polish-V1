<script setup lang="ts">
import { nextTick, ref, watch } from 'vue';

const props = defineProps<{ ready: boolean; registered: boolean }>();
const dialog = ref<HTMLDialogElement>();
const title = ref<HTMLElement>();
const welcome = ref(false);
let initialViewHandled = false;

const rules = [
  { title: 'Đăng bán đúng thông tin', text: 'Đăng đúng hình ảnh, mô tả, giá và tình trạng hàng.' },
  { title: 'Bảo đảm chất lượng', text: 'Chỉ bán hàng an toàn, còn hạn (nếu có), phù hợp môi trường công ty.' },
  { title: 'Tự quản lý và vận hành', text: 'Tự quản lý sản phẩm, giá, tồn kho, đơn hàng và giao hàng.' },
  { title: 'Tự chịu trách nhiệm', text: 'Chịu trách nhiệm về hàng đã đăng; chủ động xử lý khiếu nại của người mua.' },
  { title: 'DOP Mart hỗ trợ giám sát', text: 'DOP Mart sẽ xem xét khiếu nại và có thể tạm ẩn hoặc ngừng hiển thị sản phẩm không phù hợp.' },
];

async function showRules(isWelcome = false) {
  if (dialog.value?.open) return;
  welcome.value = isWelcome;
  await nextTick();
  if (!dialog.value || dialog.value.open) return;
  dialog.value.showModal();
  title.value?.focus({ preventScroll: true });
}
function closeRules() {
  dialog.value?.close();
}
// Welcome only after a successful owner lookup, once per visit, never on API errors or for existing shops.
watch(() => props.ready, (ready) => {
  if (!ready || initialViewHandled) return;
  initialViewHandled = true;
  if (!props.registered) void showRules(true);
}, { immediate: true, flush: 'post' });

defineExpose({ showRules });
</script>

<template>
  <dialog ref="dialog" class="seller-rules-dialog" aria-labelledby="seller-rules-title"
    aria-describedby="seller-rules-intro" @cancel.prevent="closeRules" @keydown.esc.stop>
    <header class="seller-rules-head">
      <div class="seller-rules-brand">DOP MART <span aria-hidden="true">·</span> GIAN HÀNG LIÊN KẾT</div>
      <h2 id="seller-rules-title" ref="title" tabindex="-1">{{ welcome ? 'Chào mừng chủ gian hàng!' : 'Nội quy gian hàng' }}</h2>
      <p id="seller-rules-intro">{{ welcome ? 'Cùng xây dựng gian hàng tin cậy cho đồng nghiệp.' : 'Cùng giữ một môi trường mua bán văn minh và tin cậy.' }}</p>
    </header>
    <ul class="seller-rules-list">
      <li v-for="rule in rules" :key="rule.title">
        <strong>{{ rule.title }}</strong>
        <span>{{ rule.text }}</span>
      </li>
    </ul>
    <footer class="seller-rules-footer">
      <p>Xem lại nội quy bất cứ lúc nào tại Quản lý gian hàng.</p>
      <button type="button" class="seller-use-button seller-primary" @click="closeRules">{{ welcome ? 'Đã hiểu, tiếp tục' : 'Đóng' }}</button>
    </footer>
  </dialog>
</template>
