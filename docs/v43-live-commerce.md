# V43: API thật trên cổng 5175

Mặc định V43 giữ trang chủ, showroom, chi tiết và tìm kiếm. Các màn tác vụ chạy bản storefront dùng chung tại `/live/`, dùng cùng origin và API. Không cần dịch vụ Vite cổng 5173. Không thay schema, tồn kho hoặc thanh toán. Mục chọn lốc/thùng trong chi tiết chỉ hỗ trợ giỏ cá nhân; phòng nhóm hiện dùng quy cách cơ sở của từng sản phẩm.

- **Cách chạy với database đã cấu hình:** từ thư mục gốc chạy `npm run dev:api`, terminal khác chạy `npm run dev:v43`. Lần đầu cần cài phụ thuộc ở root và V43. Không chạy `db:setup` trên database đang có dữ liệu.
- **Bản tĩnh:** `npm run build:v43` tạo `prototypes/storefront-v43/dist`. Phục vụ file trước, rồi rewrite các đường dẫn trình duyệt `/live/*` về `/live/index.html`; giữ riêng `/api` và `/uploads`. Nếu dùng URL API tuyệt đối, đặt `VITE_V43_API_BASE_URL` lúc build và cấu hình CORS cho origin của V43. Không đặt database credentials ở frontend.
- **Mô phỏng:** chỉ chạy chủ động qua `?demo=1`. Không nhập tài khoản thật vào demo. Rao vặt và gian hàng liên kết chưa có API.
- **Kiểm thử:** chạy `qa/v43-live-commerce.py` với Chromium, API Nest và PostgreSQL dùng riêng cho QA; kiểm thử nhóm bằng `GROUP_QA_FRONT=http://127.0.0.1:5175 GROUP_QA_PREFIX=/live python qa/group-order-realtime.py`. Chạy hai bài ở fixture riêng (API giới hạn đăng nhập theo IP). Không dùng DB làm việc/production để chạy các bài ghi dữ liệu. Kiểm thử live lưu đúng mã sản phẩm/quy cách, tài khoản thật của fixture, đơn COD trong lịch sử, route nhóm và chế độ demo riêng; bài nhóm kiểm tra ba trình duyệt đồng bộ món, chốt phần, trưởng nhóm đặt, cập nhật trạng thái và lưu lịch sử.
- Chưa xác nhận hạ tầng triển khai. Trước khi cho đồng nghiệp dùng thật, kiểm tra cấu hình reverse proxy, luồng SSE qua proxy và cách áp dụng giới hạn đăng nhập ở origin triển khai; không giảm hoặc tắt bảo vệ đăng nhập để chạy smoke test.

## Kiểm thử dữ liệu tài khoản và ưu đãi

- Tài khoản, hồ sơ (họ tên, điện thoại), sổ địa chỉ, đơn hàng và ví voucher đã lưu dùng PostgreSQL qua API. Email là định danh đăng nhập, không sửa trong hồ sơ. Trạng thái đơn do Admin cập nhật theo luồng hiện hành.
- V43 lọc/tìm trên danh mục thật lấy từ API, gồm cả mô tả combo để tìm theo nhu cầu; không ghi lịch sử tìm kiếm lên DB. Combo dùng ID, giá, thành phần và tồn kho từ API. Trang voucher đọc khuyến mãi và kiểm tra mã thực ở checkout.
- Với database đã có dữ liệu, áp dụng `npm run db:update:voucher-wallet`. Không reset database. Xem [hướng dẫn cập nhật](database-workflow.md#cập-nhật-ví-voucher-trên-database-đang-dùng).
- `qa/v43-db-coverage.py` kiểm tra đăng ký, đăng nhập ở trình duyệt khác, hồ sơ và địa chỉ sau tải lại, tìm/thêm combo, mã lưu theo tài khoản, đơn COD có mã và cập nhật trạng thái Admin. Chỉ chạy trên fixture riêng với PostgreSQL và tài khoản staff thử.
- Quote/checkout giữ nguyên tiền tố `combo:` của mã combo, không cắt thành mã SKU lẻ. Phần tính giá, voucher và tồn kho vẫn do server quyết định.
