<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { browseProductIds, catalog, catalogState, stores } from '../domain/catalog'
import { money, reduction } from '../domain/format'
import { cartWord, groupPaused } from '../domain/addTarget'
import ItemPhoto from '../components/ItemPhoto.vue'
import AppIcon from '../components/AppIcon.vue'
import IconButton from '../components/common/IconButton.vue'

const props = defineProps<{
  closed: (i: number) => boolean
  basket?: Record<string, number>
}>()

const demoCovers = [[4, 7, 0], [10, 8, 13], [2, 6]] as const
const stationBadges = [
  'Quầy mặn & ăn nhẹ',
  'Quầy lạnh & sữa tươi',
  'Quầy bánh & kẹo ngọt',
] as const

const activeStation = shallowRef<number | null>(null)

const stations = computed(() =>
  stores.map((store, index) => {
    const productIds = browseProductIds(index)
    const isClosed = props.closed(index)
    const coverIds = catalogState === 'demo'
      ? [...demoCovers[index]]
      : productIds.filter(id => Boolean(catalog[id]?.image)).slice(0, 3)
    const fallbackCovers = coverIds.length ? coverIds : productIds.slice(0, 3)
    const minPrice = productIds.length
      ? Math.min(...productIds.map(id => catalog[id].price))
      : 0
    const brands = [...new Set(
      productIds
        .map(id => catalog[id]?.brand?.trim())
        .filter((brand): brand is string => Boolean(brand))
    )].slice(0, 3)
    return {
      index,
      name: store.name,
      type: store.type,
      badge: stationBadges[index] ?? 'Quầy đối tác',
      closed: isClosed,
      count: productIds.length,
      covers: fallbackCovers,
      minPrice,
      brands,
      productIds,
    }
  })
)

const totalAvailable = computed(() =>
  stations.value.reduce((sum, station) => sum + (station.closed ? 0 : station.count), 0)
)

const spotlightItems = computed(() => {
  const selectedIdx = activeStation.value
  const selectedStation = selectedIdx === null ? undefined : stations.value[selectedIdx]
  const pool = selectedIdx === null
    ? stations.value.filter(s => !s.closed).flatMap(s => s.productIds.slice(0, 2).map(id => ({ id, stationName: s.name })))
    : (selectedStation && !selectedStation.closed
      ? selectedStation.productIds.slice(0, 6).map(id => ({ id, stationName: selectedStation.name }))
      : [])
  return pool.map(({ id, stationName }) => ({
    id,
    stationName,
    product: catalog[id],
    off: reduction(catalog[id]),
  }))
})
</script>

<template>
  <div class="v43-partners-stage">
    <header class="v43-partners-banner" aria-label="Thông tin gom đơn gian hàng">
      <div class="v43-partners-pills">
        <span class="v43-partners-pill is-highlight">
          <AppIcon name="store" />
          <span>{{ stations.length }} quầy · {{ totalAvailable }} món</span>
        </span>
        <span class="v43-partners-delivery">Gom một đơn · Miễn phí giao văn phòng</span>
      </div>
    </header>

    <div class="partner-list v43-partner-grid">
      <button
        v-for="station in stations"
        :key="station.name"
        type="button"
        data-act="open-store"
        :data-id="station.index"
        :aria-label="'Xem ' + station.name"
        :disabled="station.closed || !station.count"
        class="partner-link v43-partner-card"
        :class="{ 'is-closed': station.closed }"
      >
        <span class="v43-partner-top">
          <span class="v43-partner-status" :class="{ 'is-off': station.closed }">
            {{ station.closed ? 'Tạm đóng' : station.count + ' sản phẩm' }}
          </span>
        </span>

        <span class="partner-art v43-partner-art" aria-hidden="true">
          <span
            v-for="(sku, slot) in station.covers"
            :key="sku + '-' + slot"
            class="v43-partner-pack"
            :class="'slot-' + slot"
          >
            <ItemPhoto :item="sku" />
          </span>
        </span>

        <span class="partner-text v43-partner-body">
          <b>{{ station.name }}</b>
          <span class="v43-partner-desc">{{ station.type }}</span>
          <span v-if="station.brands.length" class="v43-partner-brands">
            <em v-for="brand in station.brands" :key="brand">{{ brand }}</em>
          </span>
          <small class="v43-partner-foot">
            <span>{{ station.closed ? 'Tạm đóng cửa' : station.minPrice ? 'Từ ' + money(station.minPrice) : 'Xem thực đơn' }}</span>
            <span class="v43-partner-cta">
              <span>Mở quầy</span>
              <AppIcon name="search" />
            </span>
          </small>
        </span>
      </button>
    </div>

    <section v-if="spotlightItems.length" class="v43-partner-spotlight" aria-labelledby="partner-spotlight-title">
      <div class="v43-spotlight-head">
        <div>
          <h3 id="partner-spotlight-title">Chọn nhanh tại quầy</h3>
          <p>Bấm vào món để xem chi tiết hoặc thêm thẳng vào giỏ chung.</p>
        </div>
        <div class="v43-spotlight-tabs" role="group" aria-label="Lọc nhanh theo quầy">
          <button
            type="button"
            class="v43-spotlight-tab"
            :aria-pressed="activeStation === null"
            @click="activeStation = null"
          >
            Tất cả
          </button>
          <button
            v-for="station in stations"
            :key="'tab-' + station.index"
            type="button"
            class="v43-spotlight-tab"
            :disabled="station.closed || !station.count"
            :aria-pressed="activeStation === station.index"
            @click="activeStation = station.index"
          >
            {{ station.name }}
          </button>
        </div>
      </div>

      <div class="v43-spotlight-grid">
        <article v-for="entry in spotlightItems" :key="entry.id" class="v43-spotlight-item">
          <button
            type="button"
            class="v43-spotlight-link"
            data-act="detail"
            :data-id="entry.id"
          >
            <span class="v43-spotlight-pedestal">
              <ItemPhoto :item="entry.id" />
            </span>
            <span class="v43-spotlight-copy">
              <small class="v43-spotlight-station">{{ entry.stationName }}</small>
              <b>{{ entry.product.name }}</b>
              <span class="v43-spotlight-price">
                <strong>{{ money(entry.product.price) }}</strong>
                <del v-if="entry.off && entry.product.originalPrice">{{ money(entry.product.originalPrice) }}</del>
                <small>/ {{ entry.product.unit }}</small>
              </span>
            </span>
          </button>
          <IconButton
            class="v43-spotlight-add btnadd"
            action="quick-add"
            icon="add-cart"
            :data-id="entry.id"
            :disabled="groupPaused"
            :label="'Thêm ' + entry.product.name + ' ' + cartWord()"
          >
            <small v-if="basket?.[entry.id]" class="result-qty">{{ basket[entry.id] }}</small>
          </IconButton>
        </article>
      </div>
    </section>

    <p class="partner-note">Món từ các gian hàng liên kết được DOP Mart gom chung và giao một lần tận khu vực làm việc.</p>
  </div>
