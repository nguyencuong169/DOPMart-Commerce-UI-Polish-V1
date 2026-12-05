import {describe,it,expect,vi,afterEach} from 'vitest';
import {feedback,notify,dismissFeedback} from '../src/stores/feedback';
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
  it('can be dismissed immediately',()=>{
    vi.useFakeTimers();
    notify('Đã lưu','success');
    dismissFeedback();
    expect(feedback.visible).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
