export type PeriodKey='today'|'week'|'month';
const day=(d:Date)=>new Date(d.getTime()+7*3600000).toISOString().slice(0,10);
export function inPeriod(value:string|undefined,period:PeriodKey,now=new Date()){const date=new Date(value??'');if(!Number.isFinite(date.getTime())||date>now)return false;const end=day(now);const start=period==='today'?end:period==='month'?end.slice(0,7)+'-01':day(new Date(now.getTime()-6*86400000));return day(date)>=start&&day(date)<=end;}
