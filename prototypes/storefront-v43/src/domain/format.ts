export const money = (amount: number) => amount.toLocaleString('vi-VN') + 'đ'
export const compactMoney = (amount: number) => amount % 1000 === 0 ? amount / 1000 + 'k' : money(amount)
export function reduction({originalPrice,price,parts}:{originalPrice?:number;price:number;parts?:readonly number[]}) {
 if(!originalPrice||originalPrice<=price)return 0
 return parts ? Math.floor((originalPrice-price)*100/originalPrice) : Math.round((1-price/originalPrice)*100)
}


// Keep SKU size as a separate caption, never appended to the catalog title.
export function unitCaption(unit:string, baseUnit?:string) {
 const size=baseUnit?.match(/(\d+(?:[.,]\d+)?)\s*(ml|kg|g|l)\b/i)
 if(!size||/\d+(?:[.,]\d+)?\s*(?:ml|kg|g|l)\b/i.test(unit))return unit
 return [unit,size[1]+' '+size[2].toLowerCase()].filter(Boolean).join(' · ')
}
