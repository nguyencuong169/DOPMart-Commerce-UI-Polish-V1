# Đối chiếu đặt hàng nhóm: Storefront và V43

Luồng cửa hàng tại `apps/storefront` là chuẩn tham chiếu; V43 giữ giao diện drawer, bộ nhận diện và URL hash riêng. Hai giao diện dùng cùng Commerce API, không sao chép kho, quy tắc giá hay phân quyền. Chế độ `?demo=1` vẫn mô phỏng, không dùng để đánh giá luồng thật.

| Trường hợp | Kết quả cần giống nhau |
| --- | --- |
| Tạo phòng và link mời | Chọn thời gian 15/30/60 phút; cùng một mã phòng dùng được trong cả hai ô nhập link. Chưa đăng nhập thì quay về đúng phòng sau đăng nhập. Chỉ thành viên thấy giỏ; trưởng nhóm được gia hạn 30 phút. |
| Đang chọn và hết giờ | Bắt đầu ở ô “Chọn sản phẩm”, không tự chọn món. Picker dùng quy cách mặc định và chỉ hiển thị khi đủ tồn cho quy cách đó. Danh mục V43 vẫn bán hộp/lon lẻ nếu đủ tồn lẻ, và chi tiết cho chọn thêm lốc/thùng. |
| Cập nhật giỏ | Chỉ sửa phần của mình khi nhóm mở và chưa chốt. Gửi chính xác SKU, quy cách và số lượng cũ; lỗi được báo và tải lại số liệu server. Giỏ cá nhân vẫn riêng. |
| Chốt | Xác nhận ngay trên màn hình; quay lại không sửa dữ liệu. Không chốt giỏ nhóm trống. Khi mọi người chốt thì khóa giỏ. |
| Nhận hàng → Thanh toán | Trưởng nhóm vào thẳng Nhận hàng, kiểm tra tổng tiền, rồi xác nhận COD. Thành viên chỉ thấy trạng thái. Mã ưu đãi áp ở bước báo giá; đổi tiền phải xác nhận lại. Lần gửi chưa rõ kết quả không đổi nội dung khi thử lại. Desktop hiển thị giỏ bên trái, bước hiện tại bên phải; mobile thu gọn giỏ ở bước nhận hàng và thanh toán. |
| Theo dõi và lịch sử | API là nguồn trạng thái; SSE có đồng bộ định kỳ khi mất kết nối. Khi giao xong hoặc hủy, phòng không còn là nhóm đang hoạt động. Chỉ trưởng nhóm có đơn trong lịch sử; thành viên thấy trạng thái đơn chung trong phòng. |

Chạy `DOP_GROUP_PARITY_FIXTURE=1 python qa/v43-group-parity.py` trên API Nest cổng 3000 và hai giao diện cổng 5173/5175, cùng một PostgreSQL **dùng riêng cho QA**. Cần Playwright/Chromium, `CHROME` và tài khoản staff thử (`DOP_QA_STAFF_EMAIL`, `DOP_QA_STAFF_PASSWORD`). Bài kiểm thử thay đổi tồn SKU sữa thử, tạo khách hàng và đơn COD trên fixture, không được chạy trên DB cửa hàng. Hai phòng đổi vai trưởng nhóm qua từng giao diện; kiểm tra cả mốc 3 hộp (ẩn lốc khỏi picker nhưng còn bán lẻ) và 4 hộp (đúng lốc 4 và giá), hoàn tất đơn duy nhất, xác nhận tồn và quyền xem lịch sử. Chạy thêm `qa/v43-native-group.py` (mã giảm giá/báo giá cũ, thêm qua danh mục) và `qa/group-order-realtime.py` (ba phiên và cập nhật trạng thái). Không cần migration mới cho thay đổi giao diện này ngoài schema mà bản master đã yêu cầu.

## Realtime trong V43 và bố cục biểu mẫu

- Khi thành viên đang ở danh mục trong chế độ mua nhóm, số món trên giỏ cũng theo sự kiện SSE của cùng phòng. Vào phòng, chuyển chế độ hoặc đăng xuất thì dừng luồng không còn dùng. Khi SSE gián đoạn, tải lại theo chu kỳ; trạng thái và quyền vẫn lấy từ API.
- Cập nhật từ thành viên khác không thay ô đang chọn, không kéo giỏ lên đầu. Các bước nhận hàng và thanh toán có vùng cuộn riêng, nút xác nhận không nằm đè lên biểu mẫu; mục tiền và nút xếp dọc ở màn hẹp, cạnh nhau trên desktop. Lỗi báo giá hiện ngay trong biểu mẫu.
- Chạy `DOP_GROUP_PARITY_FIXTURE=1 python qa/v43-group-realtime-layout.py` trên fixture riêng để thử ba phiên V43 (trưởng nhóm và hai phiên của thành viên). Bài thử kéo dài chu kỳ poll để xác minh cập nhật qua SSE, kiểm tra focus và bố cục tại 320/375/390/768/844/1440 px; dừng trước khi xác nhận đơn. Dùng bài native đầy đủ để kiểm thử luồng COD và mất SSE.

## Trang checkout nhóm V43

Giỏ nhóm vẫn mở trong panel. Khi giỏ đã chốt, chỉ trưởng nhóm thấy **Đến nhận hàng**. Nút này mở trang toàn màn hình (main landmark riêng); desktop xem giỏ nhóm bên trái, mobile xem form trước và mở chi tiết giỏ khi cần. Hai bước ở `/#dat-nhom/<mã phòng>/nhan-hang` và `/#dat-nhom/<mã phòng>/thanh-toan`. URL không chứa thông tin cá nhân hoặc báo giá. Luồng cá nhân vẫn dùng URL và giao diện cũ.

Truy cập trực tiếp hoặc tải lại luôn đọc lại phòng qua API. Nếu tải lại bước Thanh toán, phải nhập lại thông tin nhận hàng và lấy báo giá mới; không tự tạo đơn. Nút **Sửa thông tin nhận hàng** trở về bước trước trong cùng phiên và giữ nội dung vừa nhập. Browser Back về giỏ nhóm một lần; thanh toán xong cũng về đúng phòng. Mở URL checkout của trưởng nhóm bằng tài khoản thành viên chỉ mở phòng đã khóa. Bài `qa/v43-group-realtime-layout.py` giữ một giỏ cá nhân có sản phẩm khác trong lúc thử các đường dẫn trên để bắt nhầm luồng. Không thay schema, không yêu cầu reset DB.
