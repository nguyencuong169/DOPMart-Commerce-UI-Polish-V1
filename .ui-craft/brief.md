# Brief — DOP Mart Admin (Dự án 전체)

## 1. Product purpose
Hệ thống quản trị dành cho quầy bán lẻ tiện lợi & ăn vặt DOP Mart: quản lý đơn hàng, sản phẩm, kho hàng, khuyến mãi và báo cáo, hoạt động trên cả desktop (trạm POS) lẫn thiết bị di động, với ngôn ngữ biên lai giấy nhiệt 80mm nhất quán và tinh thần *"Small Money, Big Happy"*.

## 2. Primary user
Quản trị viên ca trực / thu ngân trưởng vận hành trực tiếp tại quầy `POS_01` (ví dụ `Cường • ADMIN_01`), cùng nhân viên quản trị back-office theo dõi đơn hàng, hàng tồn kho và doanh thu từ xa.

## 3. Principles
- **Ưu tiên tốc độ xử lý ca trực:** Lọc nhanh theo trạng thái, kênh bán, tìm kiếm tức thì bằng phím `/`; duyệt đơn chờ chỉ trong vài thao tác, không cần rời khỏi màn hình hiện tại.
- **Ngôn ngữ biên lai giấy nhiệt 80mm nhất quán:** Mọi hóa đơn đều có thể mở dưới dạng phiếu thanh toán `80mm` kèm tem dấu trạng thái trực quan, nhất quán trên desktop và mobile.
- **Tối giản nhiễu, giữ độ tương phản cao:** Nền tối `#090C10`, viền nét đứt `1.5px dashed`, cạnh nhấn `4px solid` giúp nhận diện nhanh trạng thái xử lý mà không làm rối mắt.
- **Thích ứng liền mạch Desktop & Mobile:** Sidebar thu gọn/mở rộng linh hoạt trên desktop; trên mobile chuyển sang thẻ đối tượng + Bottom Sheet + Bottom Nav.
- **Một thiết kế hệ thống áp dụng toàn bộ Admin:** Token, component và layout chung (`tokens.css`, `receipt-base.css`, `style.css`) dùng cho mọi màn hình (Đơn hàng, Sản phẩm, Kho hàng, Khuyến mãi, Báo cáo), không viết lại CSS riêng từng màn hình.

## 4. Success metric
- Duyệt đơn `Chờ duyệt` trong vài giây, không cần rời khỏi màn hình quản lý đơn.
- Tìm đúng mã `#DM`, khách hàng hoặc sản phẩm ngay lập tức bằng thanh tìm kiếm hoặc phím `/`.
- Mở xem trạng thái bill và in biên lai `80mm` chính xác, không lỗi bố cục trên cả desktop và mobile.
- Quản lý sản phẩm, kho hàng và khuyến mãi qua các màn hình Admin cùng thiết kế hệ thống, không bị lệch style.

## 5. Out of scope
- Không xử lý thanh toán cổng ngân hàng/ví điện tử thật hay tích hợp phần cứng máy in nhiệt vật lý trực tiếp từ trình duyệt.
- Không quản lý nhân sự đa chi nhánh, cấu hình máy chủ hoặc phân quyền hệ thống cấp cao trong giao diện Admin cơ bản.
- Không thay thế các phân hệ chuyên sâu (Sản phẩm, Khuyến mãi, Báo cáo) — chúng có màn hình riêng nhưng dùng chung thiết kế hệ thống.
