const KEY='dop_saved_vouchers_v1';
export function normalizeVoucher(code:string){return code.trim().toUpperCase();}
export function readSavedVouchers(storage:Pick<Storage,'getItem'>):string[]{
  try{
    const values:unknown=JSON.parse(storage.getItem(KEY)??'[]');
    if(!Array.isArray(values))return [];
    return [...new Set(values.filter((value):value is string=>typeof value==='string').map(normalizeVoucher).filter(code=>code.length>0&&code.length<=50))].slice(0,30);
  }catch{return [];}
}
export function writeSavedVouchers(storage:Pick<Storage,'setItem'>,codes:string[]){
  try{storage.setItem(KEY,JSON.stringify(codes.slice(0,30)));}catch{}
}

export type VoucherStatus = "available" | "expired" | "exhausted" | "scheduled" | "paused" | "archived" | "daily-limit" | "used";
export const voucherStatus: Record<Exclude<VoucherStatus, "available">, string> = {
  used: "Đã dùng hết lượt của bạn",
  expired: "Đã hết hạn",
  exhausted: "Đã hết lượt",
  scheduled: "Chưa mở",
  paused: "Đã tạm dừng",
  archived: "Đã lưu trữ",
  "daily-limit": "Đã dùng mã khai trương hôm nay",
};
