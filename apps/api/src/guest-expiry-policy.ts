export function guestExpiryMinutes(raw=process.env.GUEST_PENDING_EXPIRY_MINUTES):number {
  if(raw===undefined||!/^\d+$/.test(raw))return 60;
  const n=Number(raw);
  return Number.isSafeInteger(n)&&n>=0&&n<=10080?n:60;
}
export function guestExpiryCutoff(now:Date,minutes:number):Date|null {
  return minutes===0?null:new Date(now.getTime()-minutes*60_000);
}
