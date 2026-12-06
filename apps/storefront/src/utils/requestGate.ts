/** Coalesce concurrent reads and reuse a recent successful read. Failures are never cached. */
export function createRequestGate<T>(read:()=>Promise<T>, ttlMs:number, now=()=>Date.now()) {
  let pending:Promise<T>|undefined;
  let cached:{value:T;at:number}|undefined;
  return {
    get(force=false):Promise<T>{
      if(pending)return pending;
      if(!force&&cached&&now()-cached.at<ttlMs)return Promise.resolve(cached.value);
      pending=Promise.resolve().then(read).then(value=>{cached={value,at:now()};return value;}).finally(()=>{pending=undefined;});
      return pending;
    },
    fresh(){return !!cached&&now()-cached.at<ttlMs;},
    invalidate(){cached=undefined;}
  };
}
