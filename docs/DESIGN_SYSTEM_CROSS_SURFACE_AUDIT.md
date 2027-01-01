# Storefront V1 — rà soát giao diện toàn bộ bề mặt (01/01/2027)

Baseline: master `65aacc9`. Kết hợp phần UI 06 đã duyệt với các tối ưu master (hằng số nhãn async và contents style); không thay đổi API, schema, điều kiện tồn kho hoặc route nghiệp vụ. Chuẩn chính thức: [DESIGN_SYSTEM_RULES.md, phần 6](DESIGN_SYSTEM_RULES.md).

## Ma trận preview desktop/mobile

Ảnh browser thực dùng API và PostgreSQL experience disposable; viewport 1440×900 và 390×900. Mỗi trạng thái route được ghi cả trước/sau, 46 lần mỗi lượt; không có lỗi JavaScript hoặc horizontal overflow >1px ở cả hai lượt. Đây là visual audit, không thay thế kết quả QA nghiệp vụ từng màn.

| Màn / bề mặt | Xử lý |
|---|---|
| Home | Giữ nguyên sân khấu campaign, hero, ảnh và product shelf; không có breadcrumb. |
| Catalog / Combo | 20/14 → 8/8px breadcrumb; giữ grid, toolbar, ảnh, nút giỏ. |
| PDP | 20/14 → 8/8px; giữ artwork, rail exact-unit và guard tồn kho. |
| Deals | 20/14 → 8px entry + 8px margin breadcrumb; giữ phân cấp ưu đãi/voucher/gift. |
| Cart | 20/14 → 8/8px; desktop một card; mobile giữ paper liên tục và rail. |
| Checkout entry (guest) | Cùng workspace + stepper khi thành công/đối soát; full width/height, không khe màu dock, typography, CTA rõ; mã/số tiền/status authoritative. |
| Checkout đã đăng nhập | 20/14 → 8/8px, khung form/summary đã nối liền; mobile nền paper, empty workspace flex. Giữ route xác nhận và logic theo dõi đơn hiện hành. |
| Nhóm của tôi | 40/26 → 8/8px (bỏ padding/gap kép); mobile paper và nội dung short/long theo flex. |
| Phòng nhóm | 20/14 → 8px entry + 8px margin breadcrumb; giữ dock accessory/rail và nghiệp vụ chia đơn. |
| Login / đăng ký | 8px entry/margin sẵn có; giữ awning, form và focus. |
| Account overview / profile / wishlist / vouchers | 20/14 → 8/8px; giữ task card, tab và sheet, paper mobile. |
| Orders | 20/14 → 8/8px; giữ receipt data, trạng thái, CTA mua lại, mobile paper. |
| Gift / ví thẻ | 26.39/14 → 8/8px; giữ ticket, artwork, các tác vụ. |
| Partner Market | 20/14 → 8/8px; giữ product grid, seller và voucher. |
| Seller workspace | 20/16 → 8/8px; bỏ margin kép, giữ onboarding và các form nghiệp vụ. |
| Classifieds | 20/14 → 8/8px; giữ board, timeline, ảnh/nội dung. |
| 404 | 14/14 → 8/8px; giữ artwork và tìm kiếm. |
| Header / bottom dock / notification / mobile drawer / profile sheet | Kiểm tra bản đã render, giữ thiết kế F, 44px touch/focus, safe reserve do shell đo. Không sửa hành vi menu. |
| Confirmation, filters, unit picker, seller form | Giữ vai trò dialog, scroll body và hành vi focus/close; kiểm tra hồi quy Playwright theo fixture. |
| Legacy modal | Chuẩn hóa max dynamic viewport, title/close ở scope V1; các modal legacy không nằm trong route inventory hiện hành, chưa xác nhận bằng ảnh runtime. |

Tất cả quy tắc trên chỉ áp dụng Storefront V1; V2/V3, Admin và các prototype không nằm trong phạm vi polish. Không ghi VERIFIED nghiệp vụ cho các màn chỉ được rà soát visuals. Native keyboard và safe-area thiết bị thực Windows/iOS/Android không được mô phỏng như một kết quả thiết bị vật lý.

## Gate đã chạy trên Chromium/Linux

- Typecheck: PASS; unit: 742/742.
- Build V1, V2, V3: PASS; V1 build lại sau lần tinh chỉnh cuối.
- Color Guard: 26 self-test PASS, 4 file source khác biệt PASS, không thêm raw color.
- Route inventory thực: 46/46 trước và 46/46 sau, 0 pageerror, 0 horizontal overflow.
- Playwright geometry/visual/guest/navigation/footer: 134/136 lần chạy song song; 2 ca sai số hình học/timing PASS khi chạy lại riêng (136/136 theo từng case). Thêm 2/2 short member checkout ở 320×640 và 390×640.
- Notifications/seller/account: 88 PASS, 6 SKIP theo thiết kế ở V2/V3, không fail.
- Guest: workspace/stepper, unknown/receipt geometry và vùng chạm CTA kiểm lại 2/2; ảnh fixture Playwright ở 320/390/1440. Hai trạng thái short mobile chạm dock ở y=832 với viewport 900 (0px seam).

