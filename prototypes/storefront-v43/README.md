# DOP Mart · Prototype Vue 3 + TypeScript

[Xem lịch sử phiên bản và commit tương ứng](VERSION-HISTORY.md).

Storefront đồ ăn vặt và nước uống cho văn phòng. Dự án dùng Vue 3, TypeScript, Vite, Reka UI và GSAP cho chuyển động trang chủ.

## Chạy dự án

Yêu cầu Node.js 22.18 trở lên.

```bash
npm ci --prefix ../..
npm ci
npm run dev
npm test
npm run build
npm run preview
```

Cả Vite dev và preview dùng `http://localhost:5175`. Dừng dev trước khi chạy preview vì hai lệnh dùng chung cổng. Có thể chạy từ thư mục gốc của repo với `npm run dev:v43`, `npm run test:v43` và `npm run build:v43`.

Prototype có điểm vào, CSS và bản build riêng. Khi mở bình thường, trang chủ đọc `GET /api/products?availableOnly=1` và `GET /api/categories` từ API DOP Mart. Hero dùng lại hai ảnh và chuyển động từ bản HTML v24 (DOP Classic và snack). Chạm vào ảnh hero ở chế độ dữ liệu thật để mở danh mục, không mở sản phẩm mẫu. **Mới về** lấy cờ `isNew`, **Khuyến mãi** lấy giá bán thấp hơn giá gốc, **Combo** lấy các gói còn bán được theo API. Sản phẩm lẻ chỉ được liệt kê khi tồn khả dụng (đã trừ giữ chỗ) đủ một đơn vị bán nhỏ nhất. V43 không hiện nhãn Sold out; API mặc định và kho quản trị không đổi. Danh sách “Xem tất cả”, tìm kiếm và chi tiết đi cùng dữ liệu đó. Không dùng món mẫu làm dữ liệu dự phòng nếu API lỗi hoặc một mục trống. Ba SKU TH true MILK dùng [ảnh hộp từ nhà sản xuất](src/assets/catalog/SOURCES.md); giá, quy cách bán và tồn kho vẫn đọc từ API.

