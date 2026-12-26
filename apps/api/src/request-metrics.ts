// Bounded process-local aggregates only. Never record route parameters, IP,
// query strings, tokens, headers or body; those can identify users or Gift links.
const bounds=[10,25,50,100,250,500,1000,2500,5000,10000,Infinity];
type Metric={count:number,blocked:number,errors:number,aborted:number,latency:number[]};
const labels=new Set(['read','expensiveRead','login','register','refresh','guestCheckout','guestStatus','checkout','upload','sse','write','other']);
export class ApiRequestMetrics {
 private readonly values=new Map<string,Metric>();
 record(label:string,status:number,elapsedMs:number){
  if(!labels.has(label))return;
  const row=this.values.get(label)??{count:0,blocked:0,errors:0,aborted:0,latency:bounds.map(()=>0)};
  row.count++;if(status===429)row.blocked++;if(status>=500)row.errors++;if(status===499)row.aborted++;
  // Long-lived realtime durations are connection lengths, not response latency.
  if(label!=='sse')row.latency[bounds.findIndex(v=>Math.max(0,elapsedMs)<=v)]++;
  this.values.set(label,row);
 }
 drain(){
  const result=Object.fromEntries([...this.values].map(([label,row])=>{
   let running=0;const total=row.latency.reduce((a,b)=>a+b,0);
   const p95Index=total?row.latency.findIndex(n=>(running+=n)>=Math.ceil(total*.95)):-1;
   const p95=p95Index<0?null:Number.isFinite(bounds[p95Index])?bounds[p95Index]:'>10000';
   return [label,{requests:row.count,blocked429:row.blocked,errors5xx:row.errors,aborted:row.aborted,latencyP95UpperMs:p95}];
  }));
  this.values.clear();return result;
 }
}
