import { categories, categoryOptions } from './catalog.ts'

// "Mới về" is a merchandising filter. Keep product category IDs unchanged.
export const newFilter = categories.length
export const newPath = 'san-pham?loc=moi'
export const shelfOptions = [
 categoryOptions[0],
 { value: newFilter, label: 'Mới về', icon: 'spark' },
 ...categoryOptions.slice(1),
]
export const shelfLabel = (value: number) =>
 value === newFilter ? 'Sản phẩm mới' : value ? categories[value] : 'Sản phẩm'
