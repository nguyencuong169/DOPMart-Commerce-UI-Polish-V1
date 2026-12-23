export const taskRoutes = {
 checkout:'nhan-hang', payment:'thanh-toan', orders:'don-hang', order:'don-hang', account:'tai-khoan', prepaid:'the-tra-truoc', vouchers:'voucher', groupHome:'dat-hang-nhom', groupHistory:'lich-su-nhom', stores:'gian-hang',ads:'rao-vat',
} as const

export const contentRoutes = {
 about: { slug: 'gioi-thieu', title: 'Giới thiệu DOP Mart' },
 partners: { slug: 'gian-hang', title: 'Gian hàng liên kết' },
 login: { slug: 'dang-nhap', title: 'Đăng nhập' },
 register: { slug: 'dang-ky', title: 'Đăng ký' },
} as const

export type ContentView = keyof typeof contentRoutes
export type StorefrontView = ContentView | 'home' | 'shelf' | 'shop' | 'detail' | 'combo' | 'group'

// Store links belong on flowing public pages, not focused checkout or full-bleed detail.
export function usesStorefrontFooter(view: StorefrontView) {
 return view==='home'||view==='shelf'||view==='shop'||view==='group'||view==='about'||view==='partners'
}

export function isContentView(view: string): view is ContentView {
 return Object.hasOwn(contentRoutes, view)
}

export function contentViewForSlug(slug: string) {
 return (Object.keys(contentRoutes) as ContentView[]).find(view => contentRoutes[view].slug === slug)
}

export const accountRoutes = {
 overview: {slug:'tai-khoan',title:'Tổng quan',icon:'person'},
 profile: {slug:'ho-so',title:'Hồ sơ',icon:'edit-name'},
 addresses: {slug:'so-dia-chi',title:'Sổ địa chỉ',icon:'home-icon'},
 wallet: {slug:'vi-voucher',title:'Ví voucher',icon:'ticket'},
 wishlist: {slug:'yeu-thich',title:'Yêu thích',icon:'heart'},
} as const

export type AccountTab = keyof typeof accountRoutes
export function accountTabForSlug(slug:string):AccountTab|undefined {
 return (Object.keys(accountRoutes) as AccountTab[]).find(key=>accountRoutes[key].slug===slug)
}

export const promotionSections = [
 {id:'offers',slug:'khuyen-mai',title:'Món giảm giá',icon:'discount'},
 {id:'vouchers',slug:'voucher',title:'Voucher',icon:'ticket'},
] as const

export const groupSections = [
 {id:'start',slug:'dat-hang-nhom',title:'Bắt đầu',icon:'people'},
 {id:'history',slug:'lich-su-nhom',title:'Lịch sử đơn nhóm',icon:'orders'},
] as const

export const customerSections = [
 {id:'overview',slug:'tai-khoan',title:'Tổng quan',icon:'person'},
 {id:'orders',slug:'don-hang',title:'Đơn của tôi',icon:'orders'},
 {id:'profile',slug:'ho-so',title:'Thông tin cá nhân',icon:'edit-name'},
 {id:'addresses',slug:'so-dia-chi',title:'Sổ địa chỉ',icon:'home-icon'},
 {id:'wallet',slug:'vi-voucher',title:'Ví voucher',icon:'ticket'},
 {id:'wishlist',slug:'yeu-thich',title:'Yêu thích',icon:'heart'},
 {id:'payments',slug:'phuong-thuc-thanh-toan',title:'Phương thức thanh toán',icon:'bag'},
 {id:'notifications',slug:'cai-dat-thong-bao',title:'Cài đặt thông báo',icon:'bell'},
 {id:'seller',slug:'gian-hang-cua-toi',title:'Gian hàng của tôi',icon:'bag'},
] as const
