# Đồng bộ Studio Storefront

**Phạm vi:** 10 màn của khách hàng. Homepage và Gallery giữ bố cục đã duyệt; tám màn còn lại dùng nhận diện Studio. Admin không nằm trong bản này.

| Màn | UI Studio | Luồng giữ nguyên |
|---|---|---|
| `/` | Homepage biên tập riêng | Món có sẵn, ưu đãi, đặt nhóm. |
| `/products` | Gallery V14 | Ảnh API, tên gọn, bộ lọc, lịch sử điều hướng. |
| `/product` | Sân khấu một viewport lấy màu từ packshot thật. Mô tả, quy cách, dinh dưỡng và đánh giá sau icon ⓘ, rê chuột hoặc bấm/mở từ bàn phím. | Zoom, tab thông tin/đánh giá, số lượng, giỏ, mua ngay, yêu thích, combo. |
| `/cart` | Full bleed một viewport; ảnh nổi trên nền, cuộn nội dung trong app, thanh tổng tiền riêng | Chọn dòng, đổi số lượng, xóa, mã đã lưu, mua kèm, tạo nhóm, thanh toán. |
| `/checkout` | Full bleed không panel trắng; form chia bằng đường mảnh, dock tổng tiền luôn trong viewport | Địa chỉ, validation, kiểm tra voucher và đặt COD. |
| `/login` | Khung brand Studio ở desktop và mobile | Đăng nhập, đăng ký, hiện mật khẩu, lỗi, điều hướng sau đăng nhập. |
| `/group-order/:code` | Khối trạng thái, link mời, thẻ các thành viên và nút số lượng | Tham gia, thêm món, gia hạn, chốt phần, đồng bộ, chủ nhóm đặt đơn COD. |
| `/deals` | Hero navy giữ artwork, thẻ voucher và danh mục đồng bộ | Chọn danh mục, xem combo, lưu hoặc dùng voucher hiện có. |
| `/account` | Tiêu đề, thẻ chào và menu tài khoản | Hồ sơ, địa chỉ, yêu thích, voucher, đăng xuất. |
| `/orders` | Tiêu đề Studio, phân cấp bộ lọc, lịch sử và trạng thái rỗng | Tìm, lọc, theo dõi, xem chi tiết, mua lại. |

Tất cả route dùng chung header, menu, tìm kiếm gợi ý, wordmark và dock Studio. Đã bỏ hai lớp CSS/header cũ khỏi khung layout đang chạy. Riêng chi tiết lấy một mẫu canvas nhỏ từ ảnh thật để chọn token màu nền, không ghi ảnh hay DB; nếu không đọc được ảnh, giữ nền Studio. Thanh mua, bàn phím mobile, router, store, API và cơ sở dữ liệu giữ nguyên.

**Phạm vi xác minh:** 8 màn ở 320, 390, 768, 1440 px với API NestJS và dữ liệu PostgreSQL kiểm thử riêng. Kiểm tra không tràn ngang ở trạng thái đã mở và thanh mua không đè lên dock. Các test `navigation.spec.ts` và `studio-interior.spec.ts` kiểm tra route, lối đặt nhóm, tiến trình và tìm kiếm.

**Tồn tại trước bản UI:** Khách chưa đăng nhập mở link mời vào nhóm sẽ về Tài khoản sau khi đăng nhập thay vì trở lại phòng. Không sửa logic trong bản polish này.

**Viewport giao dịch:** Thanh mua nằm dưới vùng cuộn trong khung app, không đè lên nội dung. Mobile giấu dock khi bàn phím ảo mở; không phụ thuộc vào chiều dài danh sách.
