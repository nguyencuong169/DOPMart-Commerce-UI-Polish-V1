import type { Product } from '../types';

    const CATEGORIES = [
      { id: 'drinks', name: 'Đồ uống' },
      { id: 'snacks', name: 'Snack' },
      { id: 'noodles', name: 'Mì & Ăn liền' },
      { id: 'candy', name: 'Bánh kẹo' },
      { id: 'dry', name: 'Đồ khô' },
      { id: 'combo', name: 'Combo' },
      { id: 'sale', name: 'Ưu đãi' }
    ];

    const PRODUCTS: Product[] = [
      {
        id: 'p1',
        name: 'Coca-Cola 330ml',
        unit: 'Lon 330ml',
        brand: 'Coca-Cola Việt Nam',
        origin: 'Việt Nam',
        shelfLife: '12 tháng kể từ NSX',
        calories: '139 kcal',
        sugar: '35g',
        sodium: '15mg',
        protein: '0g',
        category: 'drinks',
        price: 15000,
        oldPrice: null,
        badge: 'Mới',
        isNew: true,
        isFeatured: true,
        artType: 'coca',
        desc: 'Nước giải khát có ga Coca-Cola lon 330ml hương vị nguyên bản sảng khoái tức thì cho mỗi bữa ăn.'
      },
      {
        id: 'p2',
        name: "Lay's Classic 52g",
        unit: 'Gói 52g',
        brand: 'PepsiCo Foods',
        origin: 'Việt Nam',
        shelfLife: '6 tháng kể từ NSX',
        calories: '280 kcal',
        sugar: '1.5g',
        sodium: '290mg',
        protein: '3.2g',
        category: 'snacks',
        price: 18000,
        oldPrice: null,
        badge: 'Mới',
        isNew: true,
        isFeatured: true,
        artType: 'lays',
        desc: 'Snack khoai tây tự nhiên Lay’s Classic lát mỏng giòn rụm, vị mặn dịu thơm ngon.'
      },
      {
        id: 'p3',
        name: 'Choco Pie 12 cái',
        unit: 'Hộp 12 cái (396g)',
        brand: 'Orion',
        origin: 'Việt Nam',
        shelfLife: '12 tháng kể từ NSX',
        calories: '140 kcal / bánh',
        sugar: '11g',
        sodium: '65mg',
        protein: '1.5g',
        category: 'candy',
        price: 45000,
        oldPrice: null,
        badge: 'Mới',
        isNew: true,
        isFeatured: true,
        artType: 'chocopie',
        desc: 'Bánh Orion Choco-Pie hộp 12 cái mềm mịn phủ sô-cô-la cùng nhân marshmallow dẻo thơm.'
      },
      {
        id: 'p4',
        name: 'Nước suối Lavie 500ml',
        unit: 'Chai 500ml',
        brand: 'La Vie (Nestlé)',
        origin: 'Việt Nam',
        shelfLife: '24 tháng kể từ NSX',
        calories: '0 kcal',
        sugar: '0g',
        sodium: '12mg',
        protein: '0g',
        category: 'drinks',
        price: 7000,
        oldPrice: null,
        badge: 'Mới',
        isNew: true,
        isFeatured: true,
        artType: 'lavie',
        desc: 'Nước khoáng thiên nhiên La Vie 500ml thanh mát, bổ sung 6 khoáng chất thiết yếu mỗi ngày.'
      },
      {
        id: 'p5',
        name: 'Mì Hảo Hảo tôm chua cay',
        unit: 'Ly 67g',
        brand: 'Acecook Việt Nam',
        origin: 'Việt Nam',
        shelfLife: '6 tháng kể từ NSX',
        calories: '298 kcal',
        sugar: '3.8g',
        sodium: '1120mg',
        protein: '6.1g',
        category: 'noodles',
        price: 8000,
        oldPrice: 11000,
        badge: 'Mới',
        isNew: false,
        isFeatured: true,
        artType: 'haohao',
        desc: 'Mì ly Hảo Hảo hương vị tôm chua cay trứ danh, tiện lợi chỉ sau 3 phút.'
      },
      {
        id: 'p6',
        name: 'Đậu Phộng Cay Tân Tân 150g',
        unit: 'Hũ 150g',
        brand: 'Tân Tân',
        origin: 'Việt Nam',
        shelfLife: '9 tháng kể từ NSX',
        calories: '165 kcal / 30g',
        sugar: '4.2g',
        sodium: '190mg',
        protein: '6.8g',
        category: 'dry',
        price: 24000,
        oldPrice: 29000,
        badge: '-17%',
        isNew: false,
        isFeatured: true,
        artType: 'dryjar',
        desc: 'Đậu phộng da cá giòn rụm vị cay đậm đà, thích hợp nhâm nhi cùng bạn bè.'
      },
      {
        id: 'p7',
        name: 'Combo Coca-Cola & Lay’s Classic',
        unit: 'Combo 2 món',
        brand: 'DOP Mart Combo',
        origin: 'Việt Nam',
        shelfLife: '6 tháng kể từ NSX',
        calories: '419 kcal / combo',
        sugar: '36.5g',
        sodium: '305mg',
        protein: '3.2g',
        category: 'combo',
        price: 29000,
        oldPrice: 33000,
        badge: 'Combo',
        isNew: false,
        isFeatured: true,
        artType: 'combo',
        desc: 'Combo tiết kiệm gồm 1 lon Coca-Cola 330ml và 1 gói khoai tây Lay’s Classic 52g.'
      },
      {
        id: 'p8',
        name: 'Bánh Quy Bơ Danisa 200g',
        unit: 'Hộp 200g',
        brand: 'Danisa',
        origin: 'Indonesia',
        shelfLife: '15 tháng kể từ NSX',
        calories: '150 kcal / 30g',
        sugar: '7.5g',
        sodium: '85mg',
        protein: '1.8g',
        category: 'sale',
        price: 49000,
        oldPrice: 70000,
        badge: '-30%',
        isNew: false,
        isFeatured: true,
        artType: 'chocopie',
        desc: 'Ưu đãi tuần này giảm đến 30% cho bánh quy bơ thơm giòn.'
      },
      {
        id: 'p9',
        name: 'Combo Giải lao văn phòng',
        unit: '2 Coca-Cola + Lay’s + Hảo Hảo',
        brand: 'DOP Mart Combo',
        origin: 'Việt Nam',
        shelfLife: '6 tháng kể từ NSX',
        calories: '856 kcal / combo',
        sugar: '75g',
        sodium: '1440mg',
        protein: '9.3g',
        category: 'combo',
        price: 46000,
        oldPrice: 58000,
        badge: '-20%',
        isNew: false,
        isFeatured: false,
        artType: 'combo_office',
        desc: 'Combo nạp năng lượng xế chiều gồm 2 lon Coca-Cola 330ml, 1 gói khoai tây Lay’s Classic và 1 ly mì Hảo Hảo.'
      },
      {
        id: 'p10',
        name: 'Combo Năng lượng cả ngày',
        unit: 'Pepsi + Sting + Snack Tôm',
        brand: 'DOP Mart Combo',
        origin: 'Việt Nam',
        shelfLife: '6 tháng kể từ NSX',
        calories: '510 kcal / combo',
        sugar: '62g',
        sodium: '310mg',
        protein: '2.4g',
        category: 'combo',
        price: 48000,
        oldPrice: 64000,
        badge: '-25%',
        isNew: false,
        isFeatured: false,
        artType: 'combo_energy',
        desc: 'Bộ đôi giải khát sảng khoái Pepsi & Sting dâu kết hợp cùng snack tôm giòn rụm.'
      },
      {
        id: 'p11',
        name: 'Combo Mì ăn liền tiện lợi',
        unit: '3 Ly Omachi & Cung Đình',
        brand: 'DOP Mart Combo',
        origin: 'Việt Nam',
        shelfLife: '6 tháng kể từ NSX',
        calories: '920 kcal / combo',
        sugar: '11g',
        sodium: '3150mg',
        protein: '18g',
        category: 'combo',
        price: 31500,
        oldPrice: 45000,
        badge: '-30%',
        isNew: false,
        isFeatured: false,
        artType: 'combo_noodle',
        desc: 'Combo 3 ly mì ăn liền cao cấp tiện lợi cho bữa sáng hoặc tăng ca tối.'
      },
      {
        id: 'p12',
        name: 'Red Bull 250ml',
        unit: 'Lon 250ml',
        brand: 'Red Bull Việt Nam',
        origin: 'Việt Nam',
        shelfLife: '18 tháng kể từ NSX',
        calories: '115 kcal / lon',
        sugar: '27g',
        sodium: '200mg',
        protein: '0g',
        category: 'drinks',
        price: 15000,
        oldPrice: null,
        badge: 'Mới',
        isNew: true,
        isFeatured: true,
        artType: 'coca',
        desc: 'Nước ngọt ga Red Bull lon 250ml, nạp năng lượng ngay cho những giờ làm việc căng thẳng.'
      },
      {
        id: 'p13',
        name: 'Sting Dâu 330ml',
        unit: 'Lon 330ml',
        brand: 'PepsiCo Việt Nam',
        origin: 'Việt Nam',
        shelfLife: '12 tháng kể từ NSX',
        calories: '130 kcal / lon',
        sugar: '34g',
        sodium: '150mg',
        protein: '0g',
        category: 'drinks',
        price: 12000,
        oldPrice: null,
        badge: 'Mới',
        isNew: true,
        isFeatured: true,
        artType: 'lavie',
        desc: 'Nước giải khát Sting hương dâu lon 330ml, vị chua ngọt sảng khoái giải khát ngay.'
      },
      {
        id: 'p14',
        name: 'Pepsi 330ml',
        unit: 'Lon 330ml',
        brand: 'PepsiCo Việt Nam',
        origin: 'Việt Nam',
        shelfLife: '12 tháng kể từ NSX',
        calories: '140 kcal / lon',
        sugar: '36g',
        sodium: '12mg',
        protein: '0g',
        category: 'drinks',
        price: 13000,
        oldPrice: null,
        badge: 'Mới',
        isNew: true,
        isFeatured: true,
        artType: 'coca',
        desc: 'Pepsi lon 330ml hương cola cổ điển, bọt nước sảng khoái giải khát hoàn hảo.'
      },
      {
        id: 'p15',
        name: 'Bánh Quy Oreo 100g',
        unit: 'Hộp 100g',
        brand: 'Mondelez Việt Nam',
        origin: 'Indonesia',
        shelfLife: '9 tháng kể từ NSX',
        calories: '500 kcal / 100g',
        sugar: '40g',
        sodium: '80mg',
        protein: '5g',
        category: 'candy',
        price: 25000,
        oldPrice: null,
        badge: 'Mới',
        isNew: false,
        isFeatured: true,
        artType: 'chocopie',
        desc: 'Bánh quy Oreo hộp 100g, lớp kem trắng thơm giữa hai lớp bánh quy đen giòn.'
      }
    ];

    /* Account State matching 6335.png */
    const DEFAULT_USER = {
      name: 'Nguyễn Hoàng Huy',
      phone: '0363 169 231',
      email: 'huy.dopmart@gmail.com',
      dob: '01/10/2001',
      tier: 'Thành viên',
      points: 420
    };

    const DEFAULT_ADDRESSES = [
      {
        id: 'addr1',
        label: 'Văn phòng Tây Hồ',
        detail: '428 Lạc Long Quân, Phường Tây Hồ, Hà Nội',
        isDefault: true,
        type: 'office'
      },
      {
        id: 'addr2',
        label: 'Nhà riêng',
        detail: '27 ngõ 74/40 Thượng Thanh, Phường Việt Hưng, Hà Nội',
        isDefault: false,
        type: 'home'
      }
    ];

    const DEFAULT_ORDERS = [
      {
        id: 'DOP241128-0038',
        dateLabel: '28/11/2026 • 10:24',
        isoDate: '2026-11-28',
        statusKey: 'delivered',
        status: 'Đã giao',
        statusNote: 'Đã nhận hàng: 28/11/2026',
        items: [
          { id: 'p1', qty: 2 },
          { id: 'p2', qty: 1 },
          { id: 'p5', qty: 2 },
          { id: 'p4', qty: 1 },
          { id: 'p3', qty: 1 }
        ],
        total: 99000
      },
      {
        id: 'DOP241126-0029',
        dateLabel: '26/11/2026 • 14:08',
        isoDate: '2026-11-26',
        statusKey: 'shipping',
        status: 'Đang giao',
        statusNote: 'Dự kiến: 26/11/2026 (15:30)',
        items: [
          { id: 'p4', qty: 2 },
          { id: 'p3', qty: 1 },
          { id: 'p2', qty: 1 },
          { id: 'p1', qty: 1 }
        ],
        total: 72000
      },
      {
        id: 'DOP241125-0027',
        dateLabel: '25/11/2026 • 09:16',
        isoDate: '2026-11-25',
        statusKey: 'pending',
        status: 'Chờ xác nhận',
        statusNote: 'Đang xử lý đơn hàng',
        items: [
          { id: 'p1', qty: 2 },
          { id: 'p5', qty: 3 },
          { id: 'p2', qty: 2 },
          { id: 'p4', qty: 2 },
          { id: 'p3', qty: 1 }
        ],
        total: 118000
      },
      {
        id: 'DOP241122-0021',
        dateLabel: '22/11/2026 • 16:37',
        isoDate: '2026-11-22',
        statusKey: 'delivered',
        status: 'Đã giao',
        statusNote: 'Đã nhận hàng: 22/11/2026',
        items: [
          { id: 'p2', qty: 2 },
          { id: 'p3', qty: 1 },
          { id: 'p4', qty: 2 },
          { id: 'p1', qty: 1 }
        ],
        total: 85000
      },
      {
        id: 'DOP241118-0019',
        dateLabel: '18/11/2026 • 11:02',
        isoDate: '2026-11-18',
        statusKey: 'cancelled',
        status: 'Đã hủy',
        statusNote: 'Đơn hàng đã được hủy',
        items: [
          { id: 'p1', qty: 1 },
          { id: 'p2', qty: 1 }
        ],
        total: 33000
      },
      {
        id: 'DOP241115-0016',
        dateLabel: '15/11/2026 • 18:12',
        isoDate: '2026-11-15',
        statusKey: 'delivered',
        status: 'Đã giao',
        statusNote: 'Đã nhận hàng: 15/11/2026',
        items: [
          { id: 'p3', qty: 1 },
          { id: 'p1', qty: 2 }
        ],
        total: 75000
      },
      {
        id: 'DOP241112-0014',
        dateLabel: '12/11/2026 • 12:05',
        isoDate: '2026-11-12',
        statusKey: 'shipping',
        status: 'Đang giao',
        statusNote: 'Dự kiến: 12/11/2026 (13:30)',
        items: [
          { id: 'p7', qty: 1 },
          { id: 'p4', qty: 2 }
        ],
        total: 43000
      },
      {
        id: 'DOP241109-0011',
        dateLabel: '09/11/2026 • 15:40',
        isoDate: '2026-11-09',
        statusKey: 'delivered',
        status: 'Đã giao',
        statusNote: 'Đã nhận hàng: 09/11/2026',
        items: [
          { id: 'p2', qty: 3 },
          { id: 'p5', qty: 2 }
        ],
        total: 70000
      },
      {
        id: 'DOP241106-0009',
        dateLabel: '06/11/2026 • 08:50',
        isoDate: '2026-11-06',
        statusKey: 'delivered',
        status: 'Đã giao',
        statusNote: 'Đã nhận hàng: 06/11/2026',
        items: [
          { id: 'p1', qty: 3 },
          { id: 'p4', qty: 2 }
        ],
        total: 59000
      },
      {
        id: 'DOP241104-0007',
        dateLabel: '04/11/2026 • 17:15',
        isoDate: '2026-11-04',
        statusKey: 'delivered',
        status: 'Đã giao',
        statusNote: 'Đã nhận hàng: 04/11/2026',
        items: [
          { id: 'p6', qty: 1 },
          { id: 'p2', qty: 2 }
        ],
        total: 60000
      },
      {
        id: 'DOP241102-0005',
        dateLabel: '02/11/2026 • 11:28',
        isoDate: '2026-11-02',
        statusKey: 'delivered',
        status: 'Đã giao',
        statusNote: 'Đã nhận hàng: 02/11/2026',
        items: [
          { id: 'p8', qty: 1 },
          { id: 'p4', qty: 1 }
        ],
        total: 56000
      },
      {
        id: 'DOP241101-0002',
        dateLabel: '01/11/2026 • 19:45',
        isoDate: '2026-11-01',
        statusKey: 'delivered',
        status: 'Đã giao',
        statusNote: 'Đã nhận hàng: 01/11/2026',
        items: [
          { id: 'p1', qty: 2 },
          { id: 'p5', qty: 2 }
        ],
        total: 46000
      }
    ];


export { CATEGORIES,PRODUCTS,DEFAULT_USER,DEFAULT_ADDRESSES,DEFAULT_ORDERS };