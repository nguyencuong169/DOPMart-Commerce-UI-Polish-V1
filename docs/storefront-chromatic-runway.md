# DOP Mart — Chromatic Runway: design system xuyên trang

**Phạm vi:** `apps/storefront`, nhánh master. Không đổi prototype v43, Admin, API, DB, giá, tồn kho hoặc luồng nghiệp vụ.

## 1. DNA và hợp đồng hệ thiết kế

DOP Mart là showroom ăn vặt văn phòng, không phải một chuỗi landing page có màu độc lập. Giữ logo, masthead, Hero (3 slide brand/value/break), ảnh sản phẩm, ngôn ngữ Be Vietnam Pro + Inter, thanh điều hướng và các hành vi đã có. “Chromatic atmosphere, minimal interface” là quy tắc chung.

- **Primitive:** dùng chính `design-tokens.css` + commerce-v27/v228/v235; canvas #F7F5F1, paper #FFFFFF, action #B82D35, hover #98232B, chữ theo commerce-ink/muted. Không thêm raw color, không biến màu campaign thành màu trạng thái.
- **Semantic:** action, focus, success, error, warning, disabled giữ nguyên theo hợp đồng .ui-craft. Một CTA chính trên mỗi vùng quyết định. Màu nền chỉ biểu cảm, không truyền tải trạng thái duy nhất.
- **Atmosphere:** các tint chỉ tạo từ `color-mix` của token hiện tại; brand dùng action, value phối action + gold, break dùng gold. Ribbon là canvas fullbleed dùng chung (không card chứa card); spotlight sản phẩm là accent theo danh mục, không thay đổi pixel ảnh. Giảm độ bão hòa dần khi rời hành trình khám phá.
- **Material:** mặt canvas nhẹ, ProductCard có ambient media và viền nhẹ; combo phải giữ frame. Mặt paper cho form, dialog, thông tin giá quan trọng, bảng đơn hàng. Không blur toàn màn hình, không đổi độ tương phản của chữ và CTA.
- **Typography & density:** giữ font và type scale hiện hữu, chữ giá tabular-nums. Cỡ caption/body/title/section sử dụng token commerce tương ứng. Gutter dùng --commerce-page-gutter; panel 16px, control 10px, touch tối thiểu 44px. Lưới và kích thước card không nhảy khi cập nhật quantity.
- **Motion:** giữ hero artwork, các scroll reveal, catalog navigation, product-detail transitions hiện có. Không dùng màu chuyển động khi Hero ra khỏi viewport. Tôn trọng reduced motion; dữ liệu, scroll restoration và focus không phụ thuộc vào animation.

## 2. Một câu chuyện xuyên page

Hành trình **Khám phá → Chọn → Quyết định → Xác nhận → Sau mua**. Màu được giảm theo nhu cầu tập trung, không phải thay theme đột ngột. Dùng ba mức scene từ cùng bộ semantic token:

| Scene | Màn hình | Canvas/Material | Nhịp độ |
|---|---|---|---|
| Capture | Home | Ribbon có sắc đỏ/cam/vàng, ambient card, footer burgundy | Biểu cảm cao |
| Browse | Catalog, deals | Canvas kem nhạt, chỉ chiếu sáng cục bộ tại nhóm/category và media | Nhanh, có thể quét |
| Decide | Product detail, combo | Spotlight tĩnh sau media; panel thông tin paper | Tập trung vào 1 sản phẩm |
| Complete | Cart, checkout, group | Canvas trung tính, panel paper; một vệt nhận diện rất nhẹ ở tiêu đề | Rõ ràng, ổn định |
| Return | Orders, account, login | Canvas chung, panel thống nhất với checkout; accent action tại liên kết | Công cụ ứng dụng |

Không truyền màu campaign qua global root khi chuyển route: scene Browse/Decide/Complete nhận một bảng semantic ổn định; nếu cần liên hệ ảnh hero chỉ truyền accent trang trí hữu hạn. Không phụ thuộc session, refresh hoặc back/forward vào màu đang chạy. Đưa footer cùng ngôn ngữ ấm ở mọi trang nhưng giữ normal flow và khoảng trống sticky rail.

## 3. Kế hoạch từng route (chưa triển khai ở phase homepage)