## Lượt polish 7 phản hồi (01/01/2027, baseline bản chưa push trên 65aacc9)

| Phản hồi | Phạm vi sửa |
|---|---|
| Gian hàng liên kết desktop | Đặt H1 trong chính directory workspace, bỏ banner/awning riêng trên desktop, divider semantic; mobile giữ awning và không có subtitle lặp. |
| GroupRoom | CTA chính theo trạng thái giỏ/quyền; giỏ đã có món ưu tiên xác nhận, giỏ trống ưu tiên chọn món; các tác vụ phụ giữ độc lập. Badge đang chọn neutral, đã chốt success, header accordion mở selected. |
| Gift Wallet | Mua thêm thẻ là CTA chính cho khách đã đăng nhập; số dư rõ nhãn/neutral, stale snapshot có nhãn, pending/cancel/success có vai trò; accordion thẻ, copy/link/cancel phân cấp. |
| Checkout labels | Bỏ selector tô cả span lồng của DopFormField; nhãn và dấu required trung tính, lỗi thật có aria-invalid + message semantic. Icon chức năng trung tính. Placeholder địa chỉ V1 rút gọn để không bị cắt tại 320px. |
| Mobile hierarchy | Ẩn mô tả dư của Hồ sơ & cài đặt và Gift Wallet; giữ dữ kiện, cảnh báo, số đếm; cùng pattern disclosure cho checkout cá nhân/khách/nhóm, hồ sơ, ví, chi tiết đơn. Không áp lên artwork hoặc menu action. |
| Đỏ chuẩn | `--commerce-action` = #B82D35; primary CTA, secondary text, brand và nav dùng cùng base. Hover/tint/status có ngữ nghĩa, không recolor packshot/campaign. |
| Hero default/sticky | Áp dụng UI UX Pro Max: nhóm navigation capsule, search liên tục, logo mobile căn giữa, 44px hit targets, bố cục không nhảy giữa mode; giữ trong suốt trên stage và tương phản theo slide. |

Preview lần này so sánh 6 route state × 3 viewport (320/390/1440 ×900), sticky hero và Gift Wallet mở: 24 PNG trước + 24 sau. Dữ liệu seed experience API/PostgreSQL disposable, không ghi production. Rerun visual 18/18, 0 pageerror/overflow document; lần đầu Chromium page crash ở 320 khi chạy nhiều worker, kiểm tra lại với context riêng cho từng route PASS. Một card voucher kế tiếp lộ cạnh trong carousel Partner ở 320 là scroll ngang chủ đích nội bộ, không tràn tài liệu. Không tuyên bố toàn bộ tổ hợp nghiệp vụ đã audit live lại.

Gate lượt polish: 745/745 unit PASS, Typecheck PASS, build V1/V2/V3 PASS, Color Guard 26 self-test + source diff PASS. Playwright 132 + 223 + 47 = 402 PASS, 6 skip theo phiên bản. Sau khi rút gọn placeholder địa chỉ, build V1/V2/V3 + typecheck lại PASS, 10/10 checkout cases kiểm lại, 3/3 ảnh checkout thật tại 320/390/1440 không lỗi/tràn. Không commit/push.

### Tinh chỉnh card accordion sau phản hồi 18:40

- V1 checkout cá nhân, guest và checkout nhóm dùng chung một card thực (header + body), với viền nhẹ khi mở, header tinted và một đường phân cách. Title ở 320px dùng cỡ compact 16px, icon/chevron gọn, không ép ellipsis hoặc mất chữ. Desktop giữ layout cũ; V2/V3 render slot nguyên bản.
- Kiểm chứng ảnh thật ở 320/390/1440: 3/3 bố cục, 0 horizontal overflow, 0 pageerror; desktop 1440 pixel-identical trước/sau. Test đo số line title, containment, chiều rộng header/body và seam ≤1px; bảo toàn toggling, focus, validation, quote/CTA và giỏ.
- 66 ca checkout/guest/group V1 cuối (3 lỗi Chromium target crash PASS chạy lại riêng), 15 ca mobile geometry PASS, 3 ca dock PASS sau khi điều chỉnh test chờ animation kết thúc (giữ nguyên ngưỡng <0.5px và không đổi CSS dock). 745/745 unit, typecheck, build V1/V2/V3 PASS. Không thay đổi nghiệp vụ, chưa commit/push.

### Rà soát UI Kit và nhịp form (01/01/2027, phản hồi 18:51)

