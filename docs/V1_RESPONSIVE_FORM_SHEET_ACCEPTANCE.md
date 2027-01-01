# Nghiệm thu DopResponsiveFormSheet — Storefront V1

Baseline: master `a4b01f44`. Phạm vi: 17 page Vue, kể cả route đăng ký/đăng nhập dùng chung; kiểm tra 97 component liên quan. Không đổi V2/V3/V43 hoặc API/DB. Master là căn cứ về visual: không áp đè thiết kế checkout/card/header riêng của candidate cũ.

## Tiêu chí áp dụng trước khi sửa

- [x] A1 Kiểm kê route, `dialog`, Teleport, `showModal`, focus trap, editor/filter/selection, form trong panel và component legacy.
- [x] A2 Phân loại theo chức năng: modal chỉnh sửa/chọn/lọc dùng DopResponsiveFormSheet; form inline không đổi thành popup; confirmation, navigation, lightbox, anchored select và hologram có hợp đồng riêng.
- [x] A3 DOP Gift desktop chọn trực tiếp trên showcase rail/mũi tên; chỉ mobile có sheet chọn thêm.
- [x] A4 Không sao chép cơ chế modal người dùng, không giữ transition CSS song song trên host GSAP; dùng token hiện có.
- [x] A5 Gate runtime: native top layer, dialog accessible name, Tab/Shift+Tab, Escape/backdrop đúng hành vi, focus trở về trigger và không kẹt khóa cuộn.
- [x] A6 Gate responsive: mobile 320/390, tablet 768, desktop 1024/1280/1440/1920; giữ bố cục master, không overflow, không che CTA, đổi breakpoint giữ draft.
- [x] A7 Gate data: validation/focus lỗi, đang lưu khóa thao tác, không gửi trùng, mất mạng/pending không mất draft, retry không replay ngoài ý muốn.
- [x] A8 Gate motion: mở/đóng, mở lại, resize, unmount; reduced motion, dọn context/listener/timeline, không DOM bị giật.
- [x] A9 Gate release: typecheck, unit, Playwright, color guard, Graphify, diff against master.

## Kiểm kê theo page

| Page | Khu vực đã rà | Quyết định |
|---|---|---|
| HomePage | Home group form inline, hologram chi tiết post có comment, menu và quick action | Giữ inline + tương tác hologram riêng |
| CatalogPage | Bộ lọc bổ sung, mobile bottom/desktop center | Đã gọi common; V2/V3 giữ host cũ |
| ProductDetailPage | Ảnh zoom, unit picker | Lightbox / anchored select, không phải form sheet |
| CartPage | Group invite, voucher entry | Inline/đi tới tài khoản voucher; không có modal form |
| CheckoutEntryPage | Điểm vào checkout | Điều hướng/form checkout; không có editor sheet |
| CheckoutPage | Delivery/tender/voucher/product disclosures, guest checkout | Giữ DopCheckoutCard/inline master; Teleport V2 không đổi |
| OrdersPage | Mua lại, chọn món, chỉnh đích giỏ | Đã gọi common, giữ desktop inline/mobile bottom |
| LoginPage | Login/register, passkey | Form page; native WebAuthn, không chuyển popup |
| DealsPage | Voucher selection/save/apply | Form/page CTA inline, không modal sửa thông tin |
| PrepaidCardsPage | Mua, nhận, ví; picker bổ sung | Common mobile; desktop rail inline, không popup; giữ ví master |
| GroupOrdersPage | Tạo nhóm, nhập mã mời | Inline |
| GroupOrderPage | Member cart, checkout, ready confirmation | Inline master; GroupReadyDialog là xác nhận riêng |
| PartnerMarketPage | List quầy, tìm kiếm/filter | Inline / catalog route |
| SellerConsolePage | Sửa sản phẩm, nhập tồn, voucher, profile, import | Common desktop side editor + mobile stock; sản phẩm mobile/profile/voucher/import inline; discard/rules riêng |
| ClassifiedsPage | Feed/composer/comment và preview ảnh, xác nhận rời | Inline, lightbox, confirmation riêng |
| AccountPage | Hồ sơ, địa chỉ, xác minh bảo mật, payment/preferences | Common profile và address inline; form bảo mật inline, menu riêng |
| NotFoundPage | Tìm món, recovery CTA | Form inline |

