/** A readiness probe must not amplify load when several monitoring clients poll
 * simultaneously. Never expose database/connection metadata to HTTP callers. */
export class DatabaseReadiness {
 private pending?: Promise<boolean>;
 private latest?: { value:boolean; until:number };
 private readonly check:()=>Promise<void>;
 private readonly now:()=>number;
 private readonly ttl:number;
 private readonly timeoutMs:number;
 constructor(check:()=>Promise<void>, now=Date.now, ttl=2_000, timeoutMs=2_000) {this.check=check;this.now=now;this.ttl=ttl;this.timeoutMs=timeoutMs;}
 get():Promise<boolean> {
  if(this.latest && this.latest.until>this.now())return Promise.resolve(this.latest.value);
  if(this.pending)return this.withTimeout(this.pending);
  this.pending=Promise.resolve().then(this.check).then(()=>true,()=>false).then(value=>{
   this.latest={value,until:this.now()+this.ttl};return value;
  }).finally(()=>{this.pending=undefined});
  return this.withTimeout(this.pending);
 }
 private withTimeout(promise:Promise<boolean>):Promise<boolean> {
  return new Promise(resolve=>{
   const timer=setTimeout(()=>resolve(false),this.timeoutMs);
   void promise.then(value=>{clearTimeout(timer);resolve(value)});
  });
 }
}
export function missingSchemaColumns(
 expected:readonly {table:string;columns:readonly string[]}[],
 rows:readonly {table_name:string;column_name:string}[],
):string[]{
 const actual = new Set(rows.map(row=>JSON.stringify([row.table_name,row.column_name])));
 return expected.flatMap(({table,columns})=>columns.filter(column=>!actual.has(JSON.stringify([table,column]))).map(column=>table+'.'+column));
}
