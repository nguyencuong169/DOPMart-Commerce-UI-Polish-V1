export function quote(subtotal:number,p:{kind:string;value:number;minimum:number;active:boolean;startsAt:Date|null;endsAt:Date|null}|null,now=new Date()){
 if(!Number.isSafeInteger(subtotal)||subtotal<0||subtotal>2000000000)throw Error('subtotal');
 const shippingFee=15000;let discount=0;
 if(p){if(!p.active||subtotal<p.minimum||(p.startsAt&&p.startsAt>now)||(p.endsAt&&p.endsAt<=now)||!Number.isInteger(p.value)||p.value<=0)throw Error('voucher');switch(p.kind){case 'fixed':discount=Math.min(subtotal,p.value);break;case 'percent':if(p.value>100)throw Error('percent');discount=Math.floor(subtotal*p.value/100);break;case 'shipping':discount=Math.min(shippingFee,p.value);break;default:throw Error('kind');}}
 return {subtotal,shippingFee,discount,total:subtotal+shippingFee-discount};
}
export function transition(from:string,to:string){return ({pending:['confirmed','cancelled'],confirmed:['shipping','cancelled'],shipping:['completed']} as Record<string,string[]>)[from]?.includes(to)??false;}
