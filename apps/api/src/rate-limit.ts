export class RateLimiter {
 private buckets=new Map<string,{count:number;until:number}>();
 private limit:number; private windowMs:number; private capacity:number;
 constructor(limit=10,windowMs=60000,capacity=10000){this.limit=limit;this.windowMs=windowMs;this.capacity=capacity;}
 take(key:string,now=Date.now()) {
  let b=this.buckets.get(key);
  if(!b||b.until<=now){
   if(this.buckets.size>=this.capacity){for(const [k,v] of this.buckets)if(v.until<=now)this.buckets.delete(k);}
   if(!this.buckets.has(key)&&this.buckets.size>=this.capacity)return false;
   b={count:0,until:now+this.windowMs};this.buckets.set(key,b);
  }
  if(b.count>=this.limit)return false;b.count++;return true;
 }
}
