<script setup lang="ts">
const showReferenceDownloads = import.meta.env.MODE !== "public-release";
import { computed, shallowRef } from 'vue'
import { AccordionContent, AccordionHeader, AccordionItem, AccordionRoot, AccordionTrigger } from 'reka-ui'
import AppIcon from '../components/AppIcon.vue'
import { catalogState, plain } from '../domain/catalog'
import ContentPageTemplate from '../templates/ContentPageTemplate.vue'
import BaseButton from '../components/common/BaseButton.vue'
import EmptyState from '../components/common/EmptyState.vue'

const liveQuestions = [
 { title: 'DOP Mart là gì?', answer: 'DOP Mart là siêu thị đồ ăn vặt và thức uống tiện lợi ngay tại văn phòng. Bạn có thể chọn từng món lẻ, theo lốc/thùng tiết kiệm, mua combo bữa xế hoặc gom đơn chung cùng đồng nghiệp.' },
 { title: 'Tôi đặt món và nhận hàng như thế nào?', answer: 'Mở Sản phẩm, Khuyến mãi hoặc Tìm món để thêm sản phẩm vào giỏ. Tại giỏ hàng, chọn Tiếp tục, nhập khu vực làm việc / tầng nhận hàng rồi xác nhận đơn giao tận văn phòng và thanh toán khi nhận (COD).' },
 { title: 'Đặt hàng nhóm cùng đồng nghiệp hoạt động ra sao?', answer: 'Tạo phòng nhóm với khung giờ mở (15–60 phút) và gửi link hoặc mã mời cho đồng nghiệp. Giỏ nhóm đồng bộ trực tiếp theo thời gian thực; khi mọi người xác nhận chọn xong, trưởng nhóm chốt thông tin nhận hàng và đặt một đơn chung.' },
 { title: 'Mã ưu đãi (Voucher) được áp dụng ở bước nào?', answer: 'Bạn có thể lưu mã trước vào Ví voucher tại trang Voucher hoặc nhập trực tiếp ở bước Thanh toán. Hệ thống tự động gợi ý mã tốt nhất đủ điều kiện và khấu trừ rõ theo ưu đãi sản phẩm hoặc vận chuyển.' },
 { title: 'Làm sao xem lại đơn cũ và đặt lại nhanh?', answer: 'Mở Đơn của tôi hoặc mục Tài khoản để theo dõi tiến độ đơn theo thời gian thực. Ở mỗi đơn đã đặt, bấm Mua lại để hệ thống đối chiếu giá và tồn kho hiện tại, xem lại thành phần combo kèm hình ảnh rồi thêm lại vào giỏ chỉ với một chạm.' },
 { title: 'Gian hàng liên kết và Rao vặt văn phòng dùng để làm gì?', answer: 'Gian hàng liên kết gom nhanh các nhóm món chuyên biệt (giải khát, snack & đồ khô, bánh ngọt) trong cùng một đơn giao văn phòng. Rao vặt văn phòng là bảng tin nội bộ giúp đồng nghiệp đăng tin mua, bán, trao đổi hoặc tặng đồ nhanh gọn.' },
]

const demoQuestions = [
 { title: 'DOP Mart là gì?', answer: 'DOP Mart là cửa hàng đồ ăn vặt và nước uống dành cho văn phòng. Bạn có thể chọn món lẻ, mua combo và gom đơn với đồng nghiệp.' },
 { title: 'Tôi đặt món như thế nào?', answer: 'Mở Sản phẩm hoặc Tìm món, chọn món hay combo rồi thêm vào giỏ. Mở giỏ, chọn Tiếp tục và nhập nơi nhận tại văn phòng để tạo đơn thử.' },
 { title: 'Đặt chung với đồng nghiệp ra sao?', answer: 'Tạo nhóm, đặt giờ chốt nếu cần rồi gửi liên kết mời. Từng người gửi lại liên kết chứa phần của mình. Trưởng nhóm mở liên kết, duyệt hoặc yêu cầu sửa và gửi lại phản hồi.' },
 { title: 'Voucher và chia tiền hoạt động thế nào?', answer: 'Mỗi voucher có một giá trị đơn tối thiểu. Khi đủ điều kiện, bạn áp mã trong luồng thanh toán và kiểm tra ngay mức giảm trên đơn.' },
]

