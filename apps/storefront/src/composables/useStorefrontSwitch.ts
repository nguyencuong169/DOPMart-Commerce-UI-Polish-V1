import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { checkoutDraft } from '../stores/checkoutDraft';
import { groupCheckoutRoom } from '../stores/groupShopping';
import { commerce, checkoutState } from '../stores/commerce';
import { connected } from '../services/customer';

export function useStorefrontSwitch() {
  const route = useRoute();
  const canSwitch =
    typeof document !== 'undefined' &&
    document.querySelector('meta[name="dop-storefront-switch"][content="enabled"]') !== null;
  const design = __STOREFRONT_DESIGN__;
  // V2 remains available only by a legacy direct link. V43 runs separately.
  const otherDesigns = (['v1', 'v3'] as const).filter((name) => name !== design);

  const switchBlock = computed(() => {
    if (route.name === 'group-order' && groupCheckoutRoom.value === route.params.code) {
      return 'Hoàn tất thanh toán nhóm trước khi đổi giao diện.';
    }
    if (
      route.name === 'checkout' ||
      checkoutDraft.delivery ||
      checkoutDraft.voucher ||
      checkoutDraft.attempt ||
      checkoutState.coupon
    ) {
      return 'Hoàn tất thanh toán trước khi đổi giao diện.';
    }
    // Signed-in cart rows are saved, but their checkbox state lives in memory.
    if (connected.value && commerce.cart.some((item) => !item.checked)) {
      return 'Giỏ đang chọn một phần. Chọn lại tất cả trước khi đổi giao diện.';
    }
    return '';
  });

  const switchLinks = computed(() =>
    otherDesigns.map((name) => {
      const stageOnly = route.name === 'stage-news';
      const target = new URL(
        window.location.origin + (name === 'v1' && stageOnly ? '/' : route.fullPath),
      );
      target.searchParams.set('ui', name);
      return { name, href: target.href };
    }),
  );

  return {
    canSwitch,
    design,
    otherDesigns,
    switchBlock,
    switchLinks,
  };
}
