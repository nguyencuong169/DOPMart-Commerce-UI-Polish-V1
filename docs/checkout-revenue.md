# Checkout, voucher và doanh thu DOP Mart

## Checkout cá nhân và nhóm

Cả Storefront và V43 lấy giá từ API Nest. Báo giá trả về `expectedTotal` tương ứng với trường `total`, kèm `reviewToken` đại diện cho các dòng, quy cách, đơn giá và ưu đãi đã xem. Khi gọi checkout, UI gửi `expectedTotal` và `reviewToken` kèm khóa chống tạo trùng. Với khách gọi API cũ, lần tạo đơn đầu tiên bắt buộc có `expectedTotal`; nếu có `reviewToken`, token cũng phải khớp. Nếu giỏ/giá/ưu đãi thay đổi, API trả 409 và không tạo đơn hay giữ tồn. Giao diện lấy tổng mới, người dùng phải xác nhận lại. Gửi lại khóa của đơn đã tạo trả về đúng đơn cũ.

Phí giao nội bộ là 0đ. Voucher giảm 0đ không được áp dụng và không bị tính lượt. Admin không bật được mã vận chuyển mới; dữ liệu mã cũ và snapshot trên đơn vẫn được giữ. Lượt dùng là số đơn có giảm thực tế và chưa bị hủy. Hủy đơn trả lại lượt, nếu có; đơn đã giao vẫn tính lượt.

## Giữ tồn đơn đặt nhanh chưa được xác nhận

Đơn khách chưa đăng nhập dùng mã phiên ngẫu nhiên chống tạo trùng, không dùng số điện thoại tự khai làm danh tính. Mặc định chỉ tiếp nhận tối đa 40 đơn khách chờ xác nhận, 1.000 đơn vị tồn kho cơ sở đang giữ bởi các đơn đó và 600 đơn vị cơ sở mỗi đơn mới. Các cấu hình `GUEST_MAX_PENDING_ORDERS`, `GUEST_MAX_PENDING_BASE_UNITS`, `GUEST_MAX_ORDER_BASE_UNITS` điều chỉnh các giới hạn. Đơn đã tạo vẫn trả về đúng đơn cũ khi gửi lại mã, kể cả khi hết hạn mức.

`GUEST_PENDING_EXPIRY_MINUTES` mặc định **60** phút tính từ thời điểm tạo đơn; `0` tắt tự hết hạn, tối đa 10.080 phút. Worker API quét mỗi phút, tối đa 40 ứng viên mỗi lượt (lần đầu khoảng một giây sau khởi động). Chỉ đơn đặt nhanh DOP còn `pending`, không có phần giao của gian hàng hay nhóm, mới được tự hủy. Đơn đã xác nhận / đang giao / hoàn thành, và đơn cá nhân đăng nhập, vẫn theo nghiệp vụ cũ; đơn xác nhận chưa lấy hàng chỉ do staff thao tác. Tự hủy và trả đúng tồn cơ sở, quota combo, hoàn trả nếu có, nhật ký hệ thống, thông báo staff và làm mới dashboard nằm trong cùng transaction. Nếu không đối chiếu được tồn/quota thì toàn bộ thao tác hoàn tác, hiển thị cảnh báo cần staff rà soát. Nếu xác nhận đồng thời với hết hạn thì một chuyển trạng thái thắng; không hủy nhầm đơn đã được xác nhận, không trả tồn hai lần. Đơn hết hạn không ghi nhận doanh thu.

Phiếu khách đang mở kiểm tra trạng thái mỗi phút nếu trang đang hiển thị, hoặc khi khách yêu cầu; sử dụng khóa riêng trong request body, không dùng mã đơn công khai để truy cập đơn của người khác. Nếu server trả hủy, phiếu không hiển thị COD phải thu và hướng dẫn chọn lại sản phẩm. Khóa chỉ lưu trong phiên tab đang xem; các tab/thiết bị khác không tự theo dõi được phiếu khách. Khi khách rời phiếu, khóa bị xóa khỏi phiên.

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
