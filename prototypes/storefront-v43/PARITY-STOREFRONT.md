# Đối chiếu chức năng Storefront và V43
Mốc: Storefront `7c43874`. Đây là đối chiếu luồng thao tác, không sao chép CSS hay bố cục Storefront. Mặc định kiểm tra bản live trên 5175, không dùng `?demo=1`.

| Luồng | V43 trước | Kết quả đợt này |
| --- | --- | --- |
| Đăng ký, đăng nhập, hồ sơ, địa chỉ | Đã dùng chung API khách hàng | Giữ nguyên; khi API trả 401 không xóa nhầm phiên mới |
| Tìm kiếm, lọc danh mục, chi tiết/quy cách, combo, khuyến mãi, voucher | Đã có lối vào V43 và dữ liệu API | Giữ route/CSS V43. Voucher vẫn lưu và áp dụng qua API |
| Giỏ cá nhân, nhận hàng, COD; tạo–tham gia nhóm, mua qua catalog, thành viên chốt, trưởng nhóm đặt, theo dõi và lịch sử | Đã có luồng live riêng trong V43 | Giữ nguyên. Thêm kiểm thử sản phẩm yêu thích đi đúng giỏ nhóm khi đang mua cho nhóm |
| Thông báo trong app | Menu chỉ có thông báo demo | Chuông thật, chưa đọc, đọc từng tin/tất cả, cập nhật SSE, thử lại. Link đi thẳng đến đơn cá nhân, phòng nhóm hoặc khuyến mãi V43 |
| Nhận tin/khuyến mãi | Thiếu | Hai tùy chọn lưu riêng qua API, mở từ chuông hoặc Tài khoản. Không tắt thông báo đơn hàng |
| Lịch sử đơn | Chỉ danh sách và chi tiết | Tìm mã/tên món, lọc trạng thái, sắp xếp thời gian và phân trang |
| Mua lại | Thiếu | Chọn món theo đơn cũ; kiểm tra giá hiện tại, tồn, quy cách và combo nguyên vẹn. Chỉ vào giỏ cá nhân sau khi bấm xác nhận |
| Yêu thích | Xem/bỏ lưu từng món | Tìm, lọc còn hàng, sắp xếp giá, chọn nhiều và thêm đúng giỏ đang mua |
| Đã xem gần đây | Chỉ nhớ truy vấn tìm kiếm | Mục tài khoản hiển thị tối đa bốn món từ lịch sử phiên, có xóa |
| Tóm tắt tài khoản | Lối vào hồ sơ, sổ địa chỉ, voucher, yêu thích và đơn | Thêm đơn đang xử lý/đơn gần đây và gợi ý theo lượt xem, yêu thích và giỏ API |
| Rao vặt | API thật khi đã đăng nhập; demo dùng dữ liệu mẫu | Đã nối `/api/commerce/classifieds`, gồm báo cáo và ẩn tin |
| Gian hàng đối tác | Demo hoặc sắp có | Không giả lập dữ liệu backend, không thuộc đợt đồng bộ này |

Không đổi API, DB schema, Storefront 5173 hoặc Admin 5174. V43 đọc API thông báo của bản master; các bảng thông báo nằm trong DDL chuẩn của API.

## Kiểm tra
- `npm run test:v43`, `npm run build:v43`.
- `tests/ui/notifications.cjs`: chạy ở thư mục repo với PostgreSQL QA dùng tên `dopmart_qa_*` và các dịch vụ loopback API 3000/V43 5175. Biến `DOP_BROWSER` trỏ tới Chromium. Tùy chọn `V43_PREVIEW_DIR` ghi ảnh; `V43_BEFORE_URL` trỏ tới bản trước để so sánh cùng dữ liệu.


## Đợt 2: Sau đăng nhập, Tài khoản và Đơn hàng

