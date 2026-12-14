import { categories, categoryOptions, catalogState, liveCategories, productCategoryName } from './catalog.ts'

// "Mới về" is a merchandising filter. Keep product category IDs unchanged.
export const newFilter = categories.length
export const newPath = 'san-pham?loc=moi'
export const shelfOptions = [
 categoryOptions[0],
 { value: newFilter, label: 'Mới về', icon: 'spark' },
 ...categoryOptions.slice(1),
]
export const currentShelfOptions = () => catalogState==='demo'?shelfOptions:[...shelfOptions.slice(0,2),...liveCategories]
export const shelfLabel = (value: number) =>
 value === newFilter ? 'Sản phẩm mới' : value ? productCategoryName(value) : 'Sản phẩm'