## Biên giới của component

Modal hiện còn trực tiếp trong `MobileBnav`, `CustomerNav`, `MobileDrawer`, `NotificationInbox`: menu/read-only inbox; `V1ConfirmationDialog`, `GroupReadyDialog`, `SellerDiscardDialog`, `SellerRulesDialog`: xác nhận/hướng dẫn; `HomeConnectPostDialog`: hologram có hover mode; `ClassifiedFeed`, `ProductDetailPage`: lightbox; route-leave V1 uses V1ConfirmationDialog and legacy V3 stays separate; `ProductCard`: anchored unit picker. SellerConsolePage còn nhánh legacy native riêng V2/V3, không dùng V1. Các component AccountModal/CartModal legacy không được import trong route/app hiện hành; runtime openCouponModal chuyển đến account vouchers. Không ép dùng form sheet để thay đổi UX đã duyệt.

Tổng nhóm đủ điều kiện: **5 page** (Catalog, Orders, Gift, Seller, Account); **7 host dùng component chung**; **12 page** còn lại không có form-sheet tương đương. Runtime status phải dựa vào log thực tế, không coi kiểm kê mã nguồn là kiểm thử.

## Kết quả thực thi trên bản chọn lọc từ master

- Chromium + fixture API local (không phải production): 17/17 page được kiểm kê; 5/5 page có sheet đã kiểm thử host chung. Các page không có sheet được kiểm tra layout/interaction liên quan; không tuyên bố kiểm thử toàn bộ nghiệp vụ hệ thống.
- Typecheck (Vue + TypeScript), build V1/V2/V3, 760/760 unit (97 file, gồm 3 regression về inventory) đạt.
- Playwright: Catalog/Account/Orders/Seller/layout 150 PASS, 6 skip theo viewport/version, 1 timeout 40s ở ca đo 4 rail catalog; chạy riêng cùng assertion PASS 27.1s. Gift 32 PASS, 2 skip dành riêng V1; visual/checkout/master 25 PASS; cart/home/group/rao vặt/404 17 PASS; resize Catalog/Seller 2 PASS, 1 skip V3; seller inline mobile V1/V3 2 PASS. Tổng 229 lượt PASS, 9 skip, 1 timeout đã chạy lại thành công.
- Motion: kiểm tra frame trên native/inline và reduced motion; cold GSAP fallback; ngắt trong enter, resize, native lock, focus. Seller resize giữ đúng draft và ghi API đúng 1 lần. Catalog resize giữ 1 top-layer dialog; Gift desktop không popup, mobile đóng khi resize, chọn đúng mệnh giá không mua tự động.
- Không chạy DB production, không thực hiện deployment. API trong các ca trên là fixture; chưa kiểm thử thiết bị thật.
- Xung đột khi merge toàn bộ candidate cũ (13 file) => đã hủy merge. Bản này chỉ giữ phần FormSheet/GSAP, editor address inline đã chốt và kiểm thử tương ứng; bảo toàn stylesheet, cấu trúc checkout, header, palette, wallet UI của master. Các polish card/checkout/dock cũ không nằm trong bản phát hành chọn lọc; không ghi đè master. Bản kết hợp cũ vẫn giữ nguyên trong commit riêng.
- CI GitHub và phát hành: chưa chạy cho bản tích hợp này trước khi push. Release cần xác nhận phạm vi bản chọn lọc.

### Native confirmation exception (2027-01-02)
- [x] `V1ConfirmationDialog` / `GroupReadyDialog` remain purpose-specific native dialogs, not form editors. Shared `nativeDialogMotion.ts` owns optional V1 entrance/leave; `open` only controls lifecycle, not business eligibility.
- [x] Acceptance: cancel/Escape/backdrop, busy and offline guards, authoritative success/error, rapid reopen, release of native top layer, focus restoration, reduced motion, mobile/desktop, no stale GSAP inline styles or extra API writes; verify group V3 is unchanged.

