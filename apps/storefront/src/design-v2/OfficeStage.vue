<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ArrowRight, Boxes, MessageSquare, Newspaper, Store, UsersRound } from '@lucide/vue';
import { RouterLink, useRoute } from 'vue-router';
import { connected, request, sessionReady } from '../services/customer';
import MotionTrack from './MotionTrack.vue';

type NewsNotice = { id: string; title: string; body: string; createdAt: string };
const route = useRoute();
const isNews = computed(() => route.name === 'stage-news');
const news = ref<NewsNotice[]>([]);
const loading = ref(false);
const failed = ref(false);
const nextCursor = ref<string | null>(null);
let revision = 0;
const date = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });
const inbox = { name: 'account', query: { tab: 'notifications', topic: 'news' } } as const;
const officeGuides = [
  { label: 'Lên kệ', title: 'Khám phá các món mới', icon: Boxes, to: '/products?quick=new', tone: 'new' },
  { label: 'Combo', title: 'Xem các combo đang bán', icon: Store, to: '/products?category=combo', tone: 'combo' },
  { label: 'Hướng dẫn', title: 'Mua cùng đồng nghiệp', icon: UsersRound, to: '/group-orders', tone: 'group' },
] as const;

function displayDate(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(+parsed) ? '' : date.format(parsed);
}

async function loadNews() {
  if (!isNews.value || !connected.value) return;
  const owner = ++revision;
  loading.value = true;
  failed.value = false;
  try {
    const result = await request<{ items: NewsNotice[]; nextCursor: string | null }>('/commerce/notifications/history?kind=news');
    if (owner !== revision) return;
    if (!Array.isArray(result?.items)) throw new Error('Invalid news history');
    news.value = result.items;
    nextCursor.value = result.nextCursor;
  } catch {
    if (owner === revision) failed.value = true;
  } finally {
    if (owner === revision) loading.value = false;
  }
}

watch([isNews, connected], () => {
  ++revision;
  news.value = [];
  nextCursor.value = null;
  loading.value = false;
  failed.value = false;
  void loadNews();
}, { immediate: true, flush: 'sync' });
</script>

