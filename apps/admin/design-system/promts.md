Hãy đóng vai Senior Frontend Architect (Vue 3 + TypeScript + Design System). Đọc kỹ tài liệu Design System (.md) và file HTML mẫu được cung cấp, sau đó cập nhật vào codebase hiện tại theo các yêu cầu bắt buộc dưới đây:

1. Nguồn tham chiếu bắt buộc

Design System (.md): Bám sát toàn bộ tokens màu sắc, viền biên lai (receipt-ticket / 3 cạnh viền nét đứt), thang chữ (Be Vietnam Pro + JetBrains Mono + tabular-nums), quy tắc điều hướng dùng chung và hành vi responsive.

HTML mẫu: Đối chiếu cấu trúc bố cục, luồng tương tác, các trạng thái hiển thị, drawer/sidebar navigation và logic tự động co giãn / fit chiều cao (nếu có ở màn hình sản phẩm & kho hàng).

2. Kiến trúc Vue 3 + TypeScript & Common Components dùng chung cho mọi trang Admin

Chuyển đổi màn hình sang Vue 3 (<script setup lang="ts">) + TypeScript, định nghĩa rõ interface / type cho dữ liệu, props, emits và trạng thái.

Tách các thành phần common vào thư mục dùng chung (ví dụ: src/components/common/ hoặc src/layouts/) để bắt buộc sử dụng chung ở TẤT CẢ các trang Admin (Tổng quan, Sản phẩm & Kho hàng, Đơn hàng, Khách hàng, Báo cáo, ...):

Admin Shell / Layout chung: Sidebar + Auto-Rail + Mobile Drawer / Backdrop + nút đóng ✕ + phím Esc + Topbar tìm kiếm nhanh (/).

Common UI Components: Thẻ biên lai/thẻ thông tin (.receipt-ticket), KPI card, combobox/chip/nút chuẩn, modal/drawer/toast, và thanh phân trang/fit chiều cao (nếu áp dụng).

Không nhân bản code layout hay style riêng lẻ cho từng trang khi đã có component common.

3. Ghi đè CSS cũ (Override Legacy CSS)

Ghi đè toàn bộ CSS cũ của dự án bằng hệ thống token và style mới theo file Design System (.md) và HTML mẫu (sử dụng CSS variables/tokens, import vào entry hoặc layout gốc để override triệt để style cũ, tránh xung đột nền sáng/tối, font, border, spacing và z-index).

Đảm bảo tương thích trên Desktop, Tablet và Mobile (không tràn ngang overflow-x, hỗ trợ phím tắt / và Esc).

4. Định dạng đầu ra mong muốn

Tóm tắt kiến trúc thư mục & danh sách common components dùng chung cho toàn bộ trang Admin.

Liệt kê các file CSS cũ đã ghi đè / cập nhật.

Code hoàn chỉnh, sạch, typed đầy đủ cho các common components, trang đích và cách gắn vào Router / Layout Admin chung.
