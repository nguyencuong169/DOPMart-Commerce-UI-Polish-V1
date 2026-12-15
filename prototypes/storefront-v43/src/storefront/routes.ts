export const taskRoutes = {
 checkout:'nhan-hang', payment:'thanh-toan', orders:'don-hang', order:'don-hang', stores:'gian-hang',ads:'rao-vat',
} as const

export const contentRoutes = {
 about: { slug: 'gioi-thieu', title: 'Giới thiệu DOP Mart' },
 login: { slug: 'dang-nhap', title: 'Đăng nhập' },
 register: { slug: 'dang-ky', title: 'Đăng ký' },
} as const

export type ContentView = keyof typeof contentRoutes
export type StorefrontView = ContentView | 'home' | 'shelf' | 'shop' | 'detail' | 'combo' | 'group'

export function isContentView(view: string): view is ContentView {
 return Object.hasOwn(contentRoutes, view)
}

export function contentViewForSlug(slug: string) {
 return (Object.keys(contentRoutes) as ContentView[]).find(view => contentRoutes[view].slug === slug)
}
