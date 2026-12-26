# DOP Mart Storefront: V1, V2 Sân khấu màu và V3 bản đánh giá

| Bản | Vai trò | Mở bằng | Mã riêng | Bản build |
|---|---|---|---|---|
| V1 | Mặc định | `?ui=v1` | `assets/styles/` | `dist/assets` |
| V2 | Sân khấu màu đã duyệt trên master | `?ui=v2` | `design-v2/`, `assets/styles-v2/` | `dist-v2/assets-v2` |
| V3 | Bản thử để chủ dự án đánh giá | `?ui=v3` | `design-v3/`, `assets/styles-v3/` | `dist-v3/assets-v3` |

V1 là mặc định cho trình duyệt mới. Footer chỉ chuyển giữa V1 và V3 khi chạy Storefront bình thường; không còn nút chuyển sang V2. URL V2 cũ vẫn dùng được. V43 chạy ở cổng riêng và không thuộc bộ đổi giao diện này.

- **Phát triển:** chạy `npm run dev:storefront` như trước và mở `http://localhost:5173`.
  Có thể dùng `npm run dev` để chạy luôn API và Admin. Ba bản dùng cùng port nhưng
  module phát triển đi qua các đường dẫn nội bộ riêng, không trộn CSS.
- **Bản build:** `npm run build` đóng gói cả ba vào `dist`; `npm start`
  phục vụ cùng API trên port 3000. Người dùng chỉ bấm footer, không chạy lệnh build.
- Chạy `npm run build -w @dopmart/storefront` để đóng gói riêng Storefront.
  Lệnh tạo `dist` (V1), `dist-v2` (V2), `dist-v3` (V3) và `dist-dual` (cả ba).
  Dùng `npm run preview -w @dopmart/storefront` để xem bản ghép trên cổng 5173.
- Khi cần chạy riêng từng giao diện mà không có nút đổi, dùng
  `npm exec -w @dopmart/storefront -- vite` cho V1 hoặc
  `npm exec -w @dopmart/storefront -- vite --mode storefront-v2` cho V2,
  `--mode storefront-v3` cho V3.

Có thể mở trực tiếp `?ui=v1`, `?ui=v2` hoặc `?ui=v3`. Máy chủ chọn đúng tài liệu
trước khi tải CSS/JS, ghi nhớ lựa chọn bằng cookie trong 30 ngày và giữ đường dẫn,
bộ lọc, hash, tài khoản và giỏ. Đổi bản tải lại trang. Không hiện nút khi có
thao tác checkout cá nhân/nhóm hoặc lựa chọn giỏ chưa lưu. Khi trở về V1 từ màn riêng của sân khấu màu, nút chuyển đưa người dùng về trang chủ.

## Phạm vi hiện tại (26/12/2026)

Chủ dự án chốt chuẩn hóa **Storefront V1 trước**. Những quyết định về Sân khấu màu bên dưới là kiến trúc tương thích và hướng cũ, không phải yêu cầu chỉnh sửa hoặc xóa V2, V3 hay V43 trong đợt V1. Giữ nguyên tính năng, tuyến đường và nghiệp vụ dùng chung. Khi chỉnh CSS/markup dùng chung, kiểm chứng giao diện còn lại không bị thay đổi; ưu tiên stylesheet sở hữu riêng V1.

V1 phải nạp `a11y-floor.css` rồi lần lượt `mobile-layout.css`, `smart-layout.css`, `desktop-layout.css` và `ux-pro-polish.css`, cuối cùng `theme/v1-visual-system.css`; kiểm thử thứ tự import và control được render, không chỉ sự hiện diện file.

### Quy tắc trình bày main V1 (đợt chuẩn hóa 2)