<template>
  <main v-if="isNews" id="v2-news-page" class="v2-office-stage" lang="vi">
    <section class="v2-office-hero v2-office-hero--news" aria-labelledby="v2-news-title">
      <MotionTrack class="v2-office-watermark" text="TIN MỚI" />
      <div class="v2-office-wrap">
        <p class="v2-office-kicker">DOP News</p>
        <h1 id="v2-news-title">Có gì mới ở DOP.</h1>
        <article class="v2-office-feature">
          <div class="v2-office-feature-art" aria-hidden="true"><Newspaper :size="112" :stroke-width="1.25" /></div>
          <div class="v2-office-feature-copy">
            <span class="v2-office-badge">Tin DOP Mart</span>
            <template v-if="news[0]">
              <h2>{{ news[0].title }}</h2><p class="v2-office-news-body">{{ news[0].body }}</p>
              <time :datetime="news[0].createdAt">{{ displayDate(news[0].createdAt) }}</time>
            </template>
            <template v-else-if="!sessionReady || loading"><h2 role="status">Đang tải tin…</h2></template>
            <template v-else-if="!connected">
              <h2>Tin gửi riêng cho bạn</h2><p>Đăng nhập để đọc các tin DOP Mart bạn đã đăng ký nhận.</p>
              <RouterLink class="v2-office-action" :to="{name:'login',query:{redirect:'/news'}}">Đăng nhập <ArrowRight :size="17" /></RouterLink>
            </template>
            <template v-else-if="failed">
              <h2>Chưa tải được tin</h2><button type="button" class="v2-office-action" @click="loadNews">Thử lại</button>
            </template>
            <template v-else>
              <h2>Chưa có tin đã nhận</h2><p>Tin mới sẽ xuất hiện ở đây khi DOP gửi tới tài khoản của bạn.</p>
              <RouterLink class="v2-office-action" :to="inbox">Cài đặt nhận tin <ArrowRight :size="17" /></RouterLink>
            </template>
          </div>
        </article>
      </div>
    </section>
    <div class="v2-office-wrap v2-office-body">
      <section v-if="news.length > 1" aria-labelledby="v2-news-recent">
        <div class="v2-office-row-head"><h2 id="v2-news-recent">Tin đã nhận</h2><RouterLink :to="inbox">{{ nextCursor ? 'Xem cả tin cũ' : 'Xem trong Thông báo' }} <ArrowRight :size="17" /></RouterLink></div>
        <div class="v2-office-card-grid">
          <article v-for="item in news.slice(1, 4)" :key="item.id" class="v2-office-card">
            <div class="v2-office-card-art" aria-hidden="true"><Newspaper :size="48" :stroke-width="1.4" /></div>
            <div><p class="v2-office-kicker">Tin DOP Mart</p><h3>{{ item.title }}</h3><p class="v2-office-news-body">{{ item.body }}</p><time :datetime="item.createdAt">{{ displayDate(item.createdAt) }}</time></div>
          </article>
        </div>
      </section>
      <section aria-labelledby="v2-news-explore">
        <div class="v2-office-row-head"><h2 id="v2-news-explore">Khám phá DOP</h2><RouterLink v-if="news.length === 1" :to="inbox">Xem trong Thông báo <ArrowRight :size="17" /></RouterLink></div>
        <div class="v2-office-card-grid">
          <RouterLink v-for="guide in officeGuides" :key="guide.to" :to="guide.to" class="v2-office-card v2-office-guide">
            <div class="v2-office-card-art" :data-tone="guide.tone" aria-hidden="true"><component :is="guide.icon" :size="48" :stroke-width="1.4" /></div>
            <div><p class="v2-office-kicker">{{ guide.label }}</p><h3>{{ guide.title }}</h3></div>
          </RouterLink>
        </div>
      </section>
    </div>
  </main>
  <main v-else id="v2-community-page" class="v2-office-stage" lang="vi">
    <section class="v2-office-hero v2-office-hero--community" aria-labelledby="v2-community-title">
      <MotionTrack class="v2-office-watermark" text="RAO VẶT" />
      <div class="v2-office-wrap">
        <p class="v2-office-kicker">Cộng đồng DOP</p>
        <h1 id="v2-community-title">Rao vặt &amp;<br>gian hàng đồng nghiệp.</h1>
      </div>
    </section>
    <div class="v2-office-wrap v2-office-body v2-office-community-content">
      <div class="v2-office-community-grid">
        <section class="v2-office-box" aria-labelledby="v2-office-board">
          <span class="v2-office-badge"><MessageSquare :size="16" /> Rao vặt</span>
          <h2 id="v2-office-board">Chưa mở đăng tin</h2>
          <p>Nơi chia sẻ, tìm đồ thất lạc và giới thiệu món ngon của đồng nghiệp.</p>
        </section>
        <aside class="v2-office-box v2-office-box--aside">
          <p class="v2-office-kicker">Ở công ty có DOP</p>
          <h2>Mua cùng cả team</h2>
          <p>Trong lúc chờ gian hàng mở, nhóm bạn vẫn có thể chọn món và chốt đơn chung.</p>
          <RouterLink class="v2-office-action" to="/group-orders">Đặt hàng nhóm <ArrowRight :size="17" /></RouterLink>
        </aside>
      </div>
      <section id="v2-office-shops" aria-labelledby="v2-office-shops-title">
        <div class="v2-office-row-head"><h2 id="v2-office-shops-title">Gian hàng đồng nghiệp</h2></div>
        <div class="v2-office-box v2-office-shop-empty"><Store :size="30" :stroke-width="1.5" /><p>Gian hàng đồng nghiệp chưa mở nhận đăng ký hay đặt món.</p></div>
      </section>
    </div>
  </main>
</template>
