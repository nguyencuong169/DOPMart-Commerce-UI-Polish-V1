import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../src');
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf8');

describe('Phase 2 Smart Buttons contracts & design-tokens.css compliance', () => {
  it('SmartCartButton morphs add <-> stepper [- qty +] / summary with lockWidth slot, focus continuity and semantic CTA classes', () => {
    const src = read('components/common/SmartCartButton.vue');
    expect(src).toContain("mode: 'add' | 'stepper' | 'summary' | 'unavailable'");
    expect(src).toContain('<QuantitySelector');
    expect(src).toContain('<DopAsyncButton');
    expect(src).toContain('lock-width');
    expect(src).toContain('btn-primary');
    expect(src).toContain('btn-secondary');
    expect(src).toContain('aria-live="polite"');
    expect(src).toContain('if (locked.value) return;');

    const cardCss = read('assets/styles/components/product-cards.css');
    expect(cardCss).toContain('--v1-cart-slot-width');
    expect(src).toContain('Flip.getState(face)');
    expect(src).toContain('Flip.from(first');
    expect(cardCss).toContain('.smart-cart-motion-face');
    expect(cardCss).not.toContain('animation:cart-bridge');
  });

  it('VoucherActionButton implements Lưu mã -> Đang lưu… -> Đã lưu -> Sử dụng lifecycle with lockWidth and inline alert', () => {
    const src = read('components/deals/VoucherActionButton.vue');
    expect(src).toContain("idle: 'Lưu mã'");
    expect(src).toContain("pending: 'Đang lưu…'");
    expect(src).toContain("success: 'Đã lưu'");
    expect(src).toContain("'Mở giỏ nhóm' : 'Sử dụng'");
    expect(src).toContain("checking: 'Đang kiểm tra…'");
    expect(src).toContain("recovery: 'Kiểm tra lại'");
    expect(src).toContain("retry: 'Thử lại'");
    expect(src).toContain('lock-width');
    expect(src).toContain("phase === 'next' ? 'btn-primary' : 'btn-secondary'");
    expect(src).toContain('role="alert"');
    expect(src).toContain('if(props.disabled||props.busy||props.saving||props.checking||confirmed.value)return;');

    const dealsCss = read('assets/styles/pages/deals.css');
    expect(dealsCss).not.toContain('min-width:76px');
    expect(dealsCss).not.toContain('min-inline-size:110px');
  });

  it('AuthSubmitButton implements Đăng nhập -> Đang xác thực… -> Thành công -> Đang chuyển hướng… with lockWidth and design tokens', () => {
    const src = read('components/common/AuthSubmitButton.vue');
    expect(src).toContain("idle: 'Đăng nhập'");
    expect(src).toContain("pending: 'Đang xác thực…'");
    expect(src).toContain("success: 'Thành công'");
    expect(src).toContain('redirecting: props.redirectLabel');
    expect(src).toContain("'Đã tạo · Đang đăng nhập…'");
    expect(src).toContain("waiting: 'Xác thực trên thiết bị…'");
    expect(src).toContain('lock-width');
    expect(src).toContain("mode === 'passkey' ? 'btn-secondary' : 'btn-primary'");

    const authCss = read('assets/styles/pages/auth.css');
    expect(authCss).toContain('min-height: 46px');
    expect(authCss).toContain('border-radius: var(--radius-sm)');
    expect(authCss).toContain('background: var(--cta-primary-bg)');
  });
});
