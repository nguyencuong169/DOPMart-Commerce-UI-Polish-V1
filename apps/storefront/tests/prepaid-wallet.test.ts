import { describe, expect, it } from 'vitest';
import { readPrepaidWallet,readPrepaidHistory,samePrepaidCard,prepaidCardFilter,type PrepaidCard } from '../../prepaid-commerce';
const createdAt='2026-12-31T10:00:00Z';
const card:PrepaidCard={id:'card',purchaseId:'purchase',name:'200k',faceValue:200000,balance:180000,status:'ACTIVE',createdAt,revision:1,ledgerVersion:'a'.repeat(64),ledgerCount:2};
const purchase={id:'purchase',planId:'plan',name:'200k',faceValue:200000,price:190000,status:'CONFIRMED',mode:'self',claimed:true,createdAt};
const debit={id:'debit',cardId:'card',kind:'DEBIT',amount:-20000,balanceAfter:180000,createdAt};
const issue={id:'issue',cardId:'card',kind:'ISSUE',amount:200000,balanceAfter:200000,createdAt:'2026-12-30T10:00:00Z'};
const wallet={cards:[card],purchases:[purchase],entries:[debit,issue]};
describe('W01 verified wallet contract',()=>{
 it('accepts a valid pinned wallet and ledger',()=>{
   expect(readPrepaidWallet(wallet)).toEqual(wallet);
   expect(readPrepaidHistory({card,entries:[debit,issue],pagination:{page:1,pageSize:100,entryCount:2,snapshot:card.ledgerVersion}},'card',1).card).toEqual(card);
 });
 it.each([
   {...wallet,purchases:null},
   {...wallet,cards:[{...card,balance:990000}]},
   {...wallet,cards:[{...card,balance:-1}]},
   {...wallet,cards:[card,card]},
   {...wallet,entries:[{...debit,cardId:'other'}]},
   {...wallet,entries:[{...debit,balanceAfter:200000}]},
   {...wallet,purchases:[{...purchase,claimCode:'other.'+'X'.repeat(43)}]},
   {...wallet,cards:[{...card,status:'USED'}]},
 ])('rejects malformed financial snapshot #%#',input=>expect(()=>readPrepaidWallet(input)).toThrow());
 it('rejects unrelated, duplicate or incomplete history',()=>{
   const pagination={page:1,pageSize:100,entryCount:2,snapshot:card.ledgerVersion};
   for(const entries of [[debit],[debit,debit],[debit,{...issue,cardId:'other'}]]){
     expect(()=>readPrepaidHistory({card,entries,pagination},'card',1)).toThrow();
   }
   expect(()=>readPrepaidHistory({card:{...card,id:'other'},entries:[debit,issue],pagination},'card',1)).toThrow();
 });
 it('distinguishes net-zero activity and status rather than only balance',()=>{
   expect(samePrepaidCard(card,{...card,ledgerCount:4,ledgerVersion:'b'.repeat(64)})).toBe(false);
   expect(prepaidCardFilter(card)).toBe('active');
   expect(prepaidCardFilter({...card,status:'SUSPENDED'})).toBe('suspended');
   expect(prepaidCardFilter({...card,balance:0,status:'REVERSED'})).toBe('closed');
   expect(prepaidCardFilter({...card,balance:0,status:'USED'})).toBe('closed');
 });
});