- **Dùng chung khung V43:** `ContentPageTemplate` và thanh điều hướng tài khoản cho Tổng quan, Đơn của tôi, hồ sơ, địa chỉ, ví voucher, yêu thích, thanh toán COD, thông báo. Không lấy layout/CSS của Storefront. Mobile tự đưa tab hiện tại vào vùng nhìn thấy.
- **Tổng quan:** số đơn đang xử lý/sản phẩm yêu thích/địa chỉ/mã ưu đãi; xem tiến độ, đơn gần đây, lối mua lại đơn đã giao, lịch sử xem và đề xuất. Lỗi tải đơn có nút thử lại, không trình bày thành trạng thái rỗng.
- **Điều hướng và tài khoản:** giữ đích hợp lệ qua reload lúc đăng nhập; giữ lịch sử khi qua các tab, hỗ trợ liên kết thẳng đến chi tiết đơn và mua lại. Địa chỉ điền sẵn từ hồ sơ, lỗi lưu hiển thị tại biểu mẫu; vẫn xác nhận trước khi xóa. Ví phân biệt rỗng với lỗi tải. COD là thông tin chỉ đọc, không tạo chỗ lưu thẻ.
- **Đơn hàng:** sao chép mã; xem nhanh món/quy cách; mở chi tiết/mua lại từ danh sách; giữ lọc khi Back; hóa đơn tách giá, combo và giao hàng; chuyển đơn không thuộc tài khoản sang trạng thái không tìm thấy. Khi phản hồi đặt đơn cá nhân bị mất, lịch sử đối chiếu mã lần đặt với đơn đã ghi trên API, không tạo lại đơn.
- **Biên kiểm tra:** tài khoản trực tuyến, đơn cá nhân và đường dẫn đơn nhóm hiện có. Không triển khai tùy chọn của bản demo Storefront (như sửa ngày sinh hay cấu hình chỉ lưu trên trình duyệt), không thay API/DB, Storefront, Admin hoặc sàn diễn V43. Kiểm tra bằng `tests/ui/customer-workspace.cjs` trên PostgreSQL QA và API thật, ở 320×568, 390×844, 1440×900.

## Đợt 3: Rà soát template và thứ bậc giao diện V43

| Nhóm màn hình | Khung dùng chung | Quy ước |
| --- | --- | --- |
| Trang chủ, danh mục, sản phẩm mới, khuyến mãi, combo | App shell V43, các shelf/grid và product card riêng theo loại | Ưu tiên hình ảnh, không ép vào template tài khoản |
| Chi tiết sản phẩm và combo | `ProductDetailTemplate` | Sàn diễn chung, giữ điều hướng, màu sản phẩm và chuyển cảnh |
| Đăng nhập, đăng ký, giới thiệu | `ContentPageTemplate` | Trang nội dung; form dùng `ValidatedForm` |
| Tổng quan, hồ sơ, sổ địa chỉ, ví, yêu thích, COD, cài đặt thông báo | `DrawerPanel` ở chế độ toàn trang + `CustomerWorkspace`/`ContentPageTemplate` | Điều hướng cùng khung; tab đang chọn có viền rõ |
| Đơn của tôi, chi tiết và mua lại | Cùng khung tài khoản | Trạng thái, tổng tiền và món đặt hiện trước; mã đầy đủ có thể tìm, xem và sao chép; chi tiết đơn có một CTA chính |
| Tìm kiếm, phiếu voucher, giỏ, nhận hàng, thanh toán, menu, thông báo | `DrawerPanel` hoặc bảng thông báo neo chuông | Contextual overlay cho tác vụ nhanh, toàn trang cho luồng mua; không bắt buộc dùng `ContentPageTemplate` |
| Phòng nhóm và nhận hàng nhóm | `GroupCheckoutPage` và các thành phần giỏ/nhận hàng | Workspace riêng để giữ quy trình thành viên/trưởng nhóm |
| Gian hàng liên kết | Khung V43, demo hoặc “Sắp có” trong chế độ live | Ngoại lệ về chức năng, không coi là đã nối API (Rao vặt đã nối API) |

Tổng quan đưa đơn đang xử lý lên trước phần số liệu, thay viền nút dày bằng lối tắt compact. Danh sách không còn nút “Xem sản phẩm” cố định khi đã có đơn. Chi tiết dùng tiêu đề tiếng Việt thay mã kỹ thuật, giữ thông tin mã và sao chép cạnh ngày đặt. Bảo toàn tìm kiếm đầy đủ, lọc, quay lại, mua lại và dữ liệu API.

Đối chiếu bằng ảnh cùng dữ liệu trước/sau ở 390 × 844 và 1440 × 900. Kiểm thử trình duyệt ba kích thước trong `customer-workspace.cjs` và `notifications.cjs`; không thay backend hoặc giả định đã kiểm tra trên thiết bị Android thật.

## Đợt 4: Menu tài khoản mobile và sổ địa chỉ

