import {describe,it,expect,vi,afterEach} from 'vitest';
import {feedback,notify,dismissFeedback,pauseFeedback,resumeFeedback} from '../src/stores/feedback';
afterEach(()=>{dismissFeedback();vi.useRealTimers();});
describe('commerce feedback',()=>{
  it('replaces timers when a new action occurs',()=>{
    vi.useFakeTimers();
    notify('Đã thêm sản phẩm','success');
    vi.advanceTimersByTime(4000);
    notify('Không thể tải dữ liệu','error');
    vi.advanceTimersByTime(300);
    expect(feedback).toMatchObject({visible:true,message:'Không thể tải dữ liệu',tone:'error'});
    vi.advanceTimersByTime(5700);
    expect(feedback.visible).toBe(false);
  });
  it('keeps a cart action available while paused and removes it on replacement',()=>{
    vi.useFakeTimers();
    notify('Đã thêm sản phẩm','success','cart');
    expect(feedback.action).toBe('cart');
    pauseFeedback();
    vi.advanceTimersByTime(12000);
    expect(feedback.visible).toBe(true);
    resumeFeedback();
    vi.advanceTimersByTime(7999);
    expect(feedback.visible).toBe(true);
    notify('Không thể tải dữ liệu','error');
    expect(feedback.action).toBeNull();
  });
  it('can be dismissed immediately',()=>{
    vi.useFakeTimers();
    notify('Đã lưu','success');
    dismissFeedback();
    expect(feedback.visible).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
