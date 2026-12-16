# Checkout, voucher và doanh thu DOP Mart

## Checkout cá nhân và nhóm

Cả Storefront và V43 lấy giá từ API Nest. Báo giá trả về `expectedTotal` tương ứng với trường `total`, kèm `reviewToken` đại diện cho các dòng, quy cách, đơn giá và ưu đãi đã xem. Khi gọi checkout, UI gửi `expectedTotal` và `reviewToken` kèm khóa chống tạo trùng. Với khách gọi API cũ, lần tạo đơn đầu tiên bắt buộc có `expectedTotal`; nếu có `reviewToken`, token cũng phải khớp. Nếu giỏ/giá/ưu đãi thay đổi, API trả 409 và không tạo đơn hay giữ tồn. Giao diện lấy tổng mới, người dùng phải xác nhận lại. Gửi lại khóa của đơn đã tạo trả về đúng đơn cũ.

Phí giao nội bộ là 0đ. Voucher giảm 0đ không được áp dụng và không bị tính lượt. Admin không bật được mã vận chuyển mới; dữ liệu mã cũ và snapshot trên đơn vẫn được giữ. Lượt dùng là số đơn có giảm thực tế và chưa bị hủy. Hủy đơn trả lại lượt, nếu có; đơn đã giao vẫn tính lượt.

## Đối chiếu số liệu trong Admin

- Kỳ và biểu đồ dùng **Asia/Ho_Chi_Minh**; từ đầu kỳ (bao gồm) đến đầu ngày tiếp theo (không bao gồm). Biểu đồ luôn trình bày 7 ngày và ghi rõ kỳ này.
- Chỉ đơn giao hoàn tất đóng góp doanh thu; dùng ngày hoàn thành, hoặc ngày tạo có đánh dấu thay thế cho đơn lịch sử thiếu ngày hoàn thành. Số đơn phát sinh và số đơn hoàn thành là hai chỉ số riêng.
- Doanh thu thuần tiền hàng = tiền hàng trước voucher − giảm tiền hàng. Phí giao thu = phí giao − giảm phí giao, tách riêng với tiền hàng. Lãi gộp sau voucher = doanh thu thuần tiền hàng − giá vốn chụp lúc bán. Thiếu giá vốn thì không hiển thị 0đ thay thế.
- Nút doanh thu chuyển đến báo cáo cùng kỳ; danh sách phân trang và CSV doanh thu sử dụng tập đơn đã hoàn thành của kỳ. CSV tồn kho là tệp riêng. Đây là doanh thu ghi nhận khi giao hàng, không thay cho sổ đối soát tiền COD thực thu.

## Kiểm thử

Dùng PostgreSQL riêng cho QA, có tên `dop_parity_qa_<số>_<số>` và chạy các ứng dụng trên loopback. Các kịch bản bên dưới tạo đơn thử; không bao giờ trỏ chúng vào DB của cửa hàng:

- `DOP_REVENUE_QA_FIXTURE=1 python qa/checkout-review.py`: đổi mã giữa báo giá và checkout trên cả hai UI; kiểm tra 409, không có đơn, xác nhận lại, và một đơn duy nhất sau khi gửi lại.
- `DOP_REVENUE_QA_FIXTURE=1 python qa/revenue-polish.py`: vòng đời COD, voucher và quota, giá vốn, biên nửa đêm VN/UTC, biểu đồ, báo cáo, phân trang, CSV và phí giao của đơn lịch sử.
- `QA_DISPOSABLE_DB=yes node qa/acceptance.mjs`: kiểm tra chung luồng API, quyền, voucher, combo, đồng thời và tồn kho.
- `npm run build -w @dopmart/api && node --test apps/api/tests/financial-report.contract.integration.mjs`: test hợp đồng controller báo cáo.
