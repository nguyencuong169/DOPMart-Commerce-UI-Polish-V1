# DOP Mart · Quy tắc khi sửa giao diện

- Trang mới dùng Vue 3, script setup và TypeScript. Đặt trang trong src/pages, đăng ký route trong src/storefront/routes.ts và nối luồng mở, tải lại, quay lại trong controller. Tránh thêm chuỗi HTML vào controller.js.
- Dùng ContentPageTemplate cho trang nội dung và tài khoản, ProductDetailTemplate cho chi tiết món hoặc combo, DrawerPanel cho bảng trượt. Nếu bố cục mới lặp ở hai màn hình, tách template dùng chung.
- Tái sử dụng src/components/common, AppIcon, IconSprite, ProductCard và ItemPhoto. Kiểm tra các nơi đang dùng trước khi đổi props, sự kiện hoặc kiểu hiển thị.
- Dùng ValidatedForm và quy tắc trong src/forms/validation.ts. Hiện lỗi tại trường, đưa focus về lỗi đầu tiên, giữ dữ liệu đã nhập. Kiểm tra lại giá, tồn kho và quyền trên server khi nối API.
- Dùng màu nền, font Be, khoảng cách và trạng thái focus trong src/storefront.css. Menu chính desktop đặt icon trên nhãn. Menu phụ dùng icon có tên truy cập và title, trạng thái chọn rõ ràng. Danh mục mobile xếp dọc giữa mép trái, chuyển xuống đáy khi màn hình thấp. Giữ icon, nhãn và tính cả vùng an toàn. Vùng chạm tối thiểu 44 px.
- Ưu tiên ảnh sản phẩm, giữ tỷ lệ, tên đủ, giá thẳng hàng và badge tách ảnh. Dùng money hoặc compactMoney từ domain/format. Tôn trọng prefers-reduced-motion.
- Giữ dữ liệu và nghiệp vụ trong domain. Khi thêm API, tách truy cập mạng khỏi component. Xử lý tải, rỗng, lỗi, thử lại và tránh gửi đơn trùng.
- Trước bàn giao chạy npm test và npm run build. Kiểm tra 320×568, 390×844 và 1440×900, keyboard, Back, liên kết trực tiếp và luồng ảnh hưởng. Ghi rõ phần chưa kiểm chứng.

Sàn diễn sản phẩm dùng v36 làm mốc hình ảnh và chuyển động. Giữ nguyên thời lượng, đường cong GSAP, SVG viết tay và cách chia bộ sưu tập. Ở màn ngang thấp, kiểm tra điểm chạm của liên kết xem tất cả bên dưới header. Back đi từ nhận hàng về giỏ rồi về trang vừa xem. Không đưa thông tin nhận hàng vào URL.
