<script setup lang="ts">
import { computed, ref } from 'vue'
import { AccordionContent, AccordionHeader, AccordionItem, AccordionRoot, AccordionTrigger } from 'reka-ui'
import AppIcon from '../components/AppIcon.vue'
import { plain } from '../domain/catalog'
import ContentPageTemplate from '../templates/ContentPageTemplate.vue'
import BaseButton from '../components/common/BaseButton.vue'
import EmptyState from '../components/common/EmptyState.vue'

const questions = [
 { title: 'DOP Mart là gì?', answer: 'DOP Mart là cửa hàng đồ ăn vặt và nước uống dành cho văn phòng. Bạn có thể chọn món lẻ, mua combo và gom đơn với đồng nghiệp.' },
 { title: 'Tôi đặt món như thế nào?', answer: 'Mở Sản phẩm hoặc Tìm món, chọn món hay combo rồi thêm vào giỏ. Mở giỏ, chọn Tiếp tục và nhập nơi nhận tại văn phòng để tạo đơn thử.' },
 { title: 'Đặt chung với đồng nghiệp ra sao?', answer: 'Tạo nhóm, đặt giờ chốt nếu cần rồi gửi liên kết mời. Từng người gửi lại liên kết chứa phần của mình. Trưởng nhóm mở liên kết, duyệt hoặc yêu cầu sửa và gửi lại phản hồi. Dữ liệu trên các máy không tự đồng bộ.' },
 { title: 'Voucher và chia tiền hoạt động thế nào?', answer: 'Mỗi voucher có một giá trị đơn tối thiểu. Khi đủ điều kiện, bạn áp mã trong giỏ. Giỏ nhóm chia mức giảm theo tỷ lệ tiền món của từng người và làm tròn sao cho tổng tiền luôn khớp.' },
 { title: 'Tôi nhận hàng và thanh toán ở đâu?', answer: 'Trong luồng mẫu, các món từ nhiều gian hàng được gom và nhận một lần tại điểm nhận đã nhập ở văn phòng. Bản hiện tại mô phỏng giao hàng và thanh toán khi nhận.' },
 { title: 'Tôi xem lại đơn thử ở đâu?', answer: 'Chọn Đơn của tôi từ menu hoặc giỏ hàng. Lịch sử đơn mẫu nằm trên trình duyệt này. Thông tin người nhận chỉ có trong tab đang mở. Nếu bạn chọn ghi nhớ, điểm nhận được lưu trên máy và có thể xóa ở bước nhận hàng.' },
 { title: 'Rao vặt có chia sẻ với đồng nghiệp không?', answer: 'Bạn có thể tạo tin mua, bán, trao đổi hoặc tặng đồ. Trong prototype, tin tự tạo chỉ xuất hiện trên trình duyệt này và hết hạn sau bảy ngày.' },
 { title: 'Có cần tài khoản DOP Mart để mua thử không?', answer: 'Bạn có thể dùng các luồng demo mà không tạo tài khoản DOP Mart. Trang đăng nhập và đăng ký là bản mẫu để thử biểu mẫu. Site đã xuất bản có thể yêu cầu đăng nhập bằng ChatGPT để truy cập.' },
]

const query = ref('')
const visibleQuestions = computed(() => {
 const terms = plain(query.value).split(/\s+/).filter(Boolean)
 return questions.filter(question => {
  const text = plain(question.title + ' ' + question.answer)
  return terms.every(term => text.includes(term))
 })
})
</script>

<template>
  <ContentPageTemplate title="Giới thiệu DOP Mart"
    description="Đồ ăn vặt và nước uống cho giờ nghỉ tại văn phòng. Chọn món cho mình hoặc gom đơn cùng đồng nghiệp.">
    <div class="content-actions">
      <BaseButton action="browse" icon="grid">Xem sản phẩm</BaseButton>
      <BaseButton action="group" icon="people" variant="light">Đặt hàng nhóm</BaseButton>
    </div>
    <section class="content-card faq" aria-labelledby="faq-title">
      <header class="faq-heading">
        <h2 id="faq-title">Hỏi đáp nhanh</h2>
        <label class="field faq-search">
          <span>Tìm câu hỏi</span>
          <input v-model="query" type="search" placeholder="Ví dụ: voucher, nhận hàng" />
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
    <section class="content-card content-resources" aria-labelledby="resources-title">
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
