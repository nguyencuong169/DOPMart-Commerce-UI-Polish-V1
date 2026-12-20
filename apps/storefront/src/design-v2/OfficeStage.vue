<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import {
  ArrowRight,
  Boxes,
  Check,
  Clock3,
  MessageSquare,
  Newspaper,
  Plus,
  Store,
  UserRound,
  UsersRound,
} from '@lucide/vue';
import { RouterLink, useRoute } from 'vue-router';
import ProductArtworkImage from '../components/common/ProductArtworkImage.vue';
import { useBrowseBasket } from '../composables/useBrowseBasket';
import { connected, request, sessionReady } from '../services/customer';
import {
  hasPartnerStoresSnapshot,
  loadPartnerStores,
  partnerStores,
  partnerStoresError,
  partnerStoresLoading,
} from '../stores/catalog';
import type { PartnerStorePublic, Product } from '../types';
import { formatMoney } from '../utils/formatMoney';
import MotionTrack from './MotionTrack.vue';
import { stageTone } from './packTone';
import { stageArtwork, stageAvailable, stageBasketState, stageUnit } from './stageMerchandising';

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

const boothFilter = ref<'all' | 'open' | 'closed'>('all');
const addingSku = ref<string | null>(null);
const { add, lines: basketLines, blocked: groupBlocked, forGroup } = useBrowseBasket();

const openBoothCount = computed(() => partnerStores.filter(st => st.isOpenNow).length);
const closedBoothCount = computed(() => partnerStores.filter(st => !st.isOpenNow).length);
const filteredBooths = computed(() =>
  partnerStores.filter(st => {
    if (boothFilter.value === 'open') return st.isOpenNow;
    if (boothFilter.value === 'closed') return !st.isOpenNow;
    return true;
  }),
);

function boothStatusLabel(st: PartnerStorePublic) {
  if (st.isOpenNow) return 'Đang nhận đơn';
  if (st.availability === 'outside_hours') return 'Ngoài giờ mở bán';
  return 'Đang tạm nghỉ';
}

function dishPrice(product: Product) {
  return stageUnit(product)?.price ?? product.price;
}

function dishUnitName(product: Product) {
  return stageUnit(product)?.name || product.unit || 'món';
}

function dishBasket(product: Product) {
  return stageBasketState(product, basketLines.value);
}

