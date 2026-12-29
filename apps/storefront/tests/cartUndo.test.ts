import {describe,it,expect,vi,afterEach} from 'vitest';
import {feedback,notify,dismissFeedback,undoFeedback} from '../src/stores/feedback';
import {cartErrorMessage} from '../src/utils/cartErrors';
afterEach(()=>{dismissFeedback();vi.useRealTimers();});
describe('cart removal undo',()=>{
  it('offers undo for 8 seconds and runs it once',async()=>{
    vi.useFakeTimers();
    const undo=vi.fn();
    notify('Đã xóa 2 sản phẩm khỏi giỏ','success',null,undo);
    expect(feedback).toMatchObject({visible:true,undo:true,action:null});
    vi.advanceTimersByTime(7999);
    expect(feedback.visible).toBe(true);
    await undoFeedback();
    await undoFeedback();
    expect(undo).toHaveBeenCalledTimes(1);
    expect(feedback.visible).toBe(false);
  });
  it('V1 keeps the exact undo in a single locked waiting state and preserves newer feedback',async()=>{
    let release=()=>{};const gate=new Promise<void>(r=>release=r);
    const undo=vi.fn(async()=>{await gate;notify('Đã hoàn tác','success');});
    notify('Đã xóa','success',null,undo);
    const pending=undoFeedback(true);
    expect(feedback).toMatchObject({visible:true,undo:true,undoBusy:true});
    await undoFeedback(true);
    expect(undo).toHaveBeenCalledTimes(1);
    release();await pending;
    expect(feedback).toMatchObject({visible:true,undo:false,undoBusy:false,message:'Đã hoàn tác'});
  });
  it('drops the undo when another message replaces it',async()=>{
    const undo=vi.fn();
    notify('Đã xóa','success',null,undo);
    notify('Không thể tải dữ liệu','error');
    expect(feedback.undo).toBe(false);
    await undoFeedback();
    expect(undo).not.toHaveBeenCalled();
  });
});
describe('cart error copy',()=>{
  it('never shows the raw API status',()=>{
    expect(cartErrorMessage(Error('API 409'))).toMatch(/không đủ hàng/);
    expect(cartErrorMessage(Error('API 401'))).toMatch(/đăng nhập/);
    expect(cartErrorMessage(Error('API 404'))).toMatch(/không còn bán/);
  expect(cartErrorMessage(Object.assign(Error('API 409'),{customerMessage:'Chỉ còn 2 Chai trong kho.'}))).toBe('Chỉ còn 2 Chai trong kho.');
    expect(cartErrorMessage(new TypeError('Failed to fetch'))).toMatch(/mạng/);
    expect(cartErrorMessage(Error('API 500'))).not.toMatch(/API|500/);
  });
});
