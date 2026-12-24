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

- Demo PostgreSQL riêng, trống hoặc đã xác nhận là demo: dùng `npm run db:setup` như hiện tại. Năm gói 100.000đ, 200.000đ, 300.000đ, 500.000đ và 1.000.000đ được seed ở phần `PREPAID_CARD_DEMO_DML`; không seed số dư khách.
- Với DB đang vận hành: sao lưu và diễn tập trên bản sao trước. Chỉ áp dụng **một lần**, trong transaction, các câu SQL giữa `BEGIN PREPAID_CARD_ADDITIVE_DDL` và `END PREPAID_CARD_ADDITIVE_DDL` của `apps/api/prisma/ddl.sql`. Kiểm tra schema rồi mới build/deploy API và các UI cùng bản. **Không chạy db:setup hoặc toàn bộ DDL/DML trên DB đang vận hành.** Tạo hoặc kích hoạt các gói thật qua trang quản trị sau khi chốt điều khoản và quy trình đối soát; seed demo không phải bước bắt buộc trên DB thật.
- Duy trì `PREPAID_CLAIM_SECRET` đủ dài và đồng nhất giữa các bản chạy API (nếu không đặt, dùng `JWT_SECRET`). Không đưa mã/link nhận lên nhật ký. Nếu đổi secret, người mua có thể mở lại link mới của thẻ tặng chưa nhận.


## Kiểm thử

- Fixture PostgreSQL thật, cô lập: xác nhận tiền theo mã duy nhất, phát hành/nhận thẻ đồng thời, giỏ hỗn hợp với hai mã ưu đãi, tắt dùng thẻ, sai tổng dự kiến, gửi lại cùng key, hai đơn tranh chấp cùng số dư, hoàn do hủy phần DOP.
- Chromium V1/V3/V43 nối API và PostgreSQL thử nghiệm: nhận thẻ, bật/tắt số dư, đặt đơn thật trên DB thử; trường hợp DOP được trả hết và trường hợp còn COD cho gian hàng. Fixture UI riêng kiểm tra giữ mã khi đăng ký, đối soát và biên lai Admin.
- Diễn tập riêng DDL bổ sung trên DB thử có đơn tạo bằng schema trước thay đổi: đơn và tổng tiền cũ giữ nguyên, trường trả trước mặc định 0.

## Nâng cấp quản lý thẻ tặng từ 7db632a2

- Dừng các tiến trình ghi khi chuyển phiên bản. Sao lưu, thử trên bản sao trước. Với DB **đã có** bảng thẻ của bản 7db632a2, chạy riêng `apps/api/prisma/prepaid-lifecycle.sql` đúng một lần bằng tài khoản quản lý schema, bật dừng khi có lỗi. Không chạy db:setup hoặc DDL tổng trên DB thật. Với DB mới, dùng quy trình tạo schema hiện hành với ddl.sql đã cập nhật, không chạy thêm migration này.
- Tạo lại Prisma client, build và triển khai API, Admin, Storefront và V43 đồng thời. Không chạy xen kẽ API mới với API cũ. Kiểm tra số dư, tổng ledger và các yêu cầu chờ trước khi mở lại. Khi cần quay lại, dừng ghi, lưu dữ liệu phát sinh và đối soát thủ công trước khi khôi phục đồng bộ code và DB. Không xóa bút toán.
- Yêu cầu mới chờ 24 giờ. Yêu cầu cũ đang chờ có 24 giờ từ lúc migration. Việc ngừng bán không hủy báo giá còn hạn. Khi đọc ví, lập yêu cầu, hủy hoặc xem tổng quan, API cập nhật trạng thái quá hạn. API từ chối xác nhận quá hạn dù chưa có lần đọc mới.
- Tặng theo email chỉ xác định tài khoản đã đăng ký tại thời điểm mua, không gửi email tự động. Người mua tự chuyển liên kết. Không nhập email tức là bất cứ tài khoản nào khác có link đều có thể nhận đầu tiên. Không dùng email chưa xác thực để thay cho kiểm tra danh tính khi xử lý tranh chấp.
- Link mặc định 30 ngày, có thể đặt PREPAID_LINK_DAYS (1–3650) thống nhất trên mọi API. Hạn chỉ áp dụng cho việc nhận, tính lại từ ngày phát hành hoặc lần đổi gần nhất. Link chưa nhận cũ bắt đầu tính từ migration. Thay đổi cấu hình cũng tác động các link đang có. Giữ nguyên secret. Khi link hết hạn hoặc gửi nhầm, dùng Đổi liên kết và gửi lại cho đúng người. Việc đổi link không đổi tài khoản đã chỉ định.
- Super Admin có thể tạm khóa/mở khóa, bắt buộc ghi lý do. Khóa chặn chi và nhận, không chặn hoàn đơn. Sau mở khóa phải chia sẻ lại link nếu chưa nhận. Thẻ đã khóa và chưa từng có DEBIT mới được đảo phát hành. Không tự động hoàn tiền mặt hoặc chuyển khoản. Phải đối chiếu việc trả tiền và lưu chứng từ riêng. Số liệu tổng hợp bán và phát hành loại trừ thẻ đã đảo. Đối soát chênh lệch tổng ledger với tổng số dư, không thay thế đối soát từng thẻ và tiền ngân hàng.
- Thông báo trong ứng dụng khi phát hành, nhận quà (báo cho người tặng), khóa, mở khóa và đảo phát hành. Không đưa mã nhận vào thông báo. Không có tác vụ gửi nhắc hết hạn, báo cáo theo kỳ, phê duyệt hai người hay trả hàng sau giao.

### Nạp gói thẻ và đối soát sau triển khai

- DDL khởi tạo chung ở apps/api/prisma/ddl.sql. Local dùng dml.sql và production mới dùng dml.production.sql; cả hai có năm gói đang mở bán. Không cấp thẻ hoặc tạo số dư từ dữ liệu khởi tạo.
- Với DB đang có bảng thẻ cũ, tạm dừng ghi và sao lưu trước khi chạy prepaid-lifecycle.sql một lần. Nếu schema đã nâng cấp, bỏ qua migration. Khi cần nạp gói còn thiếu, chỉ chạy phần BEGIN PREPAID_CARD_DEMO_DML đến END PREPAID_CARD_DEMO_DML trên local hoặc BEGIN PREPAID_CARD_PRODUCTION_DML đến END PREPAID_CARD_PRODUCTION_DML trên production. Không nạp toàn bộ dữ liệu mẫu vào DB đang hoạt động.
- Kiểm tra mệnh giá, giá bán và trạng thái hiện có. Các gói cùng mệnh giá không bị ghi đè. Production seed mới mở bán cả năm gói. Trên DB hiện có, chỉ mở lại hai gói nháp seed cũ nếu Admin chưa chủ động tắt và chưa có gói hoạt động cùng mệnh giá. Giữ nguyên giá và quyết định tắt của Admin.

Ba gói 100.000đ, 500.000đ và 1.000.000đ có giá mua bằng mệnh giá; 200.000đ giá 190.000đ và 300.000đ giá 280.000đ. Để thêm gói thiếu vào DB production đang vận hành, sao lưu, dừng API rồi chạy `npm run db:seed:production -- --sync`. Không chạy reset; không phát hành thẻ hay thay đổi số dư khách.
