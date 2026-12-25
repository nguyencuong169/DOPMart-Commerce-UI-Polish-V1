# DOP Mart Design System — Quản lý Đơn hàng (Cyber POS Receipt)

Tài liệu đặc tả **Design System** cho màn hình **Quản lý Đơn hàng (`dop_mart_orders_cyber_pos_receipt.html`)** của hệ thống **DOP Mart**, kế thừa trọn vẹn bảng màu, typography và tinh thần **Cyber POS Receipt**, đồng bộ hóa quy tắc viền nét đứt, điều khiển Left Menu, bố cục danh sách Full Height, thao tác Right Panel và giao diện biên lai giấy nhiệt `80mm`.

---

## 1. Mục Tiêu & Đặc Điểm Màn Hình Quản Lý Đơn Hàng

* **Điều hành hóa đơn & giao nhanh thời gian thực:** Hỗ trợ lọc nhanh theo trạng thái (`Tất cả`, `Chờ duyệt`, `Đang giao`, `Đã giao`, `Đã hủy`), kênh bán (`POS Quầy`, `DOP App`, `GrabFood`), hình thức thanh toán (`VietQR`, `Tiền mặt`, `Ví MoMo`) và tìm kiếm tức thì (`/`) theo mã `#DM`, tên/SĐT khách hàng hoặc tên sản phẩm.
* **Danh sách hóa đơn Full Height:** Khối `[DANH_SACH_HOA_DON_POS]` (`.receipt-ticket--full-height`) sử dụng flex column để giãn đầy không gian chiều cao khả dụng của workspace, kèm dòng tổng kết giá trị bộ lọc ở cuối khối.
* **Thao tác tập trung trên Right Panel:** Mọi thao tác **xem biên lai 80mm**, **tạo đơn POS mới** và **chỉnh sửa thông tin/trạng thái đơn hàng** đều mở **Right Panel** trượt từ phải sang (trên mobile tự chuyển thành **Bottom Sheet**).
* **Biên lai giấy nhiệt 80mm chân thực:** Hiển thị đầy đủ mép xé răng cưa trên/dưới, header `DOP MART SYSTEM`, thông tin cửa hàng/MST/quầy `POS_01 (80MM)`, bảng 3 cột `TÊN HÀNG / ĐƠN GIÁ` — `SL` — `THÀNH TIỀN`, tổng kết tiền, mã vạch (Barcode SVG) và khẩu hiệu `★ SMALL MONEY - BIG HAPPINESS ★`.

---

## 2. Design Tokens & Độ Đậm Viền Nét Đứt Đồng Bộ

### 2.1. Bảng Màu & Surfaces

| Token | Giá trị | Vai trò sử dụng |
| :--- | :--- | :--- |
| `--bg-pos` | `#090C10` | Nền tổng thể kết hợp lưới chấm kỹ thuật `18px × 18px` |
| `--surface-pos` | `#10151D` | Bề mặt thẻ biên lai (`.receipt-ticket`), Right Panel, ô tìm kiếm |
| `--surface-elev` | `#151C27` | Nút hành động phụ, khung ảnh sản phẩm `44×44px`, thẻ mobile `.m-order-card`, Toast |
| `--surface-pill` | `#1A2331` | Nút thao tác `.act-btn`, tab trạng thái đang chọn, badge số lượng |

### 2.2. Quy Chuẩn Viền Biên Lai (`1.5px dashed` + `4px solid`)

* **Độ đậm viền nét đứt thống nhất:** Toàn bộ các thẻ biên lai (`.receipt-ticket`), thanh cảnh báo (`.pos-alert-bar`), Right Panel (`.pos-right-panel`), thẻ hóa đơn di động (`.m-order-card`), thanh điều hướng dưới (`.pos-bottom-nav`) và thông báo Toast (`.pos-toast`) sử dụng nét đứt **`1.5px dashed`** kết hợp cạnh nhấn **`4px solid`** ở cạnh trái (hoặc cạnh trên khi biến thành Bottom Sheet trên mobile).
* **Màu viền theo ngữ nghĩa:**
  * `--line-neon` (`rgba(74, 222, 128, 0.45)`): Khối danh sách hóa đơn chính, KPI tổng đơn/hoàn tất, Right Panel, Bottom Nav, Toast.
  * `--line-amber` (`rgba(251, 191, 36, 0.48)`): KPI đơn chờ duyệt & đang giao, badge trạng thái `Chờ duyệt`.
  * `--line-coral` (`rgba(255, 107, 87, 0.48)`): Thanh cảnh báo ngoại lệ đầu trang, badge trạng thái `Đã hủy`, nút hủy đơn.
  * `--line-sky` (`rgba(56, 189, 248, 0.45)`): Badge trạng thái `Đang giao`, chỉ báo phương thức thanh toán/tỷ lệ.
  * `--line-bright` (`#3F4E66`) & `--line-crisp` (`#2A3546`): Đường phân cách nội dung, vạch kẻ bảng, khung chọn lọc.

