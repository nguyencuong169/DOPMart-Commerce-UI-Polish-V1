import { describe, expect, it } from 'vitest';
import { normalizeVoucher, readSavedVouchers, writeSavedVouchers } from '../src/utils/savedVouchers';
describe('saved voucher codes',()=>{
  it('normalizes and deduplicates saved codes across reloads',()=>{
    let value='';
    const storage={getItem:()=>value,setItem:(_key:string,raw:string)=>{value=raw;}};
    writeSavedVouchers(storage,[' dop10k ','DOP10K','freeship']);
    expect(readSavedVouchers(storage)).toEqual(['DOP10K','FREESHIP']);
    expect(normalizeVoucher(' freeship ')).toBe('FREESHIP');
  });
  it('ignores invalid and corrupted storage',()=>{
    expect(readSavedVouchers({getItem:()=>'{broken'})).toEqual([]);
    expect(readSavedVouchers({getItem:()=>JSON.stringify([null,2,'','X'.repeat(51),'FREE'])})).toEqual(['FREE']);
  });
});
