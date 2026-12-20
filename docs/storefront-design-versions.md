# DOP Mart Storefront: V1 và V2 Sân khấu màu

V1 vẫn là mặc định và không đổi thiết kế. Mỗi tiến trình dùng một bản, giữ port 5173:

| Bản | Chạy dev (từ repo root) | Build | Thư mục output |
| --- | --- | --- | --- |
| V1 | `npm run dev:storefront` | `npm run build -w @dopmart/storefront` | `apps/storefront/dist` |
| V2 | `npm run dev:storefront:v2` | `npm run build:storefront:v2` | `apps/storefront/dist-v2` |

Dừng V1 trước khi chạy V2 trên cùng port. Root build/start và các link production
hiện có tiếp tục phục vụ V1. Có thể phục vụ V2 từ output riêng trên một origin thử
nghiệm, với SPA fallback và API như V1. Cả hai dùng chung API 3000, store, route và
logic nghiệp vụ. Admin và prototype v43 không phụ thuộc hai build này.

## Thử nút đổi phiên bản

Chạy API ở cổng 3000, dừng Storefront đang chiếm 5173 rồi chạy:
`npm run preview:storefront:dual`. Mở `http://127.0.0.1:5173`, tìm nút **Chuyển
sang V2** hoặc **Chuyển sang V1** ở cuối footer. Có thể mở trực tiếp bằng
`?ui=v2` hoặc `?ui=v1`.

Preview này có cùng origin cho hai bản, nên vẫn dùng tài khoản, giỏ và dữ liệu
phiên hiện có. Đổi bản giữ đường dẫn, bộ lọc và hash nhưng tải lại cả trang,
không trộn CSS. Tài liệu được chọn trước khi app bắt đầu; lựa chọn được lưu
bằng cookie chỉ chứa v1/v2. Phiên mới vẫn mặc định V1. Để không mất thao tác
chưa lưu, không hiện nút đổi tại checkout, khi có bản nháp/mã đang dùng, hoặc
khi giỏ đăng nhập đang bỏ chọn một số món. Hai lệnh dev riêng và bản triển khai
hiện tại không thay đổi. Chưa bật V2 mặc định trước khi kiểm đủ nghiệp vụ V1.

## Ranh giới CSS

- V1: `src/assets/styles/main.css` và scoped styles hiện hữu. V2:
  `src/assets/styles-v2/main.css` và scoped sheets riêng ở `styles-v2/sfc/`.
  Hai thư mục không import lẫn nhau. SFC dùng chung được Vite trỏ tới CSS riêng
  trước khi biên dịch V2; thiếu file V2 thì build dừng, không fallback V1.
- Các sheet nền của shell, giỏ hàng, đơn hàng và form được chụp lại một lần
  để giữ layout và khả năng thao tác từ component dùng chung. Sau lần tách này,
  chỉnh stylesheet theo từng version, không đồng bộ hay load chéo. Có thể chia
  sẻ font và artwork, không chia sẻ CSS sản phẩm.
- Homepage V2 là entry Vue riêng, không dùng HTML/React export làm runtime.
  Vite kiểm module graph của cả hai build. Color guard chỉ cho phép các
  khai báo trang trí đã duyệt trong `tokens/stage-v2.css`; semantic CTA/thông báo
  tiếp tục theo token giao dịch hiện có.

## Phạm vi mockup

Nguồn thiết kế: **Homepage · Sân khấu màu-html.zip**. Giữ hero, dựng các sân khấu
Mood, Voucher/Combo nổi bật, New, Deals, Combo và Nhóm theo mẫu. Tồn, giá, combo
và mã lấy từ API; không dựng mã giảm giá, hạn chót hay đơn giả. Artwork packshot
dùng chính asset đang khai báo của sản phẩm. Gian hàng đồng nghiệp và Rao vặt
là minh họa trong mockup, chưa có nghiệp vụ nên được ghi rõ. Các route không có
artboard trong ZIP dùng palette/surface/typography V2 và giữ cấu trúc thao tác
hiện có; không coi đó là bản sao một mockup chưa cung cấp.

## Danh sách sản phẩm V2