</template>

<style scoped>
.v43-partners-stage {
  display: grid;
  gap: clamp(18px, 2.4vw, 28px);
}

.v43-partners-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.v43-partners-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.v43-partners-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-block-size: 34px;
  padding: 5px 13px;
  border-radius: 999px;
  border: 1px solid rgba(203, 230, 255, .22);
  background: rgba(255, 255, 255, .06);
  color: var(--secondary);
  font-size: .82rem;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.v43-partners-pill.is-highlight {
  background: rgba(255, 255, 255, .13);
  border-color: rgba(203, 230, 255, .38);
  color: var(--on-brand);
  font-weight: 600;
}

.v43-partners-pill :deep(.ico) {
  inline-size: 16px;
  block-size: 16px;
}

#drawer .v43-partner-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: clamp(14px, 2vw, 24px);
  min-height: 0;
  align-items: stretch;
}

.v43-partner-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 14px;
  padding: clamp(16px, 2vw, 22px);
  border-radius: 20px;
  border: 1px solid rgba(203, 230, 255, .24);
  background: linear-gradient(165deg, rgba(255, 255, 255, .115), rgba(255, 255, 255, .04));
  box-shadow: 0 14px 34px rgba(3, 19, 50, .2);
  text-align: left;
  transition: transform .2s ease, border-color .2s ease, background-color .2s ease;
}

@media (hover: hover) and (pointer: fine) {
  .v43-partner-card:not(:disabled):hover {
    transform: translateY(-3px);
    border-color: rgba(203, 230, 255, .48);
    background: linear-gradient(165deg, rgba(255, 255, 255, .155), rgba(255, 255, 255, .065));
  }
}

.v43-partner-card:disabled {
  opacity: .62;
  cursor: not-allowed;
}

.v43-partner-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
}

.v43-partner-badge {
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(7, 26, 66, .42);
  border: 1px solid rgba(203, 230, 255, .2);
  color: #dceeff;
  font-size: .75rem;
  font-weight: 600;
}