---

## 3. Typography & Thang Cỡ Chữ (Type Scale)

* **Font Sans:** `"Be Vietnam Pro"` (`500`, `600`, `700`, `800`) cho tiêu đề trang, tên khách hàng, tên sản phẩm, nhãn nút và mô tả.
* **Font Mono:** `"JetBrains Mono"` (`600`, `700`, `800`, bật `font-variant-numeric: tabular-nums`) cho mã đơn (`#DM1086`), giờ giao dịch, số điện thoại, tổng tiền, bộ đếm trạng thái và nội dung biên lai giấy nhiệt `80mm`.

| Biến / Cấp độ | Kích thước | Thành phần áp dụng |
| :--- | :--- | :--- |
| `--fs-2xl` | `24px` | Tiêu đề chính trang (`DOP Mart • Quản lý Đơn hàng`) |
| `--fs-xl` | `22px` | Con số KPI chính (`88 đơn`, `3 đơn`, `12.890.000đ`) |
| `--fs-lg` | `15px` | Tiêu đề khối `[DANH_SACH_HOA_DON_POS]` và tiêu đề Right Panel |
| `--fs-md` | `14px` | Cỡ chữ nền chuẩn, tên thương hiệu sidebar |
| `--fs-sm` | `13px` | Nội dung bảng hóa đơn, tên sản phẩm, ô tìm kiếm & form trong Right Panel |
| `--fs-xs` | `12px` | Phụ đề khối, dòng tổng kết bảng, nhãn trường form, Toast |
| `--fs-2xs` | `11px` | Mã KPI (`ORD_01 // TOTAL`), tab lọc trạng thái, nút `.act-btn`, badge, Bottom Nav |

---

## 4. Điều Hướng, Đóng/Mở Left Menu & Bố Cục Full Height

### 4.1. Đóng / Mở Left Menu Chủ Động & Auto-Collapse
* Trên màn hình Desktop (`> 860px`):
  * Có nút chuyển trạng thái **Left Menu** (`#sidebarToggleBtn`) đặt ngay đầu thanh `pos-topbar`, bật/tắt class `.sidebar-manual-collapsed` (`248px` ↔ `74px`) bất cứ lúc nào.
  * Khi chưa bật chế độ thu gọn thủ công, màn hình trung bình (`861px – 1259px`) tự động thu gọn thành rail `74px` (`.sidebar-auto-collapsed`) và mở tạm khi rê chuột vào sidebar.
* Đồng bộ trạng thái chọn giữa **Sidebar** (`#sideNav`) và **Mobile Bottom Navigation** (`#mobileBottomNav`).

### 4.2. Danh Sách Hóa Đơn Full Height (`[DANH_SACH_HOA_DON_POS]`)
* `.pos-main` dùng `min-height: 100vh; display: flex; flex-direction: column;` và `.pos-workspace` dùng `flex: 1; display: flex; flex-direction: column;`.
* Thẻ `.receipt-ticket--full-height` mang `flex: 1; display: flex; flex-direction: column; min-height: 440px;`, giúp bảng/thẻ hóa đơn giãn đều theo chiều cao màn hình và đẩy `.table-foot-summary` xuống đáy khối một cách gọn gàng.

---

## 5. Right Panel & Giao Diện Biên Lai Bán Lẻ `80mm`

### 5.1. Cơ Chế Right Panel (`.pos-drawer-backdrop` & `.pos-right-panel`)
* Trượt mượt từ cạnh phải (`transform: translateX(100%)` → `translateX(0)`), rộng tối đa `440px`, giữ viền `1.5px dashed var(--line-neon)` và cạnh trái `4px solid var(--neon)`.
* Hỗ trợ 3 chế độ nội dung:
  1. **Xem Biên lai 80mm (`openOrderDetail`):** Hiển thị tờ biên lai in nhiệt `80mm` hoàn chỉnh kèm nút `Sửa đơn`, `Đóng` và `In bill 80mm`.
  2. **Chỉnh sửa đơn hàng (`openEditOrderPanel`):** Cập nhật tên khách hàng, số điện thoại, kênh bán, phương thức thanh toán và trạng thái xử lý (`Chờ duyệt`, `Đang giao`, `Đã giao`, `Đã hủy`).
  3. **Tạo đơn POS mới (`openCreateOrderPanel`):** Tạo hóa đơn mới `#DMxxxx`, tự động cập nhật bộ đếm, bảng hóa đơn và lưu biên lai.