const isDemo = computed(() => catalogState === 'demo')
const activeQuestions = computed(() => isDemo.value ? demoQuestions : liveQuestions)
const query = shallowRef('')
const visibleQuestions = computed(() => {
 const terms = plain(query.value).split(/\s+/).filter(Boolean)
 return activeQuestions.value.filter(question => {
  const text = plain(question.title + ' ' + question.answer)
  return terms.every(term => text.includes(term))
 })
})
</script>

<template>
  <ContentPageTemplate title="Giới thiệu DOP Mart"
    description="Đồ ăn vặt và nước uống cho giờ nghỉ tại văn phòng. Chọn món cho riêng bạn hoặc gom đơn cùng đồng nghiệp, giao nhanh miễn phí tận chỗ ngồi.">
    <div class="content-actions">
      <BaseButton action="browse" icon="grid">Xem sản phẩm</BaseButton>
      <BaseButton action="group" icon="people" variant="light">Đặt hàng nhóm</BaseButton>
      <BaseButton href="#voucher" icon="ticket" variant="light">Kho Voucher</BaseButton>
    </div>
    <section class="content-card faq" aria-labelledby="faq-title">
      <header class="faq-heading">
        <h2 id="faq-title">Hỏi đáp nhanh</h2>
        <label class="faq-search-box">
          <AppIcon name="search" />
          <span class="sr">Tìm câu hỏi</span>
          <input v-model="query" type="search" placeholder="Tìm câu hỏi" />
        </label>
      </header>
      <p v-if="query.trim()" class="faq-result" role="status">{{ visibleQuestions.length }} câu hỏi phù hợp</p>
      <AccordionRoot v-if="visibleQuestions.length" type="multiple">
        <AccordionItem v-for="question in visibleQuestions" :key="question.title" class="faq-item" :value="question.title">
          <AccordionHeader as="h3">
            <AccordionTrigger class="faq-trigger">{{ question.title }}<AppIcon name="select-team" /></AccordionTrigger>
          </AccordionHeader>
          <AccordionContent><p>{{ question.answer }}</p></AccordionContent>
        </AccordionItem>
      </AccordionRoot>
      <EmptyState v-if="!visibleQuestions.length" icon="search" title="Chưa tìm thấy câu hỏi" description="Thử một từ khóa ngắn hơn.">
        <BaseButton variant="light" @click="query = ''">Xóa từ khóa</BaseButton>
      </EmptyState>
    </section>
    <section v-if="isDemo && showReferenceDownloads" class="content-card content-resources" aria-labelledby="resources-title">
      <h2 id="resources-title">Thử prototype</h2>
      <div class="content-actions">
        <BaseButton action="cases" icon="flask" variant="light">Thử các tình huống</BaseButton>
        <BaseButton action="demo" icon="play" variant="light">Xem chuyển động</BaseButton>
        <BaseButton href="./DOP-Mart-responsive.html" target="_blank" rel="noopener" icon="grid" variant="light">Đối chiếu desktop và mobile</BaseButton>
      </div>
      <details class="asset-downloads">
        <summary>Tải bản tham chiếu</summary>
        <a href="./DOP-Mart.html" download>HTML ngoại tuyến</a>
        <a href="./DOP-Mart.zip" download>Bộ thiết kế ZIP</a>
        <a href="./DOP-Mart.mp4" download>Video MP4</a>
        <a href="./DOP-Mart.gif" download>Ảnh động GIF</a>
      </details>
    </section>
  </ContentPageTemplate>
</template>

<style scoped>
.faq-search-box {
  display: flex;
  align-items: center;
  gap: 10px;
  inline-size: min(100%, 340px);
  min-block-size: var(--hit);
  padding-inline: 14px;
  border-radius: 999px;
  border: 1px solid rgba(203, 230, 255, .28);
  background: rgba(7, 26, 66, .38);
  color: var(--on-brand);
  transition: border-color .18s ease, background-color .18s ease;
}
.faq-search-box:focus-within {
  border-color: var(--on-brand);
  background: rgba(7, 26, 66, .56);
}
.faq-search-box :deep(.ico) {
  flex: none;
  inline-size: 18px;
  block-size: 18px;
  color: var(--secondary);
}
.faq-search-box input {
  flex: 1;
  min-inline-size: 0;
  min-block-size: 42px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--on-brand);
  font: inherit;
  font-size: .9rem;
  outline: none;
}
.faq-search-box input::placeholder {
  color: var(--secondary);
  opacity: .9;
}
</style>