.v43-partner-status {
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(169, 243, 208, .16);
  color: #bff7dc;
  font-size: .75rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.v43-partner-status.is-off {
  background: rgba(255, 160, 178, .16);
  color: #ffd0d7;
}

.v43-partner-art {
  position: relative;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  width: 100%;
  height: clamp(132px, 18dvh, 176px);
  padding: 12px 10px 10px;
  border-radius: 16px;
  background: radial-gradient(circle at 50% 42%, rgba(255, 255, 255, .2), rgba(255, 255, 255, .04) 72%);
  border: 1px solid rgba(203, 230, 255, .14);
}

.v43-partner-pack {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  width: clamp(68px, 7.2vw, 96px);
  height: 82%;
  filter: drop-shadow(0 10px 14px rgba(2, 16, 48, .36));
  transition: transform .35s cubic-bezier(.2, .7, .2, 1);
}

.v43-partner-pack :deep(.photo) {
  width: 100%;
  height: 100%;
}

.v43-partner-pack.slot-0 {
  transform: rotate(-7deg) translateX(12%);
  height: 74%;
  z-index: 1;
}

.v43-partner-pack.slot-1 {
  height: 96%;
  z-index: 2;
}

.v43-partner-pack.slot-2 {
  transform: rotate(7deg) translateX(-12%);
  height: 76%;
  z-index: 1;
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .v43-partner-card:not(:disabled):hover .v43-partner-pack.slot-1 {
    transform: translateY(-6px) scale(1.04);
  }
}

.v43-partner-body {
  display: grid;
  gap: 6px;
  width: 100%;
}

.v43-partner-body b {
  font-size: clamp(1.18rem, 1.55vw, 1.55rem);
  font-weight: 600;
  letter-spacing: -.025em;
  color: var(--on-brand);
}

.v43-partner-desc {
  color: var(--secondary);
  font-size: .88rem;
  line-height: 1.42;
}

.v43-partner-brands {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 2px;
}

.v43-partner-brands em {
  font-style: normal;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, .08);
  color: #e4f1ff;
  font-size: .75rem;
  font-weight: 500;
}

.v43-partner-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 8px;
  padding-top: 10px;
  border-top: 1px solid rgba(203, 230, 255, .18);
  color: var(--on-brand);
  font-size: .84rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.v43-partner-cta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: #ffe29a;
}

.v43-partner-cta :deep(.ico) {
  inline-size: 16px;
  block-size: 16px;
}

/* Spotlight quick-pick shelf */
.v43-partner-spotlight {
  display: grid;
  gap: 14px;
  padding: clamp(16px, 2vw, 22px);
  border-radius: 20px;
  border: 1px solid rgba(203, 230, 255, .2);
  background: rgba(7, 26, 66, .34);
}

.v43-spotlight-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
}

.v43-spotlight-head h3 {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 600;
}

.v43-spotlight-head p {
  margin: 2px 0 0;
  color: var(--secondary);
  font-size: .84rem;
}

.v43-spotlight-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.v43-spotlight-tab {
  min-block-size: var(--hit);
  padding: 6px 13px;
  border-radius: 999px;
  border: 1px solid rgba(203, 230, 255, .22);
  background: rgba(255, 255, 255, .05);
  color: var(--secondary);
  font-size: .82rem;
  font-weight: 600;
}

.v43-spotlight-tab[aria-pressed=true] {
  background: var(--on-brand);
  border-color: var(--on-brand);
  color: #133c7f;
}

.v43-spotlight-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.v43-spotlight-item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 14px;
  border: 1px solid rgba(203, 230, 255, .18);
  background: linear-gradient(165deg, rgba(255, 255, 255, .09), rgba(255, 255, 255, .03));
}

.v43-spotlight-link {
  display: grid;
  grid-template-columns: 52px minmax(0, 1fr);
  align-items: center;
  gap: 10px;
  min-block-size: var(--hit);
  text-align: left;
}

.v43-spotlight-pedestal {
  display: grid;
  place-items: center;
  inline-size: 52px;
  block-size: 52px;
  padding: 4px;
  border-radius: 12px;
  background: radial-gradient(circle at 50% 38%, rgba(255, 255, 255, .2), rgba(255, 255, 255, .05));
  border: 1px solid rgba(203, 230, 255, .18);
}

.v43-spotlight-pedestal :deep(.photo) {
  inline-size: 100%;
  block-size: 100%;
}

.v43-spotlight-copy {
  display: grid;
  gap: 2px;
  min-inline-size: 0;
}

.v43-spotlight-station {
  color: #ffe29a;
  font-size: .74rem;
  font-weight: 600;
}

.v43-spotlight-copy b {
  font-size: .88rem;
  line-height: 1.3;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 1;
  overflow: hidden;
}

.v43-spotlight-price {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px;
  font-size: .82rem;
  font-variant-numeric: tabular-nums;
}

.v43-spotlight-price del,
.v43-spotlight-price small {
  color: var(--secondary);
  font-size: .75rem;
}

.v43-spotlight-add {
  inline-size: var(--hit);
  block-size: var(--hit);
  border-radius: 12px;
  background: rgba(255, 255, 255, .12);
  border: 1px solid rgba(203, 230, 255, .24);
}

#drawer .partner-note {
  margin: 0;
  text-align: center;
  color: var(--secondary);
  font-size: .84rem;
}

@media (max-width: 960px) {
  #drawer .v43-partner-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
  .v43-spotlight-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .v43-spotlight-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .v43-partner-art {
    height: 124px;
  }
  .v43-partner-pack {
    width: 72px;
  }
}

.v43-partners-delivery {
 color:var(--secondary);font-size:var(--label);align-self:center
}
.v43-partner-art {
 height:clamp(146px,21dvh,180px);
}
.v43-partner-pack {
 width:clamp(78px,9vw,105px);max-width:33%;
}
#drawer .v43-partner-card .v43-partner-pack :deep(.pack) {
 height:96%;max-width:100%;margin:0;transform:none;
}
@media(max-width:640px){
 .v43-partner-art{height:142px}
}
</style>