- Dùng Be Vietnam Pro cho tiêu đề nghiệp vụ, Inter cho nội dung/control; H1 từ token 28px desktop, 24px mobile, 20px dưới 360px; H2 khu vực 20/18px, heading nhỏ 14–16px hoặc theo vai trò đã có. Số liệu giá căn tabular khi nằm trong bảng/tổng. Không đổi font và tỷ lệ chữ của artwork/hero quảng bá.
- Tác vụ có bề mặt trắng, đường viền commerce-line, góc 16px, padding 16px desktop/12px mobile; dùng 8px cho listing mobile hẹp. Khoảng cách khối lớn dùng commerce-section-gap; gap nội khối 8/12/16px. Giữ một chủ sở hữu card chính: Catalog chứa tiêu đề, lọc và grid; Rao vặt dùng một timeline card, không chia mỗi tin thành một card lồng; Seller dùng một workspace; ưu đãi là các card section; tài khoản và checkout giữ panel chức năng độc lập. Breadcrumb/stepper/hero và menu sticky không cần bọc card. Giữ ảnh chi tiết full-bleed trên mobile, phần mua hàng có card riêng.
- CTA chính dùng commerce-action, CTA phụ dùng nền trắng/viền và màu action hoặc neutral theo chức năng; cùng radius control 10px và weight 700. Giữ hit area tối thiểu 44px, focus-visible, disabled/busy, destructive, lựa chọn và thanh thanh toán theo semantics hiện hữu. Không biến icon thao tác nhanh, filter/tab, voucher ticket, CTA banner và dấu ấn auth thành button nghiệp vụ generic.
- Verify ở 320/390/768/1440/1920, cả card chính và typography thực tế (không chỉ CSS source). Không làm hẹp timeline khi tắt rail; không đổi số cột/khung ảnh hoặc hành vi checkout. Không sao chép CSS sang V2/V3/V43.

## V3 khác V2 ở đâu

- Nền thẻ lấy màu in trên bao bì, đủ độ tươi; mọi sản phẩm dùng chung một tỷ lệ kích thước.
- Thẻ combo rộng theo số món (2 < 3 < 4), mỗi món một cột màu.
- Bóng sản phẩm gồm bóng thân và bóng trên sàn, giống nhau ở mọi màn.
- Màn sản phẩm chỉ liệt kê sản phẩm đơn; combo nằm ở `/products?category=combo`.
- Chuyển động khi vào trang, khi cuộn và khi bấm có ở mọi trang, tắt theo `prefers-reduced-motion`.

Luật chi tiết: `apps/storefront/src/design-v3/COLOR-STAGE.md`. Component dùng chung
rẽ nhánh bằng `__STOREFRONT_DESIGN__ === 'v3'`; V2 giữ nguyên markup và CSS của master.

**Nếu chọn V3:** thay nội dung `design-v2/` và `styles-v2/` bằng bản V3, đổi các nhánh `v3` thành
nhánh chung, rồi bỏ mode `storefront-v3`. **Nếu bỏ V3:** xóa `design-v3/`, `styles-v3/`, mode
`storefront-v3` và các nhánh `v3`. Cả hai cách đều không đụng tới V1.

## Cổng kiểm tra trước khi kết thúc V2

