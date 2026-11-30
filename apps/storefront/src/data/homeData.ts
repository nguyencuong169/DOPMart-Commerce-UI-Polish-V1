    export const HERO_SLIDES = [
      {
        titleMain: 'Siêu thị đồ ăn vặt',
        titleBreak: '',
        titleAccent: 'tại công ty',
        sub: 'Snack, đồ uống, mì ly & bánh kẹo — Phục vụ 8:30 – 17:30, giao nhanh tận bàn làm việc.',
        primaryLabel: 'Đặt ăn vặt ngay →',
        primaryAction: "scrollToSection('new-shelf')",
        outlineLabel: 'Combo nhóm đồng nghiệp',
        outlineAction: "switchView('deals')",
        bg: 'radial-gradient(circle at 84% 25%, #FFE4BC 0%, #FFF7EC 38%, #F7F5F0 85%)',
        visual: 'basket'
      },
      {
        titleMain: 'Teabreak Xế Chiều',
        titleBreak: 'Combo ',
        titleAccent: 'Giảm Đến 30%',
        sub: 'Tụ tập nhâm nhi cùng đồng nghiệp với snack giòn rụm & nước ngọt mát lạnh, đặt nhóm siêu hời.',
        primaryLabel: 'Xem combo nhóm →',
        primaryAction: "openCollection('Combo Tiết Kiệm', 'combo')",
        outlineLabel: 'Săn mã FREESHIP',
        outlineAction: "switchView('deals')",
        bg: 'radial-gradient(circle at 84% 25%, #FFD7D5 0%, #FFF3F1 40%, #F7F5F0 85%)',
        visual: 'combo'
      },
      {
        titleMain: 'Ở nhà có vợ,',
        titleBreak: 'ở công ty ',
        titleAccent: 'có DOP Mart',
        sub: 'Small Money – Big Happy! Nạp năng lượng giờ làm từ 8:30 – 17:30 với đồ ăn vặt chính hãng.',
        primaryLabel: 'Khám phá kệ ăn vặt →',
        primaryAction: "switchView('catalog')",
        outlineLabel: 'Tích điểm đồng nghiệp',
        outlineAction: "switchView('account', 'overview')",
        bg: 'radial-gradient(circle at 84% 25%, #FFE8A3 0%, #FFF9E6 42%, #F7F5F0 85%)',
        visual: 'brand'
      },
      {
        titleMain: '<span style="white-space: nowrap;">Mở cửa từ 8:30 - 17:30</span>',
        titleBreak: '',
        titleAccent: '<span style="white-space: nowrap;">Freeship Nội bộ Văn Phòng</span>',
        sub: 'Giao thần tốc tới các tòa nhà văn phòng tại Tây Hồ, Cầu Giấy, Đống Đa, Hoàn Kiếm, Hai Bà Trưng.',
        primaryLabel: 'Chọn món ngay →',
        primaryAction: "switchView('catalog')",
        outlineLabel: 'Theo dõi đơn nhóm',
        outlineAction: "switchView('orders')",
        bg: 'radial-gradient(circle at 84% 25%, #D8F5E5 0%, #F2FBF6 42%, #F7F5F0 85%)',
        visual: 'delivery'
      }
    ];
    export const PANTRY_RITUALS = [
      { id: 'morning', label: '☀️ 8:30 Sáng tỉnh táo', cats: ['drinks', 'candy'], toast: 'Gợi ý 8:30: Nước mát & bánh ngọt nạp năng lượng đầu giờ' },
      { id: 'lunch', label: '🍜 11:30 Bữa phụ trưa', cats: ['noodles', 'dry'], toast: 'Gợi ý 11:30: Mì ly & đồ khô tiện lợi ngay tại văn phòng' },
      { id: 'teabreak', label: '🧋 15:00 Teabreak cả phòng', cats: ['snacks', 'combo', 'drinks'], toast: 'Gợi ý 15:00: Snack & combo chia sẻ cùng đồng nghiệp' },
      { id: 'deadline', label: '🌙 17:00 Chạy deadline', cats: ['noodles', 'snacks', 'sale'], toast: 'Gợi ý 17:00: Nạp nhanh năng lượng cuối ngày làm việc' }
    ];