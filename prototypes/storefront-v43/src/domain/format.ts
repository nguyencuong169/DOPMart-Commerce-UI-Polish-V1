export const money = (amount: number) => amount.toLocaleString('vi-VN') + 'đ'
export const compactMoney = (amount: number) => amount % 1000 === 0 ? amount / 1000 + 'k' : money(amount)
export const reduction = ({ originalPrice, price }: { originalPrice?: number; price: number }) =>
 originalPrice && originalPrice > price ? Math.round((1 - price / originalPrice) * 100) : 0
