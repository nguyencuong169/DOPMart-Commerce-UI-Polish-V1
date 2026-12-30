// Browser-safe metadata shared by V1 and its admin settings. Artwork is bundled,
// never a URL supplied by a customer or arbitrary metadata from the server.
import original from './storefront/src/assets/images/dop-404.webp';
import smart from './storefront/src/assets/images/dop-404-smart.webp';
import snack from './storefront/src/assets/images/dop-404-snack.webp';
import store from './storefront/src/assets/images/dop-404-store.webp';

export const notFoundDesigns = [
  { id: 'ai-snack-finder', label: 'Bản gốc · AI Snack Finder', description: 'Robot trong số 404 xanh', artwork: original, width: 1942, height: 809 },
  { id: 'smart-recovery', label: 'Mẫu 1 · Smart Recovery', description: 'Robot dò tìm trên sân khấu', artwork: smart, width: 1400, height: 1050 },
  { id: 'missing-snack', label: 'Mẫu 2 · Missing Snack', description: 'Bánh donut và snack tạo thành số 404', artwork: snack, width: 1400, height: 609 },
  { id: 'lac-quay', label: 'Mẫu 3 · Lạc quầy', description: 'Cửa hàng DOP 3D và kệ hàng 404', artwork: store, width: 1400, height: 1050 },
] as const;
export type NotFoundDesign = typeof notFoundDesigns[number]['id'];
export const defaultNotFoundDesign: NotFoundDesign = 'lac-quay';
export function isNotFoundDesign(value: unknown): value is NotFoundDesign {
  return notFoundDesigns.some(design => design.id === value);
}
