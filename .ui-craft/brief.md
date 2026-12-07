# Brief — DOP Mart Admin

## 1. Product purpose
Hệ thống quản trị quầy POS giúp quản trị viên điều phối hóa đơn bán lẻ, duyệt nhanh đơn giao và xem/in biên lai giấy nhiệt 80mm ngay tại trạm POS với tinh thần "Small Money, Big Happy".

## 2. Primary user
Quản trị viên ca trực / thu ngân trưởng vận hành trực tiếp tại quầy tiện lợi & ăn vặt trên cả màn hình desktop lẫn thiết bị di động.

## 3. Principles
- **Ưu tiên tốc độ xử lý ca trực:** Lọc nhanh theo trạng thái, kênh bán, tìm kiếm tức thì bằng phím `/` và duyệt nhanh đơn chờ chỉ trong vài thao tác.
- **Ngôn ngữ biên lai giấy nhiệt 80mm nhất quán:** Mọi hóa đơn đều có thể mở dưới dạng phiếu thanh toán 80mm kèm tem dấu trạng thái trực quan.
- **Tối giản nhiễu, giữ độ tương phản cao:** Nền tối kết hợp viền nét đứt + cạnh nhấn giúp nhận diện nhanh trạng thái xử lý mà không làm rối mắt.
- **Thích ứng liền mạch Desktop & Mobile:** Thu gọn/mở rộng sidebar linh hoạt trên desktop và chuyển sang thẻ hóa đơn + Bottom Sheet + Bottom Nav trên mobile.

## 4. Success metric
- Lọc và duyệt các đơn chờ duyệt trong vài giây mà không cần rời khỏi màn hình quản lý đơn.
- Tìm đúng mã hóa đơn, khách hàng hoặc sản phẩm ngay lập tức bằng thanh tìm kiếm hoặc phím `/`.
- Mở xem trạng thái bill và kích hoạt in biên lai 80mm (hoặc tạo đơn POS mới) chính xác, không lỗi bố cục trên cả desktop và mobile.

## 5. Out of scope
- Không xử lý thanh toán cổng ngân hàng/ví điện tử thật hay tích hợp phần cứng máy in nhiệt vật lý trực tiếp từ trình duyệt.
- Không quản lý chi tiết tồn kho SKU, công thức/hạn mức khuyến mãi hay báo cáo tài chính chuyên sâu (đã tách riêng ở các phân hệ Sản phẩm, Khuyến mãi, Báo cáo).
- Không phân quyền chỉnh sửa hệ thống cấp cao, cấu hình máy chủ hoặc quản lý nhân sự đa chi nhánh trong giao diện quản lý đơn này.


## Shared Admin page spacing (2026-12-07)
- AdminShell `.pos-content` is the single owner of the page's outer gutters.
- Direct page roots using `.pos-workspace` must not add a second outer padding layer; normalize them with `.pos-route-frame > .pos-workspace { padding: 0; }`.
- Keep a consistent 16px vertical rhythm between sections (14px tablet, 12px narrow mobile). Internal card/table padding remains owned by the component.
- Reports, Categories, Inventory, and Combos use this single-gutter rule. Avoid adding page-specific horizontal margins or padding unless a documented layout requires it.
- Data tables scroll inside their own table/list region; the browser document must not become the scroll container.
