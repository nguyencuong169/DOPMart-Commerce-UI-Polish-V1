import type { Product } from '../types';

export const normalizeSearch=(value:string|null|undefined)=>(typeof value==='string'?value:'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
export function searchTokens(value:string|null|undefined):string {
  return normalizeSearch(value).replace(/([a-z])([0-9])/g,'$1 $2').replace(/([0-9])([a-z])/g,'$1 $2').replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');
}
const categoryAliases:Record<string,string>={
  drinks:'do uong nuoc giai khat',snacks:'snack bim bim khoai tay an vat',noodles:'mi tom mi goi mi an lien mi ly',
  candy:'banh keo banh quy do ngot',dry:'do kho hat dau phong',combo:'combo goi ket hop'
};
// Words shoppers type that never appear in a product name. Each row is matched against the
// normalized product name; add a row when a new brand or product line arrives.
const nameSynonyms:readonly (readonly [RegExp,string])[]=[
  [/\bred bull\b/,'bo huc redbull nuoc tang luc nang luong energy drink'],
  [/\bcoca cola\b/,'cocacola coke'],
  [/\blay s\b/,'lays'],
  [/\bhao hao\b/,'haohao'],
  [/\bmilk\b/,'sua'],
  [/\b(xylitol|cool air)\b/,'keo cao su gum']
];
// A product on sale is found by the words that describe a sale, matching the "Dang giam gia" filter.
const SALE_WORDS='giam gia khuyen mai uu dai sale';
function productAliases(p:Product,offer:Pick<Product,'price'|'oldPrice'>=p){
  const name=searchTokens(p.name);
  const words=nameSynonyms.filter(([pattern])=>pattern.test(name)).map(([,alias])=>alias);
  if(offer.oldPrice!=null&&offer.oldPrice>offer.price)words.push(SALE_WORDS);
  return words.join(' ');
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
// Two letters are too short to be a word prefix: "mi" (noodles) would otherwise match every "milk".
const MIN_PREFIX=3;
export type SearchHit={product:Product;score:number;approximate:boolean};
export function rankProducts(products:readonly Product[],query:string,categories:readonly {id:string;name:string}[]=[],
  extraTerms?: (product: Product) => string,
  readOffer?: (product: Product) => Pick<Product,'price'|'oldPrice'|'unit'>,
):SearchHit[]{
  const q=searchTokens(query).slice(0,120).trim();
  if(!q)return query.trim()?[]:products.map(product=>({product,score:0,approximate:false}));
  const tokens=[...new Set(q.split(' '))];
  const hits:SearchHit[]=[];
  for(const product of products){
    const offer=readOffer?.(product)??product;
    const name=searchTokens(product.name),brand=searchTokens(product.brand),unit=searchTokens(offer.unit);
    const category=searchTokens((categories.find(c=>c.id===product.category)?.name??'')+' '+(categoryAliases[product.category]??product.category));
    const alias=productAliases(product,offer);
    const additional = extraTerms ? searchTokens(extraTerms(product)) : '';
    const core=new Set((name+' '+brand+' '+unit+' '+alias).split(' '));
    const terms=new Set((category+' '+name+' '+brand+' '+unit+' '+alias+' '+additional).split(' '));
    let score=0,approximate=false,miss=false;
    for(const token of tokens){
      if(core.has(token))score+=12;
      else if(terms.has(token))score+=7;
      else if(token.length>=MIN_PREFIX&&/^[a-z]+$/.test(token)&&[...core].some(word=>word.startsWith(token)))score+=5;
      else if(token.length>=3&&/^[a-z]+$/.test(token)&&(category+' '+additional).split(' ').some(word=>word.startsWith(token)))score+=3;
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