- Mobile (tối đa 760px): **Tổng quan** và **Đơn hàng** luôn trong tầm nhìn; **Mục khác** mở sáu mục còn lại, không cần cuộn ngang. Mục đang chọn có viền rõ. Escape đóng bảng chọn trước, không đóng cả Tài khoản. Desktop giữ điều hướng bên trái.
- **Thêm địa chỉ** ở đầu danh sách, hoặc ngay trong trạng thái rỗng. Bấm **Sửa** mở biểu mẫu tại đúng địa chỉ; hủy/lưu trả focus về nút tương ứng. Khi lưu/xóa, không đổi dòng khác giữa lúc thao tác đang chạy; lỗi giữ ngay cạnh nơi thao tác.
- Giữ nguyên quyền, đường dẫn sâu, API, dữ liệu sổ địa chỉ và luồng thanh toán. Không sửa ứng dụng Storefront 5173 hay sàn diễn.

### Kiểm thử mất kết nối khi chốt COD cá nhân

`tests/ui/checkout-recovery.cjs` kiểm thử bản build V43 với API và PostgreSQL cách ly. Ở ca mất phản hồi sau khi DB ghi đơn, tải lại trang Đơn của tôi khôi phục đúng đơn cũ mà không gửi thêm POST. Ở ca yêu cầu không tới API, bấm thử lại trong cùng trang sử dụng nguyên dữ liệu và khóa lần gửi. Mỗi ca có đúng một đơn, tồn khả dụng giảm một, tồn vật lý chưa đổi trước khi giao; món thêm từ phiên khác sau bước báo giá vẫn nằm trong giỏ.

Phạm vi: COD cá nhân, cùng tab trình duyệt. Không coi đây là bằng chứng khôi phục khi đã đóng tab hoặc đổi thiết bị. Điểm UX còn lại: màn hình chưa biết kết quả nên có lối vào Đơn của tôi ngay cạnh nút thử lại. Đợt này chỉ bổ sung kiểm thử, không đổi giao diện/logic.

## Đối chiếu tiếp: Giỏ cá nhân và xử lý khi chưa rõ kết quả COD

- Storefront 5173 dùng lựa chọn từng dòng/quy cách, chọn tất cả, xóa phần chọn và hoàn tác; thanh toán chỉ nhận các dòng đã chọn. V43 5175 dùng đúng thao tác này, không có màn mới. Báo giá, voucher, phần món trong tổng kết và yêu cầu chốt COD dùng cùng tập dòng được chọn. Dòng hết hàng/không khả dụng nằm ngoài tổng nhưng không tự xóa. Vượt tồn kho phải rà lại trước khi tiếp tục.
- Theo Storefront, khi phiên đặt chưa có kết quả, link **Kiểm tra đơn hàng của tôi** dẫn vào lịch sử thay vì gửi lại đơn. Nút gửi lại vẫn dùng nguyên khóa và dữ liệu của yêu cầu cũ. Giỏ nhóm, phân quyền trưởng nhóm và quy trình chuyển cảnh không thay đổi.
- Giỏ khách dùng cờ chọn trong cấu trúc dữ liệu giỏ hiện có. Giỏ đăng nhập giữ lựa chọn khi đi giữa các màn hình trong phiên như Storefront; không ghi lựa chọn sang DB hoặc tự giữ qua các tab.
- Chưa kết luận tương đương 100%. Đã thấy hai điểm trên Storefront cần đối chiếu tiếp ở Product Detail: **Mua ngay** chỉ thanh toán sản phẩm đang xem và **Thêm cả hai** trong cụm mua kèm. Không tự đổi CTA/sàn diễn V43 để bù trước khi xác nhận logic của hai điểm này.

## Đợt tiếp: Chi tiết sản phẩm

- **Mua ngay** là thao tác mua cá nhân. Tái sử dụng `purchasePlan` của Storefront để tính số mua thêm và tồn khả dụng; mở bước Nhận hàng hiện có, không tự đặt COD. V43 đối chiếu theo quy cách đang hiển thị và giữ cả các dòng chưa chọn (kể cả quy cách khác của cùng SKU) trong giỏ sau chốt. Ẩn nút khi đang mua cho nhóm.
- **Mua kèm / Thêm cả hai** dùng cùng thuật toán gợi ý của Storefront theo danh mục thật, tối đa ba món; kiểm tra giá/quy cách và tồn trước khi thêm đúng giỏ. Hai thao tác vẫn độc lập như Storefront: nếu món đầu đã thêm mà món thứ hai không thành công, báo rõ, không hiển thị thông báo thành công toàn phần.
- Không sửa sàn diễn, ảnh, CSS dùng chung ở 5173, API hoặc dữ liệu. Nút phụ nằm trong màn chi tiết; chọn món mua kèm dùng panel V43 sẵn có. Kiểm thử UI ở 320×568, 390×844, 1440×900 bằng `tests/ui/product-purchase-parity.cjs` với API/PostgreSQL thử nghiệm.

