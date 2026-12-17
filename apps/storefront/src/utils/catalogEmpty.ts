// Copy and recovery actions for a catalog page that has no products to show.
// What to say depends on why the list is empty: a keyword, a filter, a category, or nothing in stock at all.

export type CatalogEmptyAction = 'clear-query' | 'clear-filters' | 'show-all-categories';

export interface CatalogEmptyContext {
  /** Trimmed search keyword; empty when the visitor did not search. */
  query: string;
  /** Name of the selected category, or empty for "all products". */
  categoryName: string;
  /** True when a quick filter, brand, price or stock filter is active. A sort order does not count. */
  hasFilters: boolean;
  /** False when the catalog itself has no products, so nothing the visitor changes can help. */
  hasProducts: boolean;
}

export interface CatalogEmptyCopy {
  message: string;
  actions: { id: CatalogEmptyAction; label: string }[];
}

export function describeEmptyCatalog({ query, categoryName, hasFilters, hasProducts }: CatalogEmptyContext): CatalogEmptyCopy {
  if (!hasProducts) {
    return { message: 'Chưa có sản phẩm để hiển thị. Vui lòng quay lại sau.', actions: [] };
  }
  const inCategory = categoryName ? ` trong ${categoryName}` : '';
  const lead = query
    ? `Không có sản phẩm nào khớp “${query}”${inCategory}${hasFilters ? ' với bộ lọc hiện tại' : ''}.`
    : `Không có sản phẩm nào${inCategory}${hasFilters ? ' khớp bộ lọc hiện tại' : ''}.`;
  const hint = hasFilters
    ? 'Bỏ bớt bộ lọc để xem thêm.'
    : query
      ? categoryName ? 'Thử tìm trong tất cả danh mục hoặc dùng từ ngắn hơn.' : 'Kiểm tra chính tả hoặc thử từ ngắn hơn.'
      : 'Hãy xem các danh mục khác.';

  const actions: CatalogEmptyCopy['actions'] = [];
  if (query) actions.push({ id: 'clear-query', label: 'Xóa từ khóa' });
  if (hasFilters) actions.push({ id: 'clear-filters', label: 'Xóa bộ lọc' });
  if (categoryName) actions.push({ id: 'show-all-categories', label: query ? 'Tìm trong tất cả danh mục' : 'Xem tất cả sản phẩm' });
  return { message: `${lead} ${hint}`, actions };
}