Kệ Snack dựa trên artboard “Danh sách sản phẩm · kệ Snack”: nền cam phẳng,
danh mục ở đầu, lọc nhanh, hai kiểu xem và màu nền ảnh packshot. Bộ lọc dùng
trạng thái thực của catalog thay vì gắn nhãn mood không có trong dữ liệu. Cụm
“Combo cùng kệ” chỉ xuất hiện trên trang đầu của một danh mục chưa lọc, khi có
combo còn hàng với ít nhất hai món khác nhau thuộc danh mục đó. Số kết quả và
phân trang chỉ tính sản phẩm trong bộ lọc, không cộng đề xuất combo.

## Chi tiết sản phẩm V2

Artboard Oishi bí đỏ là mẫu cho ảnh chủ đạo và cụm mua hàng. Kệ Snack dùng nền
cam phẳng, kệ combo dùng bạc hà; các món còn lại dùng nền ấm nhẹ. Giá, phần
trăm giảm, quy cách, ảnh theo quy cách và tồn lấy từ dữ liệu thật. Giữ nguyên
luồng phóng ảnh, Mua ngay, giỏ cá nhân/giỏ nhóm, chọn món mua kèm và thành phần
combo. Không thêm giờ hết ưu đãi hoặc mã mẫu từ thiết kế.
Trong V2, “Mua ngay” chỉ chọn dòng của quy cách đang xem, nên lon lẻ và lốc
cùng SKU không bị đưa chung vào checkout. Các dòng khác vẫn nằm trong giỏ.

Thông tin sản phẩm V2 nằm trong panel mở rộng cùng cụm ảnh và mua hàng:
bên cạnh ảnh trên desktop, ngay dưới cụm mua trên mobile. Chỉ hiện dữ liệu thực
và cập nhật quy cách theo lựa chọn. Panel đóng mặc định. V2 không còn dùng bản
sao stylesheet Chi tiết của V1; style trang do `product-stage-v2.css` đảm nhiệm.

V2 Detail: masthead đỏ một lớp, breadcrumb trong sân khấu, tiêu đề nghiêng
48px ở màn desktop rộng, số lượng cạnh CTA có tạm tính, nút vào luồng nhóm
riêng. “Mua ngay” và yêu thích vẫn có ở hàng phụ. Phần ghép món dùng thẻ hai
ảnh và bộ chọn gập; Snack ưu tiên Red Bull Extra khi có hàng, giá là tổng
quy cách mặc định thật. Kệ tiếp theo hiện tối đa 4 món còn hàng cùng danh mục.
Masthead/footer đỏ áp dụng riêng Detail V2, không đổi Homepage hay V1.

## Đối chiếu canvas các luồng V2

Canvas đầy đủ “DOP Mart · Sân khấu màu chuyển động” có 17 artboard. ZIP chỉ
chứa Trang chủ; các màn dưới đây dựa trên artboard tương ứng trong canvas.
Khác biệt có chủ ý: giữ hero hiện tại, không chuyển màu giữa các khối, chỉ
hiện nội dung có dữ liệu thật, không mở V2 làm mặc định trong đợt này.

- **Combo**: `/products?category=combo` dùng sân khấu bạc hà và combo nổi bật
  thật; lọc theo danh mục thành phần, không gán mood giả.
- **Khuyến mãi**: sân khấu đỏ, kho mã trước kệ Deals. Trạng thái và điều kiện
  đọc từ API voucher; không thêm đồng hồ đếm ngược nếu không có mốc thật.
- **Đặt hàng nhóm**: `/group-orders` là cổng vào V2 cho tạo/nhập mã/nhóm hiện
  tại và lịch sử. Đường dẫn cũ trong giỏ vẫn dùng được. Phòng nhóm giữ hợp
  đồng hiện có cho mời, chốt, tồn kho, COD và cập nhật trực tiếp.
- **Checkout**: bước “Kiểm tra đơn hàng” ở V2 chưa gửi yêu cầu tạo đơn.
  Chỉ xác nhận ở bước cuối mới gọi checkout, với khóa thử lại, báo giá và
  kiểm tra phía máy chủ hiện có. V1 vẫn giữ quy trình cũ.
- **Tài khoản và thông báo**: Đăng nhập/Đăng ký có hai chế độ rõ; Tài khoản
  lấy số liệu thật, Đơn hàng trình bày danh sách và chi tiết cạnh nhau khi
  đủ rộng. Trang thông báo V2 dùng dữ liệu cửa sổ gần đây của API hiện tại
  và dùng chung luồng đánh dấu với chuông.
- **Cộng đồng và DOP News** vẫn chỉ có mẫu giao diện; không tạo trang có dữ
  liệu hoặc nút thao tác giả.