### 5.2. Cấu Trúc Biên Lai Giấy Nhiệt `80mm` (`.receipt-80mm`)
* **Mép xé răng cưa (`::before` & `::after`):** Tạo răng cưa đều trên cạnh trên và cạnh dưới trên nền giấy nhiệt sáng `#F8FAFC` (chữ tối `#0F172A` / `#090C10` để mô phỏng mực in nhiệt sắc nét).
* **Khối đầu biên lai:** Badge `DOP MART SYSTEM`, tên cửa hàng, địa chỉ, hotline, MST, tiêu đề `PHIẾU THANH TOÁN BÁN LẺ` và lưới thông tin `Số HĐ`, `Ngày`, `Quầy: POS_01 (80MM)`, `Thu ngân`, `Khách`, `Kênh`.
* **Bảng hàng hóa 3 cột:** `TÊN HÀNG / ĐƠN GIÁ` (kèm đơn giá/đv), `SL` (`x1`, `x2`...), `THÀNH TIỀN`.
* **Tổng kết & Chân biên lai:** Tổng số lượng món, chiết khấu, VAT, dòng **TỔNG CỘNG** kẻ viền đôi đậm, hình thức thanh toán, trạng thái hóa đơn, mã vạch SVG (`*DMxxxx-20261203*`) và lời cảm ơn **`★ SMALL MONEY - BIG HAPPINESS ★`**.

---

## 6. Chuẩn Mobile App UI Pattern (`<= 860px`)

* **KPI Strip vuốt ngang:** `.pos-kpis` chuyển sang cuộn ngang `scroll-snap-type: x mandatory` (`flex: 0 0 74%`, `84%` trên `<= 480px`), ẩn thanh cuộn.
* **Touch Receipt Cards:** Ẩn `.pos-table-wrap` và hiển thị `.mobile-cards-list` với từng thẻ `.m-order-card` có viền `1.5px dashed var(--line-bright)` + cạnh trái `4px solid var(--neon)`, bấm vào thẻ mở Right Panel/Bottom Sheet.
* **Bottom Sheet & Fixed Bottom Nav:** Right Panel neo sát đáy màn hình (`align-items: flex-end`, bo góc trên `16px`, viền trên `4px solid var(--neon)`), kết hợp thanh 5 nút `.pos-bottom-nav` cố định đáy với vùng chạm tối thiểu `44px` và chừa `env(safe-area-inset-bottom)`.
### Thứ tự quét màn hình vận hành (2026-12-18)
- Hiển thị bộ đếm theo kỳ, kênh và từ khóa hiện tại. Chỉ có nút lọc nhanh khi trạng thái có việc; 0 đơn hiển thị nhãn trung tính.
- Ở 860 px trở xuống, hiển thị hành động theo trạng thái, hai bộ lọc gọn và danh sách ngay sau đó. Tổng giá trị đơn chưa hủy nằm cuối danh sách và không được gọi là doanh thu đã giao.
- “Xem đơn & biên lai” mở bảng chi tiết. Nút “In biên lai 80mm” trong bảng này gọi hộp thoại in thật và giữ mẫu in hiện có.

### Đối soát số liệu danh sách (2026-12-18)
- Bộ đếm tính theo kỳ Việt Nam, kênh và từ khóa trước khi chọn trạng thái. Khi chọn trạng thái, tổng tiền và tổng số đơn tính trên toàn bộ kết quả của trạng thái đó, không riêng trang đang mở.
- Dùng thanh phân trang Admin chung, hiện dải dòng đang xem và tổng kết quả. Khi đổi trang bằng bàn phím, trả focus về tiêu đề danh sách. Đóng chi tiết đơn vẫn trả focus về nơi mở nếu nút còn hiện.