- Verification: Chromium 390/1440 and responsive cases; 181 initial regression passes, 7 version-specific skips, 2 failed cases resolved by final retest (13/13); 760 storefront unit tests. Frame sample observed 46 frames in 750 ms, max gap 17 ms in one run; concurrent-load samples varied. No real-device or production DB test.


### Kiểm kê dùng chung popup xác nhận Storefront V1 (2027-01-02)

| Bề mặt | Popup xác nhận | Common |
| --- | --- | --- |
| Account | Xóa địa chỉ | V1ConfirmationDialog |
| GroupOrder | Hủy/rời nhóm, xác nhận đã hủy, xóa thành viên | V1ConfirmationDialog (3) |
| GroupOrder | Chốt món | GroupReadyDialog (1) |
| Gift | Hủy yêu cầu / đổi liên kết nhận quà | V1ConfirmationDialog (1 host) |
| Seller | Bỏ nháp; cập nhật trạng thái phần đơn | V1ConfirmationDialog (2) |
| Rao vặt | Bỏ sửa bài; xóa bài; xóa bình luận; rời trang có nháp/ảnh chưa lưu | V1ConfirmationDialog (4) |

12/12 vị trí popup xác nhận trên 17 page và 97 component dùng hai common native dialogs. Bảo toàn hệ điều hành browser beforeunload cho reload/đóng tab; không thay modal form, menu, chọn quy cách, lightbox, hologram, inbox và quy định gian hàng. V2/V3 dùng pattern hiện hành. Route leave giải quyết đúng một Promise, yêu cầu điều hướng mới hủy yêu cầu cũ, giữ nguyên nháp khi cancel/Escape/backdrop và không ghi API. Confirm rời trang có thể tháo modal ngay khi route unmount; không giữ top layer trên trang đích chỉ để hoàn tất hiệu ứng.

Đối chiếu V3 baseline: popup cũ không dismiss khi click backdrop ở desktop; hành vi này có sẵn trước bản V1 và không được thay đổi trong phạm vi này. V3 được kiểm chứng riêng bằng Hủy/Escape/Xác nhận. V1 phải dismiss backdrop, kể cả khi mất mạng, và không còn popup route-leave legacy.

Kết quả đợt đồng bộ cuối: 3/3 ca route-leave (V1 390/1280, V3 1280), 77/77 regression Rao vặt + nhóm V1/V3, 761 unit. Route-leave test nằm trong project Visual QA v1-confirmation-regression (3 ca được phát hiện khi --list). Xác minh bỏ/sửa nháp, ảnh local, hủy/Escape/backdrop ngoại tuyến, focus trap, điều hướng thay thế và đúng một lần xác nhận; không phát sinh ghi API. Browser dùng fixture, không phải production.
Dọn 41 dòng CSS legacy route-leave chỉ từng được bundle V1; stylesheet V2/V3 độc lập không chứa selector này. Contract test khóa không tái tạo CSS đó trong V1.

Hệ thống dialog V1: đúng một `data-dialog-cta="primary"` nổi bật bằng token brand, nút phụ neutral hoặc danger tint. Các guard mất nháp chọn action giữ lại làm CTA chính; các xác nhận nghiệp vụ chọn action xác nhận. Test thực tế kiểm tra màu token, hover, tương phản 4.5:1, focus và không đổi nghiệp vụ.
Kiểm chứng CTA: 19 ca Playwright đạt (1 skip V3 theo phạm vi), 2 retest pending đạt, 761 unit. Các host Account/Group/Gift/Seller/Rao vặt đều kiểm tra action chính; V3 vẫn giữ nút legacy. Đo computed token, hover, text contrast >=4.5:1 và pending giữ kích thước/khóa thao tác tại 320/390/1280/1440px.

Polish nhịp mở GroupReady V1: icon .72→1 trong 300ms với back.out(1.2), bắt đầu 120ms; chỉ tổng tiền/cảnh báo vào nhẹ 160ms, stagger 35ms từ 140ms. Tổng timeline 420ms thay vì 770ms. Tiêu đề và CTA không có stagger/transform riêng, sẵn sàng cùng khung. Mở/đóng confirmation chung giữ 260/180ms; reduced motion 120ms fade, không đổi logic focus, pending, Escape và API.
