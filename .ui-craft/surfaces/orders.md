# Surface: Orders — Quản lý Đơn hàng (DOP Mart Admin)

## Product purpose
Giúp quản trị viên quầy POS điều phối hóa đơn bán lẻ, duyệt nhanh đơn giao nhanh và xem/in biên lai giấy nhiệt `80mm` ngay tại trạm `POS_01` với tinh thần *"Small Money, Big Happy"*.

## Primary user
Quản trị viên ca trực / thu ngân trưởng (ví dụ `Cường • ADMIN_01`) đang vận hành trực tiếp tại quầy tiện lợi & ăn vặt `POS_01` trên cả màn hình desktop lẫn thiết bị di động.

## Principles
- **Ưu tiên tốc độ xử lý ca trực:** Lọc nhanh theo trạng thái (`Chờ duyệt`, `Đang giao`, `Đã giao`), kênh bán (`POS Quầy`, `DOP App`, `GrabFood`), tìm kiếm tức thì bằng phím `/` và duyệt nhanh đơn chờ chỉ trong vài thao tác.
- **Ngôn ngữ biên lai giấy nhiệt 80mm nhất quán:** Mọi hóa đơn đều có thể mở trên Right Panel/Bottom Sheet dưới dạng phiếu thanh toán `80mm` kèm tem dấu trạng thái trực quan.
- **Tối giản nhiễu, giữ độ tương phản cao:** Nền tối `#090C10` kết hợp viền nét đứt `1.5px dashed` + cạnh nhấn `4px solid` giúp nhận diện nhanh trạng thái xử lý mà không làm rối mắt.
- **Thích ứng liền mạch Desktop & Mobile:** Thu gọn/mở rộng sidebar linh hoạt trên desktop và chuyển sang thẻ hóa đơn + Bottom Sheet + Bottom Nav trên mobile.

## Success metric
- Lọc và duyệt các đơn `Chờ duyệt` trong vài giây mà không cần rời khỏi màn hình quản lý đơn.
- Tìm đúng mã hóa đơn `#DM`, khách hàng hoặc sản phẩm ngay lập tức bằng thanh tìm kiếm hoặc phím `/`.
- Mở xem trạng thái bill và kích hoạt in biên lai `80mm` (hoặc tạo đơn POS mới) chính xác, không lỗi bố cục trên cả desktop và mobile.

## Out of scope
- Không xử lý thanh toán cổng ngân hàng/ví điện tử thật hay tích hợp phần cứng máy in nhiệt vật lý trực tiếp từ trình duyệt.
- Không quản lý chi tiết tồn kho SKU, công thức/hạn mức khuyến mãi hay báo cáo tài chính chuyên sâu (đã tách riêng ở các phân hệ Sản phẩm, Khuyến mãi, Báo cáo).
- Không phân quyền chỉnh sửa hệ thống cấp cao, cấu hình máy chủ hoặc quản lý nhân sự đa chi nhánh trong giao diện quản lý đơn này.

## Layout & components (surface notes)
- Shell: `pos-shell` grid với `pos-sidebar` (có thể thu gọn) + `pos-main`.
- Header: `pos-head-row` + `pos-header-search` (phím `/`) + `pos-head-actions`.
- KPI: 3 `receipt-ticket` (tổng đơn, chờ duyệt/đang giao, doanh thu).
- Table: `pos-table-wrap` > `pos-table` với hàng `receipt-ticket--clickable` (hover translateY).
- Right panel: `pos-drawer-backdrop` > `pos-right-panel` hiển thị `receipt-80mm`.
- Mobile: `pos-bottom-nav`, `mobile-cards-list`, drawer trượt từ dưới lên.
- Signature detail: order row hover `translateY(-2px)` + viền đổi màu neon.
