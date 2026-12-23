# Thẻ trả trước DOP Mart

## Phạm vi mở đầu

- Thẻ trả trước không phải mã khuyến mãi một lần. Gói minh họa: mệnh giá 200.000đ/giá bán 190.000đ, 300.000đ/280.000đ. Gói, giá mua và mệnh giá đã chốt được lưu trên từng yêu cầu mua; sửa hoặc ngừng bán gói không đổi các thẻ đã bán.
- Mua cho mình hoặc gửi tặng. Tạo yêu cầu chưa thu tiền. Khách đem mã yêu cầu đến quầy; Super Admin/Store Manager kiểm tra khoản đã nhận và nhập mã đối soát duy nhất trước khi cấp thẻ. Chưa tích hợp cổng thanh toán hoặc tự xác nhận chuyển khoản.
- Thẻ tặng chỉ thuộc một tài khoản sau khi xác nhận nhận. Chủ thẻ có thể dùng nhiều lần, xem số dư và nhật ký. Số dư 0 chuyển “Đã dùng hết”; khoản hoàn hợp lệ có thể kích hoạt lại. Bản đầu không rút tiền, chuyển số dư, mua thẻ bằng số dư hoặc áp dụng cho đơn nhóm.
- Thanh toán đơn cá nhân: tính ưu đãi như trước, sau đó trừ tối đa phần giá hàng **DOP Mart** sau khuyến mãi, không trừ tiền của gian hàng liên kết. Nếu có nhiều thẻ, ưu tiên thẻ phát hành sớm hơn. Người mua có thể bỏ chọn; nếu dùng hết tiền phải trả thì không thu COD. Không tạo thêm luồng thanh toán hay yêu cầu chuyển giao diện.

## Dữ liệu và đối soát

- Nếu client gửi `usePrepaid`, quote trả thêm `prepaid: { balance, eligible, applied, remaining }` và `amountDue`. `total` là giá trị đơn sau mã khuyến mãi, trước phần trả trước; không ghi nhận phần thẻ như giảm giá. Checkout đối chiếu `expectedTotal`, `expectedPrepaidAmount`, `expectedAmountDue` và `reviewToken` rồi mới ghi dữ liệu. Client cũ không gửi `usePrepaid` giữ cách làm cũ.
- Ghi đơn, trừ số dư, ghi ledger và giữ tồn trong cùng transaction. Một lần gửi lại với cùng checkout key không thể trừ hai lần. Đơn bị hủy hợp lệ thì trả chính xác số đã trừ về từng thẻ; chỉ hủy phía gian hàng không hoàn phần DOP Mart. Đơn được hủy phần DOP vẫn có thể còn COD cho phần gian hàng đang hoạt động. Biên lai Admin hiện số phải thu cho phần DOP, không thu lại tiền đã trả bằng thẻ.
- Sổ thẻ tách tiền thực thu lúc bán, mệnh giá đã cấp và số dư chưa dùng; không cộng tiền bán thẻ vào doanh thu bán hàng hiện tại. Không chỉnh trực tiếp số dư. Nếu mất phản hồi khi đối soát, Admin tải lại đúng yêu cầu để kiểm tra, không tự gửi lệnh cấp thẻ lần hai. Phạm vi hoàn hiện tại là thao tác hủy đơn theo luồng có sẵn; không thêm quy trình trả hàng sau giao/hoàn giao dịch mua thẻ.

## Cài đặt an toàn

- Demo PostgreSQL riêng, trống hoặc đã xác nhận là demo: dùng `npm run db:setup` như hiện tại. Hai gói mẫu được seed ở phần `PREPAID_CARD_DEMO_DML`; không seed số dư khách.
- Với DB đang vận hành: sao lưu và diễn tập trên bản sao trước. Chỉ áp dụng **một lần**, trong transaction, các câu SQL giữa `BEGIN PREPAID_CARD_ADDITIVE_DDL` và `END PREPAID_CARD_ADDITIVE_DDL` của `apps/api/prisma/ddl.sql`. Kiểm tra schema rồi mới build/deploy API và các UI cùng bản. **Không chạy db:setup hoặc toàn bộ DDL/DML trên DB đang vận hành.** Tạo hai gói thật qua trang quản trị sau khi chốt điều khoản và quy trình đối soát; seed demo không phải bước bắt buộc trên DB thật.
- Duy trì `PREPAID_CLAIM_SECRET` đủ dài và đồng nhất giữa các bản chạy API (nếu không đặt, dùng `JWT_SECRET`). Không đưa mã/link nhận lên nhật ký. Nếu đổi secret, người mua có thể mở lại link mới của thẻ tặng chưa nhận.


## Kiểm thử

- Fixture PostgreSQL thật, cô lập: xác nhận tiền theo mã duy nhất, phát hành/nhận thẻ đồng thời, giỏ hỗn hợp với hai mã ưu đãi, tắt dùng thẻ, sai tổng dự kiến, gửi lại cùng key, hai đơn tranh chấp cùng số dư, hoàn do hủy phần DOP.
- Chromium V1/V3/V43 nối API và PostgreSQL thử nghiệm: nhận thẻ, bật/tắt số dư, đặt đơn thật trên DB thử; trường hợp DOP được trả hết và trường hợp còn COD cho gian hàng. Fixture UI riêng kiểm tra giữ mã khi đăng ký, đối soát và biên lai Admin.
- Diễn tập riêng DDL bổ sung trên DB thử có đơn tạo bằng schema trước thay đổi: đơn và tổng tiền cũ giữ nguyên, trường trả trước mặc định 0.