- V3 là đích cho thay đổi mới của **Sân khấu màu**; V2 vẫn là mốc đối chiếu. Bản mặc định V1 và prototype V43 không thuộc đợt chuyển này.
- Tìm kiếm có từ khóa phải hiện cả món lẻ lẫn combo phù hợp, tách nhóm và dùng chung phân trang. Không báo rỗng nếu chỉ khớp combo. Duyệt danh mục không từ khóa vẫn tách khu Combo.
- Trước khi bỏ bản build V2, chạy lại trên V3 với dữ liệu thử: tìm/lọc/sắp xếp và Back, ảnh và giá đúng quy cách, chọn giỏ cá nhân/nhóm, áp/xóa/áp lại voucher, review và COD một lần, thành viên/chủ nhóm qua các bước chốt và theo dõi.
- Khi được duyệt bỏ V2, giữ `?ui=v2` và lựa chọn V2 cũ tương thích bằng cách ánh xạ sang bản Sân khấu đang giữ, không đổi đường dẫn, bộ lọc/hash, giỏ hay phiên. Không xoá thẳng artifact: `apps/api/src/storefront-documents.ts` hiện dùng sự tồn tại của `index-v2.html` để bật bộ đổi giao diện, còn `assemble-dual-preview.mjs` yêu cầu đủ artifact V2. Tách các phụ thuộc đó trước, rà cả selector dev/preview/production, rồi kiểm tra truy cập trực tiếp và tải lại.
- Giữ một mốc Git đã kiểm chứng để quay lại nếu checkout, link nhóm hoặc đường dẫn cũ lỗi. Không xoá V2 chỉ dựa vào kiểm tra hình ảnh.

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
Mood, Voucher/Combo nổi bật, New, Deals, Combo và Nhóm theo mẫu. Theo `Main.dc.html`,
khối Voucher/Combo nổi bật nối thẳng sang New, không chèn thanh Danh mục.
Cộng đồng là khối cuối trước footer; không chèn kệ Khám phá thêm.
Tab Danh mục thuộc trang Sản phẩm (`Products.dc.html`). Banner phủ ngang của
Sản phẩm, Combo và Ưu đãi nối sát header như mock; đệm bên trong banner
và khoảng lùi ở trang form vẫn giữ nguyên. Tồn, giá, combo
và mã lấy từ API; không dựng mã giảm giá, hạn chót hay đơn giả. Artwork packshot
dùng chính asset đang khai báo của sản phẩm. Gian hàng đồng nghiệp lấy từ API. Rao vặt
dùng API `/api/commerce/classifieds` ở V1 và V3 (trang Cộng đồng): đăng, sửa, kết thúc, gia hạn, xóa và báo cáo tin; tối đa 10 tin đang hiển thị mỗi tài khoản;
V2 vẫn giữ trạng thái "Chưa mở đăng tin". Các route không có
artboard trong ZIP dùng palette/surface/typography V2 và giữ cấu trúc thao tác
hiện có; không coi đó là bản sao một mockup chưa cung cấp.

## Chữ trên Storefront V2

Tiêu đề dùng Be Vietnam Pro, nội dung và điều khiển dùng Inter. Font đi kèm
bản build có đủ dấu tiếng Việt. Hero ở desktop theo nhịp 60 px / 1,02 của
`Main.dc.html` ở chiều rộng tham chiếu; mobile giữ cỡ chữ thích ứng. Tiêu đề
kiểu `.d` dùng khoảng cách chữ −0,01 em theo mock; Sản phẩm, Chi tiết và
Mood giữ khoảng cách tự nhiên như HTML gốc. Nhãn sân khấu trang chủ tối thiểu 12 px.

## Danh sách sản phẩm V2

Kệ Snack dựa trên artboard “Danh sách sản phẩm · kệ Snack”: nền cam phẳng,
danh mục ở đầu, lọc nhanh, hai kiểu xem và màu nền ảnh packshot. Bộ lọc dùng
trạng thái thực của catalog thay vì gắn nhãn mood không có trong dữ liệu.
Trên desktop, chip hiện trực tiếp và tự xuống hàng nếu không đủ chỗ. Trên
mobile, một nút “Bộ lọc” mở danh mục, lọc nhanh, sắp xếp và các lựa chọn còn lại. Cụm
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
Trang không tồn tại và sản phẩm không tìm thấy dùng chung thẻ vàng
`States.dc.html`. Lỗi kết nối vẫn có nút Thử lại riêng.

## Đối chiếu canvas các luồng V2

ZIP xuất đầy đủ “DOP Mart · Sân khấu màu chuyển động” có 17 artboard HTML,
bao gồm các màn dưới đây và tài liệu thiết kế.
Khác biệt có chủ ý: giữ hero hiện tại, không chuyển màu giữa các khối, chỉ
hiện nội dung có dữ liệu thật, không mở V2 làm mặc định trong đợt này.

