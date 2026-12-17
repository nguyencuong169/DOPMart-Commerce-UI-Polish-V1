import { describe, expect, it } from 'vitest';
import { describeEmptyCatalog } from '../src/utils/catalogEmpty';

const base = { query: '', categoryName: '', hasFilters: false, hasProducts: true };
const labels = (context: Partial<typeof base>) => describeEmptyCatalog({ ...base, ...context }).actions.map(action => action.id);

describe('describeEmptyCatalog', () => {
  it('blames the keyword, not the filters, when only a keyword was typed', () => {
    const copy = describeEmptyCatalog({ ...base, query: 'zzzz' });
    expect(copy.message).toBe('Không có sản phẩm nào khớp “zzzz”. Kiểm tra chính tả hoặc thử từ ngắn hơn.');
    expect(copy.message).not.toContain('bộ lọc');
    expect(copy.actions).toEqual([{ id: 'clear-query', label: 'Xóa từ khóa' }]);
  });

  it('offers to widen a keyword search that is limited to one category', () => {
    const copy = describeEmptyCatalog({ ...base, query: 'kẹo', categoryName: 'Snack' });
    expect(copy.message).toBe('Không có sản phẩm nào khớp “kẹo” trong Snack. Thử tìm trong tất cả danh mục hoặc dùng từ ngắn hơn.');
    expect(copy.actions.map(action => action.label)).toEqual(['Xóa từ khóa', 'Tìm trong tất cả danh mục']);
  });

  it('points at the filters when only filters narrowed the list', () => {
    const copy = describeEmptyCatalog({ ...base, hasFilters: true });
    expect(copy.message).toBe('Không có sản phẩm nào khớp bộ lọc hiện tại. Bỏ bớt bộ lọc để xem thêm.');
    expect(copy.actions).toEqual([{ id: 'clear-filters', label: 'Xóa bộ lọc' }]);
  });

  it('names the category when a category alone is empty', () => {
    const copy = describeEmptyCatalog({ ...base, categoryName: 'Combo' });
    expect(copy.message).toBe('Không có sản phẩm nào trong Combo. Hãy xem các danh mục khác.');
    expect(copy.actions).toEqual([{ id: 'show-all-categories', label: 'Xem tất cả sản phẩm' }]);
  });

  it('lists every way out when keyword, category and filters all apply', () => {
    const copy = describeEmptyCatalog({ query: 'sữa', categoryName: 'Đồ uống', hasFilters: true, hasProducts: true });
    expect(copy.message).toBe('Không có sản phẩm nào khớp “sữa” trong Đồ uống với bộ lọc hiện tại. Bỏ bớt bộ lọc để xem thêm.');
    expect(labels({ query: 'sữa', categoryName: 'Đồ uống', hasFilters: true })).toEqual(['clear-query', 'clear-filters', 'show-all-categories']);
  });

  it('offers no action when the catalog itself is empty', () => {
    const copy = describeEmptyCatalog({ ...base, query: 'a', hasProducts: false });
    expect(copy.message).toBe('Chưa có sản phẩm để hiển thị. Vui lòng quay lại sau.');
    expect(copy.actions).toEqual([]);
  });
});
