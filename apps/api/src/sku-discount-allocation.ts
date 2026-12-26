/** Largest remainder allocation of the saved merchandise discount, in whole VND.
 * The saved line prices already include the allocated combo offer price. */
export function allocateSkuDiscount(gross: bigint[], discount: bigint, keys: string[]): bigint[] {
  const total = gross.reduce((n,v)=>n+v,0n);
  if (discount<0n || discount>total || gross.some(v=>v<0n)) throw new Error('Invalid discount allocation');
  if (total===0n) return gross.map(()=>0n);
  const shares = gross.map(v=>v*discount/total);
  const remainders = gross.map((v,i)=>({ i, remainder:v*discount%total, key:keys[i] })).sort((a,b)=>a.remainder===b.remainder?(a.key<b.key?-1:a.key>b.key?1:0):a.remainder>b.remainder?-1:1);
  const missing=Number(discount-shares.reduce((n,v)=>n+v,0n));
  for(let i=0;i<missing;i++) shares[remainders[i].i]++;
  return shares;
}
