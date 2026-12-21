// Search behavior mirrored from apps/storefront/src/utils/smartSearch.ts.
interface SearchProduct {
  name:string; brand:string; unit:string; category:string; isFeatured:boolean; keywords?:string; sellerName?:string;
  inventory?:{availableQuantity?:number; quantity?:number};
}


export const normalizeSearch=(value:string)=>value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
export function searchTokens(value:string):string {
  return normalizeSearch(value).replace(/([a-z])([0-9])/g,'$1 $2').replace(/([0-9])([a-z])/g,'$1 $2').replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');
}
const categoryAliases:Record<string,string>={
  drinks:'do uong nuoc giai khat',snacks:'snack bim bim khoai tay an vat',noodles:'mi tom mi goi mi an lien mi ly',
  candy:'banh keo banh quy do ngot',dry:'do kho hat dau phong',combo:'combo goi ket hop'
};
function brandAliases(p:SearchProduct){
  const name=searchTokens(p.name);
  return /\bred bull\b/.test(name)?'bo huc redbull':/\bcoca cola\b/.test(name)?'cocacola coke':/\blay s\b/.test(name)?'lays':/\bhao hao\b/.test(name)?'haohao':'';
}
// A single typo (insert/delete/substitute/adjacent swap) is allowed only for longer words.
// Numbers and short tokens must match literally to avoid returning the wrong pack size.
function oneTypo(a:string,b:string){
  if(a===b)return true;
  if(a.length<4||b.length<4||Math.abs(a.length-b.length)>1||!/^[a-z]+$/.test(a+b))return false;
  if(a.length===b.length){
    const diff:number[]=[];for(let i=0;i<a.length;i++)if(a[i]!==b[i])diff.push(i);
    return diff.length===1||(diff.length===2&&diff[1]===diff[0]+1&&a[diff[0]]===b[diff[1]]&&a[diff[1]]===b[diff[0]]);
  }
  const [short,long]=a.length<b.length?[a,b]:[b,a];
  let i=0,j=0,miss=0;
  while(i<short.length&&j<long.length){if(short[i]===long[j]){i++;j++;}else{miss++;j++;if(miss>1)return false;}}
  return true;
}
export type SearchHit<T extends SearchProduct>={product:T;score:number;approximate:boolean};
export function rankProducts<T extends SearchProduct>(products:readonly T[],query:string,categories:readonly {id:string;name:string}[]=[]):SearchHit<T>[]{
  const q=searchTokens(query).slice(0,120).trim();
  if(!q)return query.trim()?[]:products.map(product=>({product,score:0,approximate:false}));
  const tokens=[...new Set(q.split(' '))];
  const hits:SearchHit<T>[]=[];
  for(const product of products){
    const name=searchTokens(product.name),brand=searchTokens(product.brand),unit=searchTokens(product.unit);
    const category=searchTokens((categories.find(c=>c.id===product.category)?.name??'')+' '+(categoryAliases[product.category]??product.category));
    const alias=brandAliases(product);
    const keywords=new Set(searchTokens(product.keywords??'').split(' ').filter(word=>/^[a-z]+$/.test(word)));
    const core=new Set((name+' '+brand+' '+unit+' '+alias).split(' '));
    const seller=searchTokens(product.sellerName??'').split(' ');
    const terms=new Set((category+' '+name+' '+brand+' '+unit+' '+alias).split(' '));
    let score=0,approximate=false,miss=false;
    for(const token of tokens){
      if(core.has(token))score+=12;
      else if(terms.has(token))score+=7;
      else if(seller.includes(token))score+=6;
      else if(token.length>=2&&/^[a-z]+$/.test(token)&&[...core].some(word=>word.startsWith(token)))score+=5;
      else if(token.length>=3&&/^[a-z]+$/.test(token)&&category.split(' ').some(word=>word.startsWith(token)))score+=3;
      else if(keywords.has(token))score+=3;
      else if([...core].some(word=>oneTypo(token,word))){score+=2;approximate=true;}
      else if(tokens.length===1&&token.length>=4&&/^[a-z]+$/.test(token)&&name.replace(/ /g,'').includes(token)){score+=9;}
      else{miss=true;break;}
    }
    if(miss)continue;
    if(name===q)score+=100;
    else if(name.startsWith(q+' '))score+=60;
    else if(name.includes(q))score+=30;
    if(brand===q)score+=15;
    if(product.category==='combo'&&!tokens.includes('combo'))score-=5;
    hits.push({product,score,approximate});
  }
  return hits.sort((a,b)=>Number(a.approximate)-Number(b.approximate)||b.score-a.score||Number((b.product.inventory?.availableQuantity??b.product.inventory?.quantity??0)>0)-Number((a.product.inventory?.availableQuantity??a.product.inventory?.quantity??0)>0)||Number(b.product.isFeatured)-Number(a.product.isFeatured)||a.product.name.localeCompare(b.product.name,'vi'));
}
