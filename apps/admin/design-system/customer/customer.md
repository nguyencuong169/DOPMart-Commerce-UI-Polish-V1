````
# DOP Mart Design System — Quản lý Khách hàng (Cyber POS Receipt)

Tài liệu đặc tả **Design System** cho màn hình **Quản lý Khách hàng (`dop_mart_customers_cyber_pos_receipt.html`)** của hệ thống **DOP Mart**, kế thừa trọn vẹn bảng màu, thang cỡ chữ, viền biên lai `1.5px dashed` + `4px solid`, cơ chế thu gọn Left Menu, bố cục danh sách Full Height và biên lai giấy nhiệt `80mm`.

## 1. Mục Tiêu Màn Hình Quản Lý Khách Hàng

* **Quản lý hội viên & điểm thưởng ngay tại quầy `POS_01`:** Theo dõi danh sách khách hàng (`#KH001`...), hạng thành viên (`VIP`, `Thân thiết`, `Mới`), số điện thoại, kênh mua sắm ưa thích (`POS Quầy`, `DOP App`, `GrabFood`), điểm tích lũy và tổng chi tiêu.

* **Cộng điểm nhanh & phiếu tích điểm `80mm`:** Hỗ trợ cộng điểm nhanh (`+20đ`) trực tiếp từ danh sách hoặc mở **Right Panel / Bottom Sheet** để xem **Phiếu tích điểm hội viên `80mm`**, quy đổi điểm (`100 điểm = 10.000đ`) và thêm hội viên mới.

## 2. Design Tokens & Quy Chuẩn Viền

* **Màu nền & bề mặt:** `--bg-pos: #090C10` (lưới chấm `18px × 18px`), `--surface-pos: #10151D`, `--surface-elev: #151C27`, `--surface-pill: #1A2331`.

* **Màu tín hiệu ngữ nghĩa:** `--neon: #4ADE80` (trạng thái hoạt động, nút chính, chi tiêu), `--amber: #FBBF24` (hạng `VIP`, điểm tích lũy), `--sky: #38BDF8` (hạng `Mới`, chỉ báo kênh/thống kê).

* **Viền biên lai:** Thống nhất `1.5px dashed` trên các thẻ `.receipt-ticket`, `.pos-alert-bar`, `.pos-right-panel`, `.m-cust-card`, `.pos-bottom-nav` và `.pos-toast`, kết hợp cạnh nhấn `4px solid`.

## 3. Typography & Responsive Layout

* **Font:** `"Be Vietnam Pro"` (`500`–`800`) cho nội dung tiếng Việt và `"JetBrains Mono"` (`tabular-nums`) cho mã `#KH`, số điện thoại, điểm thưởng, chi tiêu và phiếu `80mm`.

* **Desktop (`> 860px`):** Left Menu hỗ trợ đóng/mở thủ công qua nút logo `DOP MART` và tự động thu gọn rail `74px` ở dải rộng `861px–1259px` (mở tạm khi hover). Danh sách `[DANH_SACH_HOI_VIEN_POS]` giãn chiều cao linh hoạt (`.receipt-ticket--full-height`).

* **Mobile (`<= 860px`):** KPI cuộn ngang `scroll-snap`, danh sách chuyển sang thẻ `.m-cust-card`, Right Panel thành Bottom Sheet từ đáy màn hình và thanh `.pos-bottom-nav` 5 nút cố định đáy có chừa `env(safe-area-inset-bottom)`.```


````
### Phân trang và cách tính hạng khách
- Trang Khách hàng trả 20 hồ sơ mỗi trang. Tìm tên, email, mã hoặc số điện thoại trên toàn bộ danh sách; số dạng nội địa, +84 và 0084 được đối chiếu như nhau nếu cùng số. Bộ đếm bộ lọc tính theo kết quả tìm kiếm trước khi chọn hạng.
- Tổng quan tính toàn bộ hồ sơ. Số đơn ghi nhận và lịch sử bao gồm mọi trạng thái. Số đơn đã giao dùng để xếp hạng: 0–2 đơn, Thân thiết từ 3, VIP từ 10. Đây là tiêu chí hiển thị, không phải cấp điểm.
