import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../src');
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf8');

describe('Phase 3 Smart Cards contracts', () => {
  it('VoucherProgressMeter covers all 4 states, a11y live region and reduced motion', () => {
    const src = read('components/common/VoucherProgressMeter.vue');
    expect(src).toContain("data-state");
    expect(src).toContain('role="status"');
    expect(src).toContain('aria-live="polite"');
    expect(src).toContain('prefers-reduced-motion: reduce');
    expect(src).toContain('cart-voucher-progress');
    expect(src).toContain('mini-voucher-progress');
  });

  it('SmartCartItemCard supports full, compact (>=44px QuantitySelector), and group (.cart25-row.gs-line) variants', () => {
    const src = read('components/cart/SmartCartItemCard.vue');
    expect(src).toContain("variant === 'group'");
    expect(src).toContain("variant === 'compact'");
    expect(src).toContain('class="cart25-row gs-line"');
    expect(src).toContain('class="cart25-row"');
    expect(src).toContain('<QuantitySelector');
    expect(src).toContain('min-width: var(--btn-height-md)');
    expect(src).toContain('min-height: var(--btn-height-md)');
    expect(src).toContain('prefers-reduced-motion: reduce');
    expect(src).not.toContain('qty-box-sm');
  });

  it('SmartCartItemCard keeps mobile unit price math tied to confirmed item.qty during optimistic updates', () => {
    const src = read('components/cart/SmartCartItemCard.vue');
    expect(src).toContain('<small v-if="item.qty > 1">{{ formatMoney(item.unitPrice) }} × {{ item.qty }} =</small>');
    expect(src).not.toContain('{{ formatMoney(item.unitPrice) }} × {{ effectiveQty }}');
  });

  it('SmartComboCard wraps ProductCard with all 5 states, locked retry CTA and never prints child-item text list', () => {
    const src = read('components/combo/SmartComboCard.vue');
    expect(src).toContain('<ProductCard');
    expect(src).toContain('data-combo-state');
    expect(src).toContain("'loading-art'");
    expect(src).toContain("'content-error'");
    expect(src).toContain("'sold-out'");
    expect(src).toContain("'partial-out'");
    expect(src).toContain("'ready'");
    expect(src).toContain('<DopAsyncButton');
    expect(src).toContain('lock-width');
    expect(src).toContain("emit('retryContents')");
    expect(src).not.toContain('comboItems');
  });

  it('CartPage, CartListContent, CartModal, GroupOrderPage, CatalogPage and PartnerVoucherChooser adopt Phase 3 components', () => {
    const cartPage = read('pages/CartPage.vue');
    expect(cartPage).toContain('<SmartCartItemCard');
    expect(cartPage).toContain('<VoucherProgressMeter');
    expect(cartPage).toContain('useCartActionScope');

    const cartList = read('components/CartListContent.vue');
    expect(cartList).toContain('<SmartCartItemCard');
    expect(cartList).toContain('<VoucherProgressMeter');
    expect(cartList).toContain('<DopAsyncButton');
    expect(cartList).not.toContain('qty-box-sm');

    const cartModal = read('components/CartModal.vue');
    expect(cartModal).toContain('useCartActionScope');
    expect(cartModal).toContain('runLineMutation');

    const groupPage = read('pages/GroupOrderPage.vue');
    expect(groupPage).toContain('<SmartCartItemCard');
    expect(groupPage).toContain('variant="group"');

    const catalogPage = read('pages/CatalogPage.vue');
    expect(catalogPage).toContain('<SmartComboCard');

    const partnerChooser = read('components/deals/PartnerVoucherChooser.vue');
    expect(partnerChooser).toContain('<DopAsyncButton');
    expect(partnerChooser).toContain('lock-width');
  });

  it('Smart action buttons enforce duplicate-request locks in both UI and script handlers', () => {
    const asyncBtn = read('components/common/DopAsyncButton.vue');
    expect(asyncBtn).toContain(':disabled="locked"');
    expect(asyncBtn).toContain('if (locked.value) { event.preventDefault(); return; }');

    const smartCartBtn = read('components/common/SmartCartButton.vue');
    expect(smartCartBtn).toContain('if (locked.value) return;');

    const voucherBtn = read('components/deals/VoucherActionButton.vue');
    expect(voucherBtn).toContain('if(props.disabled||props.busy||props.saving||props.checking||confirmed.value)return;');

    const qtySel = read('components/common/QuantitySelector.vue');
    expect(qtySel).toContain('if (props.disabled || isBusy.value || (delta > 0 && props.increaseDisabled)) return;');

    const cartScope = read('composables/useCartActionScope.ts');
    expect(cartScope).toContain('if (state.busy) return false;');

    const asyncAction = read('composables/useAsyncAction.ts');
    expect(asyncAction).toContain('if (disposed || latched || options.guard?.() === false) return undefined;');
    expect(asyncAction).toContain("latched = BUSY_PHASES.includes(next);");
  });
});