- **Combo**: `/products?category=combo` dùng sân khấu bạc hà và combo nổi bật
  thật, chip theo danh mục thành phần và thẻ hai vùng màu với nút Thêm combo.
  Sắp xếp và kiểu xem vẫn có trong Bộ lọc; không gán mood giả.
- **Khuyến mãi**: sân khấu đỏ, kho mã trước kệ Deals. Trạng thái và điều kiện
  đọc từ API voucher; không thêm đồng hồ đếm ngược nếu không có mốc thật.
- **Đặt hàng nhóm**: `/group-orders` là cổng vào V2 cho tạo/nhập mã/nhóm hiện
  tại và lịch sử. Đường dẫn cũ trong giỏ vẫn dùng được. Phòng nhóm giữ hợp
  đồng hiện có cho mời, chốt, tồn kho, COD và cập nhật trực tiếp.
- **Checkout**: bước “Kiểm tra đơn hàng” ở V2 chưa gửi yêu cầu tạo đơn.
  Chỉ xác nhận ở bước cuối mới gọi checkout, với khóa thử lại, báo giá và
  kiểm tra phía máy chủ hiện có. V1 vẫn giữ quy trình cũ.
- **Tài khoản và thông báo**: Đăng nhập/Đăng ký có hai chế độ rõ; Tài khoản
  lấy số liệu thật, có lối vào Đơn nhóm và thẻ Mua lại theo từng quy cách.
  Mua lại chỉ mở bước kiểm tra, không tự sửa giỏ. Đơn hàng trình bày danh sách và chi tiết cạnh nhau khi
  đủ rộng. Trang thông báo V2 dùng dữ liệu cửa sổ gần đây của API hiện tại
  và dùng chung luồng đánh dấu với chuông.
- **Cộng đồng và DOP News** vẫn chỉ có mẫu giao diện; không tạo trang có dữ
  liệu hoặc nút thao tác giả.

### V1 phone shell continuity (approved 2026-12-26)

The viewport shell joins the header, route surface and visible bottom navigation or purchase rail. Below 768px only, reserve the measured bottom control footprint without its extra outer 8px gutter. Keep safety-area measurement, hidden keyboard states and independent V3/V43 styles intact. Catalog, PDP decision surface and Deals shelves follow the full-width rail; the linked-store banner joins the directory panel. Preserve nested product, store and empty-state cards and inner content padding. Desktop/tablet retain the established card treatment. Verify both short and scrolling states, including the last interactive content above fixed purchase controls.

### V1 mobile icon-first shopping controls (2026-12-26)

Use the Product List toolbar as the reference: title on the left; quick commands (category, sort, filter and refresh) as purpose-specific 44px-minimum icon targets on the right, with accessible names, selected-state cues and full labels/counts in the opened list. Search keeps a searchable input. Keep labeled primary actions, form fields, critical status/errors and meaningful segmented choices where icons would obscure intent. Hide redundant subtitles on phones, not the user’s financial or fulfillment information.

Use one compact product card hierarchy: artwork first, badge on artwork, seller identity and sale unit, current/old price, then an aligned basket action. Single add icon for an absent exact SKU/unit; quantity stepper for that exact existing basket line. Preserve stock limits and seller/group permissions, stale-offer checks, touch targets, accessible product title and real packshot proportions. Do not display an aggregate quantity as one selected pack. The V1 phone PDP uses the same semantics in one purchase rail. Buy now reviews the exact existing selected-unit quantity (or one new unit when absent); it never silently adds a further item. Gallery is full-width on clean paper, with original package art/shadows; favorite sits at the top-right above the zoom action at the bottom-right. The 44px product information disclosure is a compact ruled row, expanded content remains available on demand. The purchase rail uses equal slots for the add/quantity control and purchase CTA with matched height and stable centering across cart states. Feedback sits above the measured rail, keeping the favorite and purchase controls reachable. Desktop and V3/V43 keep their own presentation and established flows.