## Tích hợp với bản Voucher và template trên master

Giữ trang Voucher, cách xác minh mã trong Ví voucher, trang nhóm và luồng Mua lại đã phát hành. Mua lại dùng giá, quy cách và tồn kho tại thời điểm xác nhận, không tự gửi lại khi mất phản hồi; có thể tải lại trực tiếp trang xem trước. Bố cục chọn voucher trong giỏ và checkout không đổi. Bản tích hợp không đổi API, cơ sở dữ liệu, Storefront 5173 hoặc Admin.

## Template, header và footer V43

| Nhóm màn hình | Template / khung | Header và cuối trang |
| --- | --- | --- |
| Trang chủ, sàn danh mục, danh sách mới, khuyến mãi, combo | Sàn diễn hiện có trong App | Header và StorefrontFooter chung, footer sau nội dung |
| Voucher, giới thiệu, bắt đầu nhóm và lịch sử nhóm | ContentPageTemplate qua trang nội dung / SectionHubPage | Header và footer cửa hàng dùng chung |
| Chi tiết sản phẩm / combo | ProductDetailTemplate | Header cửa hàng; không thêm footer làm dài sân khấu |
| Đăng nhập / đăng ký | ContentPageTemplate | Header cửa hàng, không lặp điều hướng cuối form |
| Tài khoản / đơn hàng | CustomerWorkspace + ContentPageTemplate trong DrawerPanel | Header tác vụ có logo; không tạo thanh đáy rỗng |
| Giỏ, nhận hàng, thanh toán cá nhân | DrawerPanel; PaymentReviewTemplate ở bước 3 | Logo, điều hướng bước và thanh hành động dùng chung; không có link marketing trong checkout |
| Phòng nhóm và thanh toán nhóm | GroupCheckoutPage | Header tác vụ dùng lại logo; thanh cuối chỉ xuất hiện khi có hành động |
| Tìm kiếm, menu, chuông, mua kèm | Drawer hoặc popover theo mục đích | Header ngữ cảnh, không lặp header/footer cửa hàng |

Màn Thanh toán cá nhân: ảnh quy cách chính xác và chi phí ở một khối; địa chỉ, COD và mã ưu đãi ở khối bên cạnh (xếp dọc trên mobile). Mã vẫn được kiểm tra trên API; nhập tay và danh sách mã đều còn. Không đổi các bước, yêu cầu đặt đơn, giỏ nhóm hoặc logic khôi phục COD. Dời gợi ý dưới cùng của giỏ sang cột phụ để không còn tiêu đề gợi ý bị cắt sát thanh thanh toán.

### Voucher chưa đủ giá trị đơn tối thiểu

API trả mã lỗi VOUCHER_MINIMUM_NOT_MET kèm mức yêu cầu, tạm tính các món đã chọn và phần thiếu. Mã hết lượt, hết hạn hoặc không giảm được phí giao hàng không gợi mua thêm. V43 hiển thị lỗi cạnh form nhập mã (không thay tổng hoặc mã thành công trước đó), xóa phản hồi cũ khi sửa mã và không hiển thị kết quả của phiên/khung khác. Không tự áp mã, không cộng dồn, không ghi lượt khi báo giá; không cần thay schema hoặc chạy lại DB.

Kiểm chứng: build/test API và V43; payment-review.cjs dùng DB cách ly để thử lỗi 400, vị trí thông báo và áp lại mã ở 320×568, 390×844, 1440×900.

### Đề xuất một mã ưu đãi ở bước Thanh toán cá nhân

V43 yêu cầu gợi ý khi báo giá mà chưa có mã. API xét đúng các quy cách đã chọn, loại mã không hoạt động, ngoài kỳ, hết lượt, dưới mức tối thiểu hoặc không giảm được tiền; chỉ trả một mã có tổng phải trả thấp nhất. Tổng đang hiển thị, số lượt và giỏ không đổi cho đến khi khách chủ động bấm Áp dụng; lần bấm luôn báo giá lại với mã cụ thể. Lỗi khi lấy gợi ý không chặn báo giá gốc hay nhập mã tay. Sau khi áp, chỉ hiển thị mã hiện tại, khoản giảm, Đổi mã và Gỡ; không tự thay. Đơn nhóm và Storefront 5173 không bật gợi ý; không đổi quy tắc một mã mỗi đơn, không cần thay schema.
