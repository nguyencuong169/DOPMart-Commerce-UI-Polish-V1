import {PRODUCTS} from "./mockData";
      export const vouchers = [
        { code: 'FREESHIP', title: 'FREESHIP', desc: 'Đơn từ 199.000đ', amount: 20000, tone: 'peach', icon: 'ticket', iconBg: 'var(--primary-tint)' },
        { code: 'DOP10', title: '-10%', desc: 'Đơn từ 299.000đ • Tối đa 30.000đ', amount: 30000, tone: 'cream-yellow', icon: '%', iconBg: 'var(--accent-soft)' },
        { code: 'COMBO30', title: '-30%', desc: 'Combo chọn lọc Giảm đến 30%', amount: 15000, tone: 'blush', icon: 'gift', iconBg: 'var(--primary-tint)' }
      ];

      export const comboDeals = PRODUCTS.filter(p => ['p9', 'p10', 'p11'].includes(p.id));

      export const catDealCards = [
        { id: 'drinks', title: 'Đồ uống', discount: '20%', prefix: 'Giảm đến', tone: 'rose', art: 'coca' },
        { id: 'snacks', title: 'Snack', discount: '30%', prefix: 'Giảm đến', tone: 'gold', art: 'lays' },
        { id: 'noodles', title: 'Mì & Ăn liền', discount: '25%', prefix: 'Giảm đến', tone: 'lilac', art: 'haohao' },
        { id: 'candy', title: 'Bánh kẹo', discount: '20%', prefix: 'Giảm đến', tone: 'mint', art: 'chocopie' },
        { id: 'combo', title: 'Combo', discount: '30%', prefix: 'Siêu tiết kiệm đến', tone: 'sky', art: 'combo' }
      ];