Vite chuyển tiếp `/api` và `/uploads/products` đến API cổng `3000`. Khi triển khai tĩnh, giữ hai đường dẫn này cùng origin hoặc đặt `VITE_V43_API_BASE_URL=https://<api-host>/api` trước khi build và cấu hình [CORS](../../SETUP_AND_TEST_GUIDE.md#2-cấu-hình-môi-trường). Không đặt thông tin kết nối database trong frontend.

**Mặc định (`:5175`) là chế độ thật.** Trang chủ, danh mục, tìm kiếm và chi tiết vẫn là V43. Giỏ, tài khoản, voucher, checkout COD, đơn hàng và đặt nhóm dùng giao diện giao dịch dùng chung tại `/live/` trên cùng cổng, không yêu cầu mở `:5173`. Sản phẩm thêm từ V43 giữ đúng SKU/quy cách. Giỏ khách lưu cục bộ rồi đồng bộ sau đăng nhập; giỏ của tài khoản đọc/ghi API. Link mời trong nhóm chứa `/live/group-order/<mã>` và không chứa thông tin nhận hàng.

Mở `http://localhost:5175/?demo=1` để thử luồng mô phỏng khi API tắt. Demo không ghi vào giỏ thật hay tạo đơn thật, kể cả khi trình duyệt đang đăng nhập. Rao vặt và gian hàng liên kết chưa có API; ở chế độ thật có nhãn và lối mở demo riêng. Checkout thật chỉ hỗ trợ COD; giỏ nhóm chưa hỗ trợ chọn lốc/thùng như giỏ cá nhân.

Vite ghi bản build tĩnh vào `dist/`, gồm giao diện giao dịch đã build ở `dist/live/`. Khi host tĩnh, sau phần phục vụ file, rewrite các URL màn hình `/live/*` về `/live/index.html` (không rewrite API, uploads hoặc asset thiếu). Nếu dùng biến `VITE_V43_API_BASE_URL`, build dùng cùng giá trị cho cả hai giao diện. Mở `/DOP-Mart-responsive.html` để thử với hai khung desktop/mobile và dữ liệu mẫu độc lập. Bản tham chiếu HTML ngoại tuyến nằm ở `public/DOP-Mart.html`.

## Trang và luồng mẫu (chỉ khi có `?demo=1`)

| Đường dẫn | Chức năng |
| --- | --- |
| `/#gioi-thieu` | Giới thiệu, 8 câu hỏi nhanh, tìm kiếm không dấu |
| `/#dang-nhap`, `/#dang-ky` | Biểu mẫu tài khoản mô phỏng |
| `/#san-pham`, `/#san-pham?loc=moi` | Danh mục và bộ lọc Mới về. Đường dẫn cũ `/#san-pham-moi` vẫn hoạt động |
| `/#khuyen-mai`, `/#voucher` | Món giảm giá và mã giảm giá trong cùng mục Khuyến mãi |
| `/#combo`, `/#combo-4` | Danh sách combo và ví dụ trang chi tiết Chia cùng team |
| `/#gian-hang`, `/#rao-vat` | Chọn cửa hàng và xem bảng tin nội bộ |
| `/#dat-hang-nhom` | Tạo nhóm, chốt giờ, duyệt phần của thành viên và chia tiền |
| `/#gio-hang`, `/#nhan-hang` | Giỏ và thông tin nhận hàng. Giỏ trống sẽ quay về bước chọn món |
| `/#don-hang`, `/#don-hang/DOP-…` | Lịch sử và chi tiết đơn theo mã đã lưu trên trình duyệt |

Giỏ, lịch sử đơn mẫu và tin tự tạo dùng bộ nhớ trình duyệt. Nháp nhận hàng tách theo giỏ và lưu trong sessionStorage của tab. Chỉ khi người dùng chọn ghi nhớ, tối đa ba điểm nhận được giữ trong localStorage. Có thể xóa từng điểm ngay trong biểu mẫu. Form tài khoản dùng dữ liệu thử. Mật khẩu không được lưu hoặc gửi đi. Đặt hàng, tiến độ, thanh toán và tài khoản DOP Mart đều là mô phỏng.

## Kiểm tra bản bàn giao

1. Tìm “banh”, thêm hai món liên tiếp và hoàn tác món cuối. Thử quay lại từ nhận hàng, chọn Tiếp tục và tải lại trước khi tạo đơn.
2. Tạo nhóm dự án. Dùng trình duyệt khác mở lời mời, gửi lại liên kết lựa chọn và mở trên trình duyệt của người tạo. Thử duyệt, trả lại, mở lại liên kết cũ và chốt phiên. Các liên kết chứa tên và lựa chọn, chỉ chia sẻ với người được phép. Không có đồng bộ thời gian thực.
3. Mở lịch sử, tải lại đường dẫn của một đơn đã lưu và chọn Đặt lại. Kiểm tra giá hiện tại trước khi gộp vào giỏ cá nhân.
4. Trong trang thử giao diện, chọn lần lượt màn Khuyến mãi và Nhóm chờ duyệt. Dữ liệu có tham số `khung` độc lập với giỏ chính. Thư mục public giữ bản tham chiếu cũ của nhóm thiết kế, gồm cả tệp HTML và ZIP. Điểm vào ứng dụng Vue là `index.html` tại thư mục gốc.

## Thành phần và template

| Đường dẫn | Trách nhiệm |
| --- | --- |
| `src/components/common/` | Nút, nút icon, ô nhập và hiện/ẩn mật khẩu, trạng thái, nội dung rỗng, bộ chọn số lượng |
| `src/components/` | Ảnh món, ảnh combo, thẻ sản phẩm, kết quả tìm, dòng giỏ, khung drawer |
| `src/templates/` | Bố cục giới thiệu/tài khoản, template chi tiết món/combo, form dùng chung |
| `src/forms/validation.ts` | Schema TypeScript và validation cho tài khoản, checkout, voucher, nhóm và rao vặt |
| `src/domain/workflows.ts` | Phiên đặt chung, lựa chọn chờ duyệt, phản hồi, đối chiếu đơn cũ với danh mục hiện tại |
| `src/services/drafts.ts` | Đọc và lưu các trường nháp theo giỏ trong phiên trình duyệt |
| `src/storefront/panelHistory.ts` | Lịch sử trình duyệt cho giỏ và màn hình tác vụ |
| `src/domain/` | Danh mục, tìm kiếm, tính tiền, voucher và dữ liệu phiên |
| `src/storefront/routes.ts`, `productEntry.ts` | Bảng route nội dung và hiệu ứng dùng chung cho chi tiết |
| `src/storefront/controller.js` | Điều phối màn hình, drawer và các luồng demo gốc |
| `src/composables/useProductTour.ts` | Chuyển động GSAP, tiêu đề SVG và liên kết của ba bộ sưu tập |
| `src/styles/lettering.css` | Font Dancing Script cục bộ cho tiêu đề động của danh mục và bộ sưu tập |
| `src/storefront/router.ts`, `src/stores/`, `src/services/` | Định tuyến Vue Router, trạng thái Pinia và truy cập dữ liệu mẫu |

Form dùng chung đặt lỗi ngay dưới trường, liên kết lỗi bằng `aria-describedby` và đưa focus về trường sai đầu tiên. Checkout kiểm tra lại dữ liệu ở điểm tạo đơn.

### Reka UI trong storefront

Drawer dùng Dialog chung của Reka UI. Phần thân và footer được dựng bằng Vue và truyền qua slot, bao gồm giỏ, checkout, đơn hàng, tìm kiếm, thông tin sản phẩm, nhóm, rao vặt, chia sẻ và tình huống mẫu. Reka UI cũng được dùng ở ô chọn loại tin, lý do báo cáo, tab rao vặt, nhóm lựa chọn danh mục/dung tích và accordion Hỏi đáp.

DOP Mart định kiểu các primitive bằng CSS của dự án. Trường văn bản vẫn dùng input và textarea HTML trong component chung để giữ hành vi bàn phím gốc. Dải bộ sưu tập ở trang chủ giữ điều phối cuộn GSAP và đưa người dùng đến toàn bộ danh mục qua ba điểm dừng.


### Giữ giao diện Catalog v43

Danh mục và danh sách tiếp tục dùng menu, thanh danh mục, thẻ sản phẩm và chỉ dấu trang gốc của Vue v43. Nguồn dữ liệu vẫn là API, không dùng hàng mẫu nếu API lỗi. Từ **Tìm món → Lọc danh mục** trên trang Sản phẩm, có thể áp dụng bộ lọc trạng thái, thương hiệu, giá và sắp xếp trên cùng danh sách. Tìm kiếm hiểu từ khóa tiếng Việt không dấu và tên thương hiệu. Điều kiện lọc và trang đã chọn có thể chia sẻ qua URL; khi quay lại từ chi tiết, vị trí danh sách được khôi phục. Nút thêm nhanh, ảnh và giá trong danh sách dùng đơn vị bán nhỏ nhất. Trên màn hình nhỏ, tên thẻ ẩn về mặt thị giác nhưng vẫn là nhãn truy cập của nút chi tiết. Mở chi tiết để chọn lốc/thùng và xem giá của từng quy cách; các quy cách cùng trừ một tồn kho gốc.