async function quickAddDish(store: PartnerStorePublic, product: Product) {
  if (!store.isOpenNow || !stageAvailable(product) || groupBlocked.value || addingSku.value) return;
  const basket = dishBasket(product);
  if (basket.atLimit) return;
  addingSku.value = product.id;
  try {
    await add(product.id, 1, stageUnit(product)?.id);
  } finally {
    addingSku.value = null;
  }
}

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
  if (isNews.value) {
    void loadNews();
  } else {
    void loadPartnerStores();
  }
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
          <p>Gom món từ các gian hàng đồng nghiệp và kệ DOP chung một giỏ nhóm để giao tận bàn.</p>
          <RouterLink class="v2-office-action" to="/group-orders">Đặt hàng nhóm <ArrowRight :size="17" /></RouterLink>
        </aside>
      </div>

      <section id="v2-office-shops" aria-labelledby="v2-office-shops-title">
        <div class="v2-office-row-head v2-office-shops-head">
          <div>
            <p class="v2-office-kicker v2-office-shops-kicker">SÂN KHẤU GIAN HÀNG LIÊN KẾT</p>
            <h2 id="v2-office-shops-title">Gian hàng đồng nghiệp</h2>
          </div>
          <div v-if="partnerStores.length" class="v2-booth-filters" role="group" aria-label="Lọc trạng thái gian hàng">
            <button
              type="button"
              :aria-pressed="boothFilter === 'all'"
              @click="boothFilter = 'all'"
            >
              Tất cả · {{ partnerStores.length }}
            </button>
            <button
              type="button"
              :aria-pressed="boothFilter === 'open'"
              @click="boothFilter = 'open'"
            >
              Đang nhận đơn · {{ openBoothCount }}
            </button>
            <button
              v-if="closedBoothCount > 0"
              type="button"
              :aria-pressed="boothFilter === 'closed'"
              @click="boothFilter = 'closed'"
            >
              Tạm nghỉ · {{ closedBoothCount }}
            </button>
          </div>
        </div>

        <div v-if="partnerStoresLoading && !hasPartnerStoresSnapshot" class="v2-office-box v2-office-shop-empty" role="status">
          <Store :size="30" :stroke-width="1.5" aria-hidden="true" />
          <p>Đang tải danh sách gian hàng liên kết…</p>
        </div>
        <div v-else-if="partnerStoresError && !partnerStores.length" class="v2-office-box v2-office-shop-empty">
          <Store :size="30" :stroke-width="1.5" aria-hidden="true" />
          <p>Chưa tải được danh sách gian hàng. Vui lòng thử lại.</p>
          <button type="button" class="v2-office-action" @click="loadPartnerStores(true)">Thử lại</button>
        </div>
        <div v-else-if="!partnerStores.length" class="v2-office-box v2-office-shop-empty">
          <Store :size="30" :stroke-width="1.5" aria-hidden="true" />
          <p>Hiện chưa có gian hàng liên kết nào mở kệ.</p>
        </div>
        <div v-else-if="!filteredBooths.length" class="v2-office-box v2-office-shop-empty">
          <Store :size="30" :stroke-width="1.5" aria-hidden="true" />
          <p>Không có gian hàng nào trong nhóm trạng thái này.</p>
          <button type="button" class="v2-office-action" @click="boothFilter = 'all'">Xem tất cả gian hàng</button>
        </div>
        <div v-else class="v2-partner-booth-list">
          <article
            v-for="st in filteredBooths"
            :key="st.id"
            class="v2-partner-booth"
            :data-store-id="st.id"
            :data-store-tone="st.themeTone"
            :data-store-closed="!st.isOpenNow || undefined"
          >
            <span class="v2-booth-awning" aria-hidden="true"><i v-for="n in 9" :key="n" /></span>
            <header class="v2-booth-header">
              <div class="v2-booth-copy">
                <div class="v2-booth-badges">
                  <span class="v2-booth-status">{{ boothStatusLabel(st) }}</span>
                  <span class="v2-booth-hours"><Clock3 :size="14" aria-hidden="true" /> {{ st.dailyHours || 'Mở xuyên ngày' }}</span>
                  <span class="v2-booth-count">{{ st.activeProductCount }} món</span>
                </div>
                <h3>{{ st.name }}</h3>
                <p v-if="st.tagline" class="v2-booth-tagline">{{ st.tagline }}</p>
                <p v-if="st.description" class="v2-booth-desc">{{ st.description }}</p>
                <div v-if="st.ownerName || st.contactInfo" class="v2-booth-owner">
                  <span v-if="st.ownerName"><UserRound :size="14" aria-hidden="true" /> {{ st.ownerName }}</span>
                  <span v-if="st.contactInfo">· {{ st.contactInfo }}</span>
                </div>
              </div>
              <div class="v2-booth-cta">
                <RouterLink
                  class="v2-booth-visit"
                  :to="{ name: 'catalog', query: { store: st.id } }"
                >
                  Xem kệ gian hàng <ArrowRight :size="17" aria-hidden="true" />
                </RouterLink>
              </div>
            </header>

            <div class="v2-booth-shelf">
              <p v-if="!st.isOpenNow" class="v2-booth-paused-note" role="status">
                {{
                  st.availability === 'outside_hours'
                    ? `Gian hàng nhận đơn trong khung giờ ${st.dailyHours} (giờ Việt Nam). Bạn vẫn có thể xem trước thực đơn.`
                    : 'Gian hàng hiện đang tạm nghỉ nhận đơn mới. Các món bên dưới sẽ mở đặt lại ngay khi chủ quầy bật bán.'
                }}
              </p>

              <div v-if="st.previewProducts.length" class="v2-booth-dishes">
                <article
                  v-for="prod in st.previewProducts"
                  :key="prod.id"
                  class="v2-booth-dish"
                  :data-v2-tone="stageTone(stageArtwork(prod))"
                >
                  <RouterLink
                    class="v2-booth-dish-art"
                    :to="{ name: 'pdp', query: { id: prod.id } }"
                    tabindex="-1"
                    aria-hidden="true"
                  >
                    <ProductArtworkImage :product="stageArtwork(prod)" alt="" />
                  </RouterLink>
                  <div class="v2-booth-dish-body">
                    <RouterLink class="v2-booth-dish-name" :to="{ name: 'pdp', query: { id: prod.id } }">
                      {{ prod.name }}
                    </RouterLink>
                    <p class="v2-booth-dish-price">
                      <strong>{{ formatMoney(dishPrice(prod)) }}</strong>
                      <small>/ {{ dishUnitName(prod) }}</small>
                    </p>
                    <button
                      type="button"
                      class="v2-booth-pick"
                      :data-in-basket="dishBasket(prod).quantity > 0 || undefined"
                      :disabled="!st.isOpenNow || !stageAvailable(prod) || groupBlocked || addingSku === prod.id || dishBasket(prod).atLimit"
                      :aria-busy="addingSku === prod.id || undefined"
                      @click="quickAddDish(st, prod)"
                    >
                      <Check v-if="dishBasket(prod).quantity > 0 && st.isOpenNow" :size="15" aria-hidden="true" />
                      <Plus v-else-if="st.isOpenNow && stageAvailable(prod) && !dishBasket(prod).atLimit" :size="16" aria-hidden="true" />
                      <span v-if="!st.isOpenNow">{{ st.availability === 'outside_hours' ? 'Ngoài giờ' : 'Tạm nghỉ' }}</span>
                      <span v-else-if="!stageAvailable(prod)">Hết hàng</span>
                      <span v-else-if="dishBasket(prod).atLimit">Đã đủ</span>
                      <span v-else-if="dishBasket(prod).quantity > 0">Trong giỏ · {{ dishBasket(prod).quantity }}</span>
                      <span v-else>{{ forGroup ? 'Thêm nhóm' : 'Thêm vào giỏ' }}</span>
                    </button>
                  </div>
                </article>
              </div>
              <div v-else class="v2-booth-empty-menu">
                <Store :size="22" :stroke-width="1.6" aria-hidden="true" />
                <span>Gian hàng đang cập nhật thực đơn cho đợt mở bán kế tiếp.</span>
              </div>
            </div>
          </article>
        </div>
      </section>
    </div>
  </main>
</template>
