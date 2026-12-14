# Lịch sử phiên bản DOP Mart

Các bảng dưới đây đối chiếu 40 phiên bản đã lưu của DOP Mart trên ChatGPT Sites với commit nguồn tương ứng. Mô tả dựa trên thay đổi giữa các commit. Thời gian trong bảng là thời gian commit theo giờ Việt Nam.

- `site-v01` đến `site-v30` trỏ đến các commit gốc, giữ nguyên SHA và quan hệ cha–con.
- Bản 1–24 dùng HTML tĩnh. Từ bản 25, mã nguồn ứng dụng nằm trong `src/` và bản HTML tham chiếu nằm trong `public/`.
- Bản 30 là mốc di chuyển ban đầu. Commit bổ sung tài liệu trên `main` thuộc riêng đợt di chuyển GitHub.

| Bản Sites | Thời gian commit | Commit nguồn | Thay đổi | Mã liên quan |
| --- | --- | --- | --- | --- |
| 01 | 12/12/2026 18:00 | [`556e01a`](https://github.com/nguyencuong169/DOPMart-Sites/commit/556e01a1b1cf573fc19e810fa6bd2bd993cd2e68) | Khôi phục storefront HTML tĩnh; đồng bộ nền xanh cho các màn hình và ngăn kéo. Bản nguồn đã có ảnh, GIF, MP4 và gói tải ngoại tuyến. | `dist/index.html` |
| 02 | 12/12/2026 18:33 | [`259534c`](https://github.com/nguyencuong169/DOPMart-Sites/commit/259534ca30f8ea2008992f1fa6f45fa7321f8cc9) | Thêm danh mục mua sắm, sản phẩm mới, khuyến mãi, bán chạy, combo và voucher. Bổ sung giá giảm và áp mã qua giỏ. | `dist/index.html` |
| 03 | 12/12/2026 18:53 | [`d7a821d`](https://github.com/nguyencuong169/DOPMart-Sites/commit/d7a821d6ce3d542273dc8f3171c55ad7495cf04d) | Bỏ khung nền nặng quanh card, dùng dải điều hướng gọn hơn và đưa voucher về bố cục theo hàng. Lọc danh mục cập nhật trực tiếp lưới. | `dist/index.html` |
| 04 | 12/12/2026 23:05 | [`68cfa1e`](https://github.com/nguyencuong169/DOPMart-Sites/commit/68cfa1e35ab7f27b729a276f6798b98cb1039d31) | Đưa các bộ sưu tập lên trang chủ, thêm giá rút gọn, thông tin sản phẩm và bố cục ảnh combo so le. Tính danh sách bán chạy từ dữ liệu đơn thử nếu có. | `dist/index.html` |
| 05 | 12/12/2026 23:14 | [`7d3708c`](https://github.com/nguyencuong169/DOPMart-Sites/commit/7d3708c18e9927d9dda6a906b601cdd8b7d22047) | Tách trang chi tiết combo, bổ sung nút trước/sau, quay về danh sách, xem thành phần và thêm combo vào giỏ. | `dist/index.html` |
| 06 | 13/12/2026 01:34 | [`5cc8512`](https://github.com/nguyencuong169/DOPMart-Sites/commit/5cc851240dc8a23cbed548414399ec2bc73293f0) | Tối ưu card mobile: tên được xuống dòng, giá thẳng hàng, badge tách khỏi ảnh, hình nút nhỏ hơn vùng chạm 48 px. | `dist/index.html` |
| 07 | 13/12/2026 02:02 | [`f8a5040`](https://github.com/nguyencuong169/DOPMart-Sites/commit/f8a5040eca7f651b5906b6cc4686850cfa78fa8c) | Làm lại header, badge giỏ, bộ icon, hero và bố cục chi tiết theo kiểu showroom. Đồng bộ các điều khiển giỏ và điều hướng với giao diện mới. | `dist/index.html` |
| 08 | 13/12/2026 12:33 | [`41021b0`](https://github.com/nguyencuong169/DOPMart-Sites/commit/41021b00ad1f81277a4ba7f6c9e839518f6b0f0f) | Bổ sung icon bộ sưu tập và lối vào showroom. Để tên tự xuống dòng và dành riêng hàng dưới cho giá cùng nút thêm. | `dist/index.html` |
| 09 | 13/12/2026 12:47 | [`09b44ff`](https://github.com/nguyencuong169/DOPMart-Sites/commit/09b44ffef8ff72153c9972ded57a82c39fa220d6) | Dùng chung card cho danh mục và trang chủ, đưa ảnh vào bố cục showroom, bổ sung chọn số lượng trên desktop và lối chuyển tiếp /danh-muc/. | `dist/index.html`, `dist/danh-muc/index.html` |
| 10 | 13/12/2026 14:21 | [`eaacd0c`](https://github.com/nguyencuong169/DOPMart-Sites/commit/eaacd0c139b1d2220a1d98bec078b13cb5b516ec) | Căn giữa các hàng ít sản phẩm và giữ kích thước nội dung ổn định khi thanh cuộn xuất hiện. | `dist/index.html` |
| 11 | 13/12/2026 15:09 | [`84247bc`](https://github.com/nguyencuong169/DOPMart-Sites/commit/84247bc69c94405b51fa508d480b877b67d366f7) | Thêm khu khám phá dạng cuộn cho ba nhóm Mới, Khuyến mãi và Combo. Bổ sung tab, bộ chỉ vị trí và chuyển cảnh. | `dist/index.html` |
| 12 | 13/12/2026 15:35 | [`d4a0aa9`](https://github.com/nguyencuong169/DOPMart-Sites/commit/d4a0aa9a3521c566b3f39d17ab2656f7615387f9) | Tinh chỉnh hiệu ứng vào của từng card, bỏ bộ thanh tiến độ ở khu khám phá và khôi phục vị trí khi quay lại. | `dist/index.html` |
| 13 | 13/12/2026 16:04 | [`82c22f7`](https://github.com/nguyencuong169/DOPMart-Sites/commit/82c22f7bcecc5ff42889241b71d3f5ffa96c8b58) | Dùng tiêu đề nét viết cho các bộ sưu tập. Thêm chế độ xem thử hiệu ứng gương, nhịp chuyển động và kết hợp. | `dist/index.html` |
| 14 | 13/12/2026 16:35 | [`99142e3`](https://github.com/nguyencuong169/DOPMart-Sites/commit/99142e3120c6b0595066af0620df81415d765beb) | Tinh chỉnh trưng bày danh mục, chữ, phản chiếu ảnh và chuyển động nhẹ của bao bì. | `dist/index.html` |
| 15 | 13/12/2026 16:56 | [`8194506`](https://github.com/nguyencuong169/DOPMart-Sites/commit/81945065a8190093ec7790ab15f69a31be8d374e) | Chia tỷ lệ ảnh theo kích thước màn hình, khôi phục hình phụ khi rê chuột, đồng bộ artwork và cập nhật ảnh minh họa mobile. | `dist/index.html`, `dist/DOP-Mart-mobile.jpg` |
| 16 | 13/12/2026 17:13 | [`34363ba`](https://github.com/nguyencuong169/DOPMart-Sites/commit/34363ba3090844d4e732f77c57cd4720ee9b9d91) | Giữ hình combo trong phạm vi cột khi hover và đồng bộ nền xanh co giãn. Cập nhật ảnh minh họa mobile và combo. | `dist/index.html`, `dist/DOP-Mart-combo.jpg` |
| 17 | 13/12/2026 17:19 | [`29652ea`](https://github.com/nguyencuong169/DOPMart-Sites/commit/29652ea5e11b3d179c6ba270834883c767a6dc10) | Khôi phục gradient xanh của bản 1 và cập nhật lại ảnh minh họa. | `dist/index.html`, `dist/DOP-Mart-mobile.jpg`, `dist/DOP-Mart-combo.jpg` |
| 18 | 13/12/2026 20:42 | [`233fee9`](https://github.com/nguyencuong169/DOPMart-Sites/commit/233fee977fd65620c5eb35c98fbb86427f65aec5) | Tinh chỉnh dải bộ sưu tập trên mobile theo hàng và cột. Thêm số món trên combo, rút gọn giá và cải thiện thao tác vuốt ngắn. | `dist/index.html` |
| 19 | 13/12/2026 21:08 | [`f637e24`](https://github.com/nguyencuong169/DOPMart-Sites/commit/f637e244e7fa7b5c89cbb92cad91b0d48d3f435f) | Điều chỉnh cử chỉ khu khám phá trên màn hình hẹp: vuốt ngang chuyển nhóm, cuộn dọc và thu phóng giữ hành vi gốc. Thêm hỗ trợ cuộn ngang bằng bàn di chuột. | `dist/index.html` |
| 20 | 14/12/2026 07:26 | [`24ddd50`](https://github.com/nguyencuong169/DOPMart-Sites/commit/24ddd50fc41ebe92ae1eb63e4afe5047944725c7) | Tổ chức lại showroom theo danh mục và độ rộng màn hình. Bổ sung route theo loại, chỉ số trang theo vị trí cuộn và thứ tự xem chi tiết theo danh sách đã mở. | `dist/index.html` |
| 21 | 14/12/2026 08:11 | [`51402c3`](https://github.com/nguyencuong169/DOPMart-Sites/commit/51402c3d8ca155089210f66ab8f299b2647ae87a) | Làm mới hero và template chi tiết sản phẩm/combo. Sắp xếp lại phần mua, dung tích, thông tin sản phẩm, voucher và các điều khiển nhóm. | `dist/index.html` |
| 22 | 14/12/2026 10:11 | [`6ff509f`](https://github.com/nguyencuong169/DOPMart-Sites/commit/6ff509fdb29f196ab5340629fc40fede7137095b) | Thu gọn khoảng cách sản phẩm và combo, chỉnh tỷ lệ ảnh và thống nhất điều hướng bằng icon. | `dist/index.html`, `dist/DOP-Mart-combo.jpg` |
| 23 | 14/12/2026 11:00 | [`80dd298`](https://github.com/nguyencuong169/DOPMart-Sites/commit/80dd298cd91bf17119ec52ba82cc81c17afbf2da) | Hoàn thiện giai đoạn 1 luồng đặt hàng mẫu, mời nhóm qua liên kết, rao vặt và các tình huống thử trên desktop/mobile. | `dist/index.html`, `dist/DOP-Mart-responsive.html` |
| 24 | 14/12/2026 12:39 | [`8708fcd`](https://github.com/nguyencuong169/DOPMart-Sites/commit/8708fcdb2a087396d48c8b1b96ddbb7f285575fe) | Đưa đặt hàng nhóm thành màn hình riêng có danh sách thành viên và tóm tắt giỏ. Thêm quản lý nhiều nhóm và đổi tên nhóm/thành viên. | `dist/index.html` |
| 25 | 14/12/2026 14:47 | [`9dbd054`](https://github.com/nguyencuong169/DOPMart-Sites/commit/9dbd0549b830be3b908e9a9a6db424e04484eb4a) | Chuyển từ HTML tĩnh sang Vue 3, TypeScript, Vite và GSAP. Tách dữ liệu, component, ảnh và bài test; chuyển bản HTML lịch sử vào public/. | `src/App.vue`, `src/domain/`, `tests/`, `package.json` |
| 26 | 14/12/2026 15:07 | [`cd64b8f`](https://github.com/nguyencuong169/DOPMart-Sites/commit/cd64b8fc6f8e4f00c1595d4fc33b8c80d8399f34) | Thêm trang giới thiệu, hỏi đáp, đăng nhập và đăng ký mô phỏng. Chuẩn hóa form, template chi tiết, bộ điều khiển dùng chung và bài test validation. | `src/pages/`, `src/forms/`, `src/templates/`, `tests/forms.test.ts` |
| 27 | 14/12/2026 15:27 | [`aafed38`](https://github.com/nguyencuong169/DOPMart-Sites/commit/aafed38472f038364d5cd3be67ef97a9399fb2d0) | Dùng Reka UI cho drawer và nhóm điều khiển. Tách tìm kiếm, voucher và các trường form thành component, mở rộng kiểm thử. | `src/components/DrawerPanel.vue`, `src/components/SearchDrawer.vue`, `src/components/VoucherOptions.vue` |
| 28 | 14/12/2026 15:59 | [`e8ab9a3`](https://github.com/nguyencuong169/DOPMart-Sites/commit/e8ab9a355e37b046cc34d9262db1818ad0761200) | Thêm hiệu ứng vào và chuyển sản phẩm trước/sau theo hướng. Dùng chung nút quay lại và chỉnh bố cục điều khiển ở trang chi tiết. | `src/storefront/productEntry.ts`, `src/templates/ProductDetailTemplate.vue` |
| 29 | 14/12/2026 16:25 | [`7accfb8`](https://github.com/nguyencuong169/DOPMart-Sites/commit/7accfb8209a2939ff5e0c75a911edffe81bc5c73) | Điều hướng desktop có icon và nhãn. Danh mục dùng thanh icon dọc ở màn hình hẹp; đường dẫn xem tất cả trên trang chủ chuyển theo bộ sưu tập đang hiển thị. | `src/App.vue`, `src/storefront.css`, `src/storefront/controller.js` |
| 30 | 14/12/2026 17:20 | [`4c9c733`](https://github.com/nguyencuong169/DOPMart-Sites/commit/4c9c733c33aec46d690e0dde77531f0273e20b80) | Tối ưu card mobile, giữ nút thêm 44 px, đặt badge dưới ảnh, chuyển danh mục về góc dưới phải và dùng icon cho bộ lọc tìm kiếm. Bổ sung ảnh, quy cách và số lượng thành phần combo, cùng nền theo màu các món. | `src/components/ProductCard.vue`, `src/storefront.css`, `src/storefront/controller.js` |

## Từ bản 31

Các mã dưới đây là commit nguồn trên Sites. Bản 37 và 38 được lưu làm bước trung gian. Bản 39 chứa cả hai thay đổi.

| Bản | Giờ Việt Nam ngày 14/12/2026 | Commit | Nội dung |
| --- | --- | --- | --- |
| 31 | 17:45 | `87211c9` | Khôi phục bộ lọc dọc trên màn hình hẹp. |
| 32 | 17:53 | `712237b` | Giảm công việc dựng giao diện và đặt focus khi mở tìm kiếm. |
| 33 | 18:07 | `534af52` | Thu gọn điều hướng, vẽ mũi tên ở trang chi tiết và ghi quy ước Vue. |
| 34 | 19:17 | `b2e8428` | Khôi phục cách trình bày sản phẩm từ v24 và mở rộng bố cục sát mép màn hình. |
| 35 | 19:30 | `b88f017` | Căn giữa menu chính, chỉnh hiệu ứng tiêu đề, bộ lọc đáy và liên kết văn phòng. |
| 36 | 19:51 | `a0726c4` | Đặt lối tắt dưới header mobile, chỉnh mũi tên, số lượng và chuyển cảnh. |
| 37 | 21:29 | `ef80fd5` | Sửa vùng chạm, lịch sử checkout và điều khiển mua hàng trên màn hình hẹp. |
| 38 | 21:32 | `23a8218` | Tách chuyển cảnh, định tuyến, Pinia, lớp truy cập dữ liệu và CSS. |
| 39 | 21:36 | `0a4b7f1` | Bổ sung kịch bản nghiệm thu và báo cáo QA. Giao diện giống v38. |
| 40 | 23:19 | `4779f01` | Đồng bộ tiêu đề, mũi tên và điều hướng. Giữ bộ sưu tập khi xoay màn hình. |

## Bản 40 · Điều hướng và tiêu đề sản phẩm

Phát triển từ v39, giữ bố cục, ảnh và thời lượng chuyển cảnh của bộ sưu tập. Menu desktop giữ icon trên nhãn. Thêm nét mũi tên SVG ở ba liên kết trang chủ và lối tắt văn phòng. Tiêu đề danh mục và bộ sưu tập dùng Dancing Script cục bộ. Các tab danh mục nằm bên phải tiêu đề trên desktop, giữa mép trái trên mobile và ở đáy trên màn hình thấp. Sửa giá xuống dòng ở 320 px và giữ lựa chọn khi xoay màn hình. Trang đối chiếu bổ sung Khuyến mãi và Combo.

Đã kiểm tra bản dựng, 13 kiểm thử tự động, lọc bằng bàn phím, liên kết ba bộ sưu tập, Quay lại, chuyển sản phẩm và hiển thị ở 320 × 568, 390 × 844, 844 × 390 và 1440 × 900 trên Chromium. Chưa kiểm tra thiết bị thật. Báo cáo QA-v39.md thuộc phiên bản trước, bao gồm so sánh hình ảnh với v36 trước khi thay mũi tên.

## Bản 41 · Thông báo biểu mẫu

Bổ sung nội dung lỗi riêng cho mã giảm giá, xác nhận mật khẩu, người nhận và thông tin liên hệ. Trường chọn dùng động từ “chọn”. Thêm kiểm thử câu thông báo khi trường bắt buộc để trống.

## Bản 42 · Khám phá sản phẩm và giá combo

- Sản phẩm mới dùng bộ lọc Mới về trong danh mục. Đặt Khuyến mãi và Combo cạnh Sản phẩm. Từ Khuyến mãi có thể chuyển qua lại giữa món và mã giảm giá.
- Danh sách combo cuộn trong vùng riêng, giữ vị trí khi quay lại. Mở mẫu Danh sách combo và Combo Chia cùng team trong DOP-Mart-responsive.html để đối chiếu các kích thước.
- Bảng giá dùng giá bán lẻ hiện tại của từng món. Phân bổ chênh lệch theo tỷ lệ, làm tròn theo phần dư lớn nhất để tổng luôn khớp giá một combo trước voucher. Khi kết nối admin, ưu tiên giá phân bổ do API trả về nếu có.

## Xem lại một bản

Dùng `git show site-v30` để xem bản 30. Dùng `git diff site-v29 site-v30` để so sánh hai bản. Trong bản 1–24, mở `dist/index.html` của tag tương ứng. Từ bản 25 trở đi, xem hướng dẫn Vite trong [README.md](README.md) ở tag tương ứng.

Mã nguồn và tài sản trong Git đi cùng từng tag. Quyền truy cập Sites, bản triển khai đang chạy và dữ liệu giỏ/đơn thử lưu trong trình duyệt do nền tảng tương ứng quản lý.