| Route hiện có | Desktop | Mobile | Vật liệu nối với home / hành vi phải giữ |
|---|---|---|---|
| `/` Home | Fullbleed ribbon chung, nhịp shelf và rail hiện hữu | Narrow ribbon, category swipe, grid/combo như master | **Phase 1:** background chung, tonal media, hero/masthead, footer; không đổi bộ sưu tập, CTA, artwork |
| `/products` Catalog | Rail lọc và kết quả giữ đúng vị trí; header gọn; count/sort rõ ràng | Pill danh mục, filter sheet, basket rail có sẵn; không chồng bottom nav | Cùng ProductCard, category pigment; canvas kem; Không phủ Ribbon nhiều màu lên toàn catalog. Giữ search/filter URL, quantity, restore khi quay lại |
| `/product?id=...` PDP | Media stage spotlight và khối thông tin hai vùng; chú ý thứ tự tên/đơn vị/giá/tồn/CTA | Ảnh trước, select quy cách, giá + CTA sticky, related shelf sau | Lấy tint từ category từng sản phẩm, cùng artwork; không đổi giá/đơn vị/sale badges, variant, lightbox |
| Combo PDP/catalog | Cùng nguyên lý PDP, frame combo phân biệt với SKU | Combo card landscape hiện có, thành phần combo đọc được | Combo là một offer với nhiều SKU; không đổi inventory, quote hoặc component quantity |
| `/deals` | Hero nhỏ có thể dùng gold; voucher và deal hai nhóm cấp độ rõ | Voucher dọc, dễ copy/lưu; trạng thái chữ rõ | ProductCard giữ chung; voucher không đổi success/error thành màu trang trí, hạn dùng/điều kiện luôn thấy |
| `/cart` | Danh sách và summary rõ; hàng đều, action chính tiếp tục thanh toán | Line item gọn, quantity touch 44px, summary/rail nhìn được | Nền app tĩnh, paper cho giỏ; hiển thị stock changed, giá, discount, xóa và undo đúng luồng |
| `/checkout` | Nhận hàng/thanh toán -> order summary; mỗi bước chỉ một CTA | Các mục theo thứ tự, bàn phím không che field, rail đúng safe area | Giảm màu xuống tối thiểu. Field/error/focus/disabled semantic; không thay đổi quote review, voucher, COD và điều khoản |
| `/group-start` | Tạo/tham gia phòng, cùng action system | Form 1 cột, mã mời và thời hạn dễ thao tác | Accent pantry-green dùng hạn chế như nhận diện group; CTA giữ màu action, trạng thái riêng |
| `/group-order/:code` | Room header + members, menu/sản phẩm, tổng nhóm | Hàng thành viên, status, menu dễ cuộn, checkout rail không đè | Cùng card + summary checkout; luồng owner/member, deadline, realtime, khóa và xác nhận không đổi |
| `/group-orders` | History có filters/card trạng thái và các action đúng quyền | Danh sách compact dễ quét | Đồng nhất với account/orders; không thêm theme riêng |
| `/orders` | Timeline và summary tách rõ; trạng thái và chi tiết panel | Order rows + action theo trạng thái, phục hồi scroll | Màu trạng thái semantic, không trộn campaign. Giữ refund/cancel/rebuy behavior hiện tại |
| `/account` | Điều hướng hồ sơ, wishlist, voucher, địa chỉ; panel system | Điều hướng tab/sheet và form có sẵn, không tạo header phụ | Wishlist tái sử dụng card, voucher tái sử dụng component Deals |
| `/login` | Form đơn giản, surface paper, thương hiệu nhận diện nhẹ | Form có label, bàn phím/CTA rõ | Giữ ngôn ngữ màu của checkout; auth/redirect/error bảo toàn |

## 4. Component contract: dùng chung trước khi làm từng trang

- **AppShell:** masthead, mobile bottom nav, footer, gutter, active/current và trạng thái sticky giống nhau. Các route group giữ shell exception đang có.
- **SectionHeader:** title, action link, focus, khoảng cách thống nhất. Không thêm kicker/trang trí lặp lại.
- **ProductCard, ComboCard, ProductMedia:** 1 implementation; category chỉ ảnh hưởng lớp ánh sáng media, không ảnh hưởng trạng thái mua, giá hoặc layout. Không đổi ratio/geometry ở một route mà không xem các nơi khác.
- **Action & Quantity:** sử dụng token action/hover/focus, disabled; một primary CTA vùng quyết định, icon-only có aria-label, mobile hitbox 44px.
- **PurchasePanel, Summary, Form, Voucher, EmptyState:** cùng paper/card radius, line, typography, currency, status, loading/skeleton, focus và error message.
- **Overlay/Sheet/Toast:** giữ hành vi đóng, focus trap/restoration và bottom inset. Không thêm hệ màu riêng.
- **Footer:** cùng nội dung, logo, grid/accordion và safe area; màu ấm kết thúc câu chuyện, không bám fixed.

## 5. Thứ tự triển khai

1. **Homepage (commit này):** theme-scoped Chromatic Runway, field kéo dài từ mép Hero đến Footer, bỏ các background riêng theo shelf, thêm media tint theo category, giữ core hero/DB/nav.
2. **Browse:** trích scene/material tokens chung sang lớp semantic; Catalog + Deals dùng chung ProductCard/CategoryTile. QA desktop/mobile trước khi lan rộng.
3. **Decide:** PDP + Combo đồng bộ media/spotlight & related card; polish transition list ↔ detail và scroll restore (không đổi routing).
4. **Complete:** Cart + Checkout; tiến hành Group Start/Room/Group history sau khi summary/form chung ổn định.
5. **Return:** Order/Account/Login và polish AppShell/footer trên tất cả route; test lại toàn hành trình.
6. **Acceptance:** screenshot cùng dataset ở 1440, 768, 390 và 320; kiểm tra 3 hero theme, route-to-route, optional shelf/empty/loading/error, keyboard touch, reduced motion, focus, 44px touch, text contrast ≥4.5:1, native scroll/no overflow, không thay đổi pricing/stock/coupon/group realtime, không thêm API request/dependency.

Không cần redesign toàn bộ thông tin. Chỉ tiến hành phase tiếp theo sau khi xác nhận chất liệu Phase 1 trên desktop và mobile.