- Lỗi checkout: margin riêng `.checkout25-field + .checkout25-fields` cộng với grid gap (đo mobile trước: 26px, 10px, 10px). Chuẩn lại parent grid 12px và label/control 8px; saved address dùng chính label của DopSelect. Group saved address, trường select seller, Account/Profile/Address, Guest, Group, Seller editor, Classified editor, Gift claim và Auth dùng cùng nhịp theo vai trò. Không override gap menu, card lựa chọn, feedback hay action rail.
- Audit source V1: Login/Register, checkout, guest, group, Account, Seller editors, Classified editor/report, Gift recipient/claim chủ yếu dùng DopFormField, DopTextField, DopPasswordField, DopSelect, DopSearchField và DopAsyncButton. Native input được bao trong slot DopFormField có wiring label/aria-invalid/errors vẫn dùng Kit hợp lệ.
- Chưa 100%: radio COD/Gift ở Checkout; nhận hàng/tầng ở Guest; self/gift ở Gift; checkbox trạng thái gian hàng/sản phẩm/voucher ở Seller; checkbox từng cart line trong SmartCartItemCard và chọn món mua lại Orders; ô search 404 còn native. Đây là các phần có thể chuyển sang Reka hoặc DopSearchField trong lượt migration riêng với test hành vi. Lượt này giữ nguyên các control nghiệp vụ/guard, không giả định chúng là Kit và không chuyển UI pattern gây nguy cơ đổi behavior.
- Custom controls hợp lệ theo vai trò, không thay máy móc: autocomplete Header, mention Classified/HomeConnect, upload file/image/XLSX, trường chỉ đọc/copy link và disclosure/tab/buttons. V2/V3 và modal legacy không được gọi V1 runtime loại khỏi audit.
- Preview thực trên API/PostgreSQL disposable, Chromium: 12/12 trạng thái Checkout, Login, Register × 320/390/1440/1920 (900px cao), 0 pageerror, 0 overflow tài liệu. Checkout mobile 26/10/10 → 12/12/12px; auth desktop 1920 facade rộng 1200 → 1798px; 1440 rộng 1343.625px; Login/Register cùng kích thước facade. Mobile giữ full-width. Không dùng tài khoản thật trong ảnh.
- Hồi quy: 83 case checkout/group/auth (2 lỗi khoảng reserve auth đã sửa); 165 case auth/account/guest/seller/gift/classified (6 skip theo phạm vi phiên bản). 1 phép đo account 375 bị ảnh hưởng do đọc bounding box nhiều frame trong animation; đo nguyên tử và kiểm lại 6/6 viewport PASS, không nới ngưỡng. 223 case riêng biệt PASS sau retest. 745/745 unit; build V1/V2/V3, typecheck.

### Kiểm chứng tích hợp trước khi push master (01/01/2027)

- Bản polish từ `65aacc9` tích hợp trên master `296917a` (giữ nguyên 5 commit upstream, bao gồm GSAP async button, hoisted phase labels, và DB fixture). Source diff áp dụng sạch, không conflict; Graphify dựng lại từ cây tích hợp.
- Typecheck PASS, 745/745 unit PASS, build V1/V2/V3 PASS; Color Guard 26 self-tests + source diff (19 file) PASS. 315 ca browser cross-surface: 309 PASS, 6 SKIP theo phiên bản; 4/4 async reservation/motion PASS, 98 button × 10 trạng thái × 4 viewport (3.920 phép đo), normal/reduced motion. 12/12 preview thật Checkout/Login/Register (API/PostgreSQL disposable), 0 lỗi JS/tràn ngang, các số đo form và facade trùng bản đã duyệt. Không test production hoặc Windows thiết bị thực.

- Kiểm chứng lại trên cơ sở `c01cafe` (01/01/2027): áp 36 file source/test/doc sạch, giữ Smart Cart GSAP FLIP/tick/rollback và brief upstream. Typecheck, 745 unit, build V1/V2/V3, 340 browser PASS + 6 SKIP, 27/27 Smart Components mobile (bao gồm 320/390) PASS. 12/12 ảnh Checkout/Login/Register trên API/PostgreSQL disposable, 0 lỗi JS/overflow và 12/12 form geometry khớp bản duyệt. Mã này chưa push; không kiểm chứng production hoặc PowerShell Windows.

### Tích hợp master `9e321bdf` (02/01/2027)

- Hợp nhất các thay đổi Gift mới theo xác nhận của người dùng: giữ nguyên `walletStale`, `walletBlockingRead`, guard hết hạn, cơ chế làm mới icon trên mobile, toàn bộ luồng Gift/checkout và logic hủy/đổi liên kết; chỉ hoàn thiện phân cấp, CTA và bố cục đã duyệt. Không sửa API/Admin trong commit polish.
- Typecheck Storefront + API, 757 unit, build V1/V2/V3 và Admin, Color Guard 26 self-test/source diff PASS. Kiểm thử thực tế `prepaid-gift.browser.mjs` với PostgreSQL disposable và Admin/Storefront Chromium: 16 nhóm PASS, bao gồm Gift event trong khi mất phản hồi checkout, đối chiếu một đơn/khóa/lần trừ tiền, hoàn tiền chính xác. Kiểm tra desktop 1366px từng thất bại hosted PASS trên master nguyên bản và cây tích hợp; 27/27 Smart Components mobile PASS.

- Hồi quy browser kết hợp cuối: 370 PASS + 7 SKIP theo phạm vi phiên bản; 27 Smart Components mobile PASS bổ sung. Tổng 397 browser PASS. Không chạy production hoặc Windows thực.