### Nghiệm thu trải nghiệm xử lý đơn
- “Theo kỳ” giữ khoảng ngày đang chọn. Hàng đợi “Cần xử lý · mọi ngày” chứa chờ duyệt, đã xác nhận và đang giao, ưu tiên ngày đặt cũ nhất. Khung chi tiết và lịch sử theo múi giờ Việt Nam.
- Mobile có phân trang đầu danh sách khi nhiều trang; tìm kiếm có nút xóa. Khi thao tác đồng thời, lần sau nhận trạng thái xung đột 409 và danh sách/chi tiết tự đối chiếu lại; không gửi lặp thao tác ghi kho.
- Biên lai chỉ in vùng nội dung, không đưa khung Admin vào bố cục in. Khổ 80 mm trên Chromium có thể được driver máy in quy đổi; biên lai dài phải ngắt trang có nội dung, không có trang trắng.
- Kiểm browser print bằng `qa/admin-order-receipt-print.py` trên API/Admin và DB thử nghiệm; tập lệnh kiểm ngày, quy cách snapshot, ưu đãi, trạng thái COD/hủy, 80 mm và từng trang. Kiểm kho và xung đột bằng `apps/api/tests/admin-order-concurrency.integration.mjs`. Không dùng tài khoản hoặc dữ liệu production để chạy bộ fixture.

### Xác nhận thao tác và dữ liệu cũ
- “Chuyển sang đang giao”, “Xác nhận đã giao” và “Hủy đơn” mở hộp xác nhận cùng mã đơn, người nhận, số tiền và hậu quả. Nút thoát hủy là “Giữ đơn”; nút cam kết là “Hủy đơn”. Còn chờ duyệt → xác nhận giữ thao tác nhanh vì vẫn có thể hủy theo nghiệp vụ.
- Kết quả ghi thành công phải được thông báo kể cả khi đơn rời hàng đợi. Khi yêu cầu xem lại tranh chấp với người khác, dùng trạng thái đã xem để đối chiếu; lỗi 409 không được tự gửi lại.
- Lỗi mạng chỉ giữ bản đã tải khớp chính xác bộ lọc/phạm vi hiện tại, kèm giờ cập nhật. Không đổi trạng thái khi dữ liệu cũ; biên lai phải làm mới trước khi in. Dữ liệu ngoài quyền phải được dọn thay vì giữ.
- Dùng “Người nhận” cùng dòng “Tài khoản đặt” khi hai người khác nhau. Kênh DOP App được ghi cho checkout mới; đơn lịch sử thiếu căn cứ vẫn “Chưa xác định”. Hai kênh chưa ghi nhận không xuất hiện trong bộ lọc.
- Trình tự đưa bản này vào DB hiện có: chạy migration bổ sung cột nguồn đơn trước khi đưa phiên bản API mới lên. Không dùng setup/reset để nâng cấp schema. Không hồi tố đơn cũ.
- Khi phản hồi đổi trạng thái bị mất hoặc trả lỗi máy chủ, đọc lại danh sách và đúng đơn liên quan (kể cả khi đơn đã rời bộ lọc). Không gửi lại lệnh ghi. Chỉ báo trạng thái đã được đối chiếu; nếu chưa đọc được, yêu cầu làm mới trước khi thao tác.

### Ảnh dòng hàng và đối chiếu doanh thu cũ
- Ảnh minh họa trong ngăn chi tiết lấy theo SKU và quy cách đã lưu của từng dòng; ảnh bị thiếu hoặc bị lỗi thì dùng biểu tượng hộp trung tính. Đây là ảnh danh mục hiện tại, không phải ảnh lưu theo ngày mua. Không đưa ảnh vào bản in 80 mm.
- Giá trị đơn giữ nguyên theo DB. Báo cáo tách riêng giảm chưa phân loại; khi không đủ căn cứ phân bổ giữa tiền hàng và phí giao, hiển thị “Chưa đủ dữ liệu” thay cho một con số phỏng đoán. Dashboard, báo cáo, CSV và lãi gộp dùng cùng quy tắc.
- Ảnh trên bill điện tử không có viền hay ô nền riêng, đặt trực tiếp trên giấy trắng; ảnh Tổng quan giữ nền riêng. Bill trên màn hình ưu tiên nội dung 13 px, thông tin phụ 12 px, tổng tiền 16 px; giảm lề trên điện thoại để chữ không bị bó. Nút Xem tại Tổng quan mở đúng đơn trong ngăn Đơn hàng thay vì sinh một bill riêng. Cả hai lối vào dùng chung trạng thái, combo, tổng tiền và bản in nhiệt.
