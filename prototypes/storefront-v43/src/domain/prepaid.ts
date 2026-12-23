import { parsePrepaidCode } from '../../../../apps/prepaid-commerce.ts'
export {
 parsePrepaidCode, readPrepaidQuote, readPrepaidSettlement,
 type PrepaidMode, type PrepaidSelection, type PrepaidPlan, type PrepaidPurchase,
 type PrepaidCard, type PrepaidEntry, type PrepaidWallet, type PrepaidQuote,
} from '../../../../apps/prepaid-commerce.ts'

export function giftClaimUrl(code:string,href:string) {
 const value=parsePrepaidCode(code)
 const url=new URL(href)
 if(!value||!/^https?:$/.test(url.protocol))return null
 url.search=''
 url.hash='nhan-the?'+new URLSearchParams({ma:value})
 return url.href
}
