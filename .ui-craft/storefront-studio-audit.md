# Rà soát đồng bộ Studio Storefront

**Phạm vi:** 10 màn khách hàng. Đã kiểm tra mã nguồn và mở các màn ở desktop 1440 × 900, mobile 390 × 740, với API NestJS và PostgreSQL kiểm thử riêng. Đây là rà soát giao diện và điểm chuyển trang, chưa phải chứng nhận mọi trạng thái nghiệp vụ. Admin không nằm trong đợt này.

| Màn | Trạng thái hiện tại | Việc cần làm để đồng bộ |
|---|---|---|
| `/` | Studio, homepage riêng | Duy trì lối vào món có sẵn và đặt nhóm; mục tiêu giao không phải thời gian giao trực tiếp. |
| `/products` | Studio, Gallery V14 | Giữ nguyên ảnh API, tên gọn, bộ lọc, lịch sử điều hướng. |
| `/product` | Header, bố cục và thanh mua cũ | Áp dụng khung ảnh Studio và điều hướng chung; giữ giá, tồn kho, thông tin dinh dưỡng, nút mua và quay lại bộ lọc. |
| `/cart` | Header và thành phần mua hàng cũ | Chuẩn hóa thẻ món, số lượng, tổng tiền, nút thanh toán và lối vào đặt nhóm. |
| `/checkout` | Form và thanh hành động cũ | Chuẩn hóa nhãn, lỗi nhập liệu, phần tổng kết và chừa khoảng cho thanh mobile cố định. |
| `/login` | Form nhận diện cũ | Áp dụng Studio mà vẫn giữ đăng nhập và đường dẫn quay lại. |
| `/group-order/:code` | Giao diện đặt nhóm cũ | Làm rõ vai trò chủ nhóm và thành viên, trạng thái chốt, kết nối realtime. |
| `/deals` | Banner, thẻ ưu đãi cũ | Đồng bộ thẻ ưu đãi, voucher và trạng thái không có ưu đãi. |
| `/account` | Điều hướng tài khoản cũ | Đồng bộ hồ sơ, địa chỉ, menu mobile và trạng thái lưu/lỗi. |
| `/orders` | Điều hướng và thẻ đơn cũ | Đồng bộ lịch sử, trạng thái rỗng, tiến trình và hiển thị trên điện thoại. |

**Thứ tự ưu tiên:** Chi tiết → Giỏ → Đăng nhập/Thanh toán → Đặt nhóm → Ưu đãi/Tài khoản/Đơn hàng. Trước khi đổi thanh điều hướng dùng chung, kiểm tra mục đang chọn và khoảng chừa cho nút mua/đặt đơn trên mobile; không bật Studio hàng loạt.
