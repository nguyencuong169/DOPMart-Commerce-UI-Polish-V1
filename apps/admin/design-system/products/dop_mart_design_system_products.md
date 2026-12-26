# DOP Mart Design System — Quản lý sản phẩm & Kho hàng

## Sản phẩm & Kho (2026-12-20)
- Sửa thông tin SKU không ghi tồn. Chỉ cho nhập tồn ban đầu khi tạo mới; phiếu nhập và điều chỉnh tồn quản lý số lượng sau đó. SKU đã có phải để trống cột tồn khi nhập XLSX.
- Tách trạng thái kinh doanh và hàng khả dụng. Định mức so với tồn vật lý, không dùng tồn khả dụng để đặt lượng cần nhập.
- Từng vai trò chỉ thấy thao tác được phép. Ngừng bán nằm trong chi tiết, có xác nhận và không xóa lịch sử.
- Mobile dùng bộ lọc thu gọn và thẻ SKU ngắn, desktop tự tính số dòng hoàn chỉnh bên dưới tiêu đề bảng.


Tài liệu đặc tả hệ thống thiết kế (**Design System**) chuẩn hóa cho **DOP Mart Admin** (trọng tâm tại màn hình **Quản lý sản phẩm & Kho hàng** và áp dụng đồng bộ cho **Dashboard Tổng quan**, **Đơn hàng**, **Khách hàng**, **Báo cáo**), theo ngôn ngữ **Cyber POS Receipt** kết hợp khả năng tự động co giãn chiều cao và thao tác kho nhanh.

---

## 1. Triết lý & Đặc trưng Giao diện

* **Định vị:** Trạm kiểm soát danh mục SKU, tồn kho và nhập hàng nhanh cho cửa hàng tiện lợi & ăn vặt **DOP Mart** (*"Small Money, Big Happiness"*).
* **Đặc điểm nhận diện chính:**
  1. **Biên lai kỹ thuật số (`receipt-ticket` & `pos-alert-bar`):** Nền tối `#090C10` kết hợp lưới chấm kỹ thuật `18px`, cạnh trái `4px solid` theo ngữ cảnh và **3 cạnh còn lại (`top`, `right`, `bottom`) dùng `1.5px dashed`** chuyển đậm hơn khi hover.
  2. **Nhận diện thị giác bằng hình ảnh SKU lớn:** Ảnh sản phẩm hiển thị `68×68px` trên bảng desktop, `64×64px` trên thẻ mobile và mở rộng chiếm không gian phía dưới trong **Right Panel** để nhân viên nhận diện nhanh mặt hàng.
  3. **Tự động giãn chiều cao & Fit số dòng (`AUTO`):** Khu vực `[DANH_MUC_SAN_PHAM_VA_TON_KHO]` giãn lấp đầy phần chiều cao còn lại trong khung nhìn và tự tính số lượng SKU/trang phù hợp với chiều cao hiện tại (trừ khi người dùng chọn thủ công số SKU/trang).
  4. **Thao tác kho & dữ liệu hàng loạt:** Hỗ trợ nhập bổ sung nhanh theo định mức đề xuất, bật/tắt trạng thái bán, xóa SKU, chỉnh sửa chi tiết trong **Right Panel**, và **Import / Edit hàng loạt qua XLSX** có xem trước trước khi áp dụng.

---

## 2. Bảng Màu & Design Tokens

### 2.1. Bề mặt & Nền (Surfaces)

| Token | Giá trị | Vai trò sử dụng |
| :--- | :--- | :--- |
| `--bg-pos` | `#090C10` | Nền tổng thể không gian làm việc POS |
| `--surface-pos` | `#10151D` | Bề mặt thẻ biên lai (`.receipt-ticket`), Right Panel, Modal XLSX, Combobox |
| `--surface-elev` | `#151C27` | Nút hành động, thẻ sản phẩm mobile, ô xem trước upload |
| `--surface-pill` | `#1A2331` | Nhãn phím tắt `/`, pill phụ trợ |

### 2.2. Đường viền & Viền nét đứt (Borders & Dashed Edges)

| Token | Giá trị | Vai trò sử dụng |
| :--- | :--- | :--- |
| `--line-crisp` | `#2A3546` | Viền ô tìm kiếm, ô nhập liệu, đường phân cách bảng & thanh phân trang |
| `--line-bright` | `#3F4E66` | Viền nút, khung ảnh sản phẩm, vạch phân tách sidebar |
| `--line-neon` / `--line-neon-hover` | `rgba(74, 222, 128, 0.27)` → `0.62` | 3 cạnh viền nét đứt mặc định & hover của khối/thẻ tông xanh neon |
| `--line-amber` / `--line-amber-hover` | `rgba(251, 191, 36, 0.28)` → `0.64` | 3 cạnh viền nét đứt mặc định & hover của khối/thẻ cảnh báo tồn thấp |
| `--line-coral` / `--line-coral-hover` | `rgba(255, 107, 87, 0.28)` → `0.64` | 3 cạnh viền nét đứt mặc định & hover của thanh cảnh báo gấp / hết hàng |
| `--line-sky` / `--line-sky-hover` | `rgba(56, 189, 248, 0.28)` → `0.62` | 3 cạnh viền nét đứt mặc định & hover của KPI giá trị tồn kho |

### 2.3. Chữ & Màu trạng thái (Text & Semantic Colors)

| Token | Giá trị | Vai trò sử dụng |
| :--- | :--- | :--- |
| `--text-ink` | `#FFFFFF` | Tên sản phẩm, số liệu KPI, giá bán, tiêu đề chính |
| `--text-sub` | `#D8E1F0` | Nội dung bảng, nhãn trường form, mục điều hướng |
| `--text-dim` | `#9AA7BD` | Mã SKU, phụ đề, số trang, chú thích |
| `--neon` | `#4ADE80` | Nút hành động chính (`+ Thêm sản phẩm mới`, `+ Đăng ký SKU`), trạng thái `Đang bán`, nhập kho nhanh |
| `--amber` | `#FBBF24` | Trạng thái `Tồn thấp (<50%)`, nút `+ Nhập mã cần gấp`, badge cảnh báo |
| `--coral` | `#FF6B57` | Cảnh báo ưu tiên cao, `Hết hàng` / `Ngưng bán`, nút `Xóa`, badge số lượng cần nhập gấp |
| `--sky` | `#38BDF8` | Badge danh mục sản phẩm, KPI giá trị tồn kho ước tính |

---

## 3. Typography & Thang Tỷ Lệ Chữ

* **Font Sans:** `"Be Vietnam Pro"` (`500`, `600`, `700`, `800`) cho tiêu đề, tên sản phẩm, nhãn bộ lọc và form.
* **Font Mono:** `"JetBrains Mono"` (`600`, `700`, `800`) kèm `font-variant-numeric: tabular-nums` (`tnum`) cho mã SKU, số liệu KPI, giá tiền, mức tồn kho (`stock / target`), phân trang và nội dung XLSX.

| Biến | Kích thước | Thành phần áp dụng |
| :--- | :--- | :--- |
| `--fs-2xl` | `24px` | Tiêu đề chính trang (`Quản lý sản phẩm & Kho hàng`, `Tổng quan vận hành DOP Mart`) |
| `--fs-xl` | `22px` | Con số KPI lớn trên 4 thẻ chỉ số |
| `--fs-lg` | `15px` | Tiêu đề khối `[DANH_MUC_SAN_PHAM_VA_TON_KHO]` và tiêu đề Right Panel / Modal |
| `--fs-md` | `14px` | Cỡ chữ nền chuẩn, tên sản phẩm trong bảng/thẻ |
| `--fs-sm` | `13px` | Ô tìm kiếm, ô nhập liệu form, nội dung bảng, mục điều hướng |
| `--fs-xs` | `12px` | Nút `.pos-btn`, combobox `.pos-select`, thông tin phân trang, xem trước XLSX |
| `--fs-2xs` | `11px` | Mã `KPI_01 // SKU`, chip bộ lọc `.pos-chip`, nút thao tác `.act-btn`, nhãn Bottom Nav |

---

## 4. Navigation Bar & Điều Hướng Dùng Chung (Cross-Page Standard)

Mọi trang trong hệ thống quản trị **DOP Mart** (**Dashboard Tổng quan**, **Quản lý sản phẩm & Kho hàng**, **Đơn hàng**, **Khách hàng**, **Báo cáo**) đều sử dụng **cùng một cấu trúc Navigation Bar** để giữ sự nhất quán khi chuyển đổi giữa các màn hình:

### 4.1. Danh sách mục điều hướng chuẩn (`.pos-nav`)

1. **Tổng quan** (`data-nav="Tổng quan"`) — màn hình tổng hợp doanh thu, đơn hàng và cảnh báo vận hành.
2. **Sản phẩm & Kho** (`data-nav="Sản phẩm & Kho hàng"`) — danh mục SKU, tồn kho, nhập nhanh & XLSX, kèm badge số lượng mã cần xử lý (`.nav-badge`).
3. **Đơn hàng** (`data-nav="Đơn hàng"`) — theo dõi và duyệt/hoàn tất hóa đơn tại quầy/app.
4. **Khách hàng** (`data-nav="Khách hàng"`) — danh sách & lịch sử mua hàng của khách.
5. **Báo cáo** (`data-nav="Báo cáo"`) — phân tích xu hướng bán hàng và hiệu quả tồn kho.

### 4.2. Quy tắc ẩn / hiện & Drawer trên Desktop, Tablet và Mobile

* **Desktop (`>= 1260px`):** Sidebar trái rộng `248px` (`--sidebar-w`), hiển thị đầy đủ thương hiệu, 5 mục điều hướng + badge và khối chân trang. Người dùng có thể bấm nút toggle trên Topbar để thu gọn sang rail (`74px`, `--sidebar-rail-w`) hoặc mở rộng lại bất kỳ lúc nào.
* **Màn hình trung bình (`861px – 1259px`):** Tự động chuyển sang rail gọn `74px` (`.sidebar-auto-rail`) chỉ giữ icon và badge để nhường diện tích làm việc; rê chuột vào sidebar sẽ tạm mở rộng (`248px`) và có thể khóa trạng thái mở/thu gọn từ Topbar.
* **Mobile (`<= 860px`):**
  * **Slide-over Navigation Drawer (`#posSidebar` + `#posDrawerBackdrop`):** Trượt từ cạnh trái với chiều rộng `min(276px, 84vw)`, có lớp nền mờ, nút đóng nhanh `✕` (`.drawer-close-btn`) và **tự động đóng** khi chọn một mục điều hướng, thay đổi kích thước lên desktop, hoặc nhấn `Esc`.
  * **Mobile Bottom Navigation & Bottom Menu Sheet:** Trên trang sản phẩm hỗ trợ thanh điều hướng cố định dưới đáy (`.mobile-bottom-nav`) và ngăn menu trượt lên từ đáy (`.bottom-menu-sheet`) để thao tác kho nhanh một tay.

---

## 5. Kiến Trúc Bố Cục & Thành Phần Cốt Lõi

### 5.1. Topbar (`#pos-topbar`)

* Nút toggle điều hướng/sidebar, ô tìm kiếm nhanh (`/` để focus), chip trạng thái `POS_01`, nút thao tác nhanh và hồ sơ quản trị viên.

### 5.2. Thanh Cảnh Báo Gấp & 4 Thẻ KPI

* **Thanh cảnh báo (`#urgentAlertBar`):** Hiển thị tổng số mã tồn thấp/hết hàng kèm nút lọc nhanh **Lọc cần nhập gấp** và **Nhập bổ sung ngay**.
* **4 Thẻ KPI (`#pos-kpis`):**
  1. **Tổng mã sản phẩm** (`#kpiTotalSku`) — bấm để lọc `Tất cả`.
  2. **Tồn thấp / Hết hàng** (`#kpiLowSku`) — bấm để lọc `Cần nhập gấp`.
  3. **Mã hàng hết sạch** (`#kpiOutSku`) — bấm để lọc `Hết hàng`.
  4. **Giá trị tồn kho ước tính** (`#kpiStockValue`) — tổng `price * stock` theo thời gian thực.

### 5.3. Danh Mục Sản Phẩm & Tồn Kho (`#catalogSection`)

* **Tự động fit chiều cao (`computeAutoFitPageSize()` & `applyResponsiveCatalogFit()`):** Khi `pageSizeMode === 'auto'`, khối danh mục giãn `flex: 1 1 auto` và tự tính số dòng hiển thị theo chiều cao khung nhìn thực tế; đổi sang thủ công khi người dùng chọn 5, 8 hoặc 12 SKU. Bản Admin hiển thị lựa chọn “Tự vừa màn hình” kèm số SKU hiện tại khi dùng chế độ tự động, lưu chế độ đã chọn khi mở lại trang và hiển thị dải kết quả chính xác.
* **Bộ lọc & Sắp xếp đồng bộ:**
  * Chip nhanh: `Tất cả`, `Cần xử lý ngay`, `Tồn thấp (<50%)`, `Hết hàng`, `Đang bán`.
  * Combobox (`.pos-select` tùy biến mũi tên SVG + `color-scheme: dark`): lọc danh mục (`Đồ uống`, `Snack`, `Bánh kẹo`, `Mì & ăn liền`, `Đồ khô`, `Combo`), lọc trạng thái, sắp xếp (`Ưu tiên nhập gấp`, `Tồn kho: Thấp đến cao`, `Giá bán: Cao đến thấp`, `Tên sản phẩm: A → Z`).
* **Dữ liệu mỗi SKU:** Dùng tên danh mục lấy từ catalog thay cho mã nội bộ, ghi rõ giá trên đơn vị cơ sở và tách lượng khả dụng, tồn vật lý, đang giữ và định mức. Chỉ hiện nút nhập đề xuất khi còn thiếu so với định mức tồn vật lý, không có nút “+0”.
* **Thao tác trực tiếp trên từng SKU:** Bấm tên để mở chi tiết (hỗ trợ bàn phím), dùng “Sửa” để mở Right Panel và “Xóa” để ngừng bán qua hộp xác nhận. Khi thất bại lúc Làm mới, giữ dữ liệu đã tải nhưng phải báo đó là dữ liệu cũ và hiện thời điểm gần nhất nếu có.

### 5.4. Right Panel & Modal Import / Edit Hàng Loạt XLSX

* **Right Panel (`#productRightPanel`):** Trượt từ phải sang với 2 chế độ **Chi tiết SKU** và **Đăng ký / Cập nhật** (hỗ trợ tải ảnh lên hoặc dùng ảnh nhận diện theo danh mục; trên desktop ảnh hiển thị rộng ở phần không gian bên dưới).
* **Nhập hàng loạt:** Tải mẫu và chọn trực tiếp tệp `.xlsx`. Xem trước từng dòng theo số dòng Excel, phân loại **Cập nhật** / **Thêm mới**, rồi xác nhận qua modal chung.

---

## 6. Quy Chuẩn Mobile (`<= 860px`) & Phím Tắt

* **KPI Strip & Touch Cards:** Dải KPI chuyển sang cuộn ngang `scroll-snap-type: x mandatory`, bảng chuyển thành danh sách thẻ cảm ứng `.m-prod-card`, kết hợp **Mobile Bottom Navigation** và ngăn menu trượt lên từ đáy (`#mobileBottomMenu`) / drawer điều hướng.
* **Thao tác phụ trên mobile:** Đặt lại bộ lọc, làm mới và nhập tệp XLSX nằm chung trong sheet “Thêm thao tác” ở header. Giữ tìm kiếm và Thêm sản phẩm trực tiếp. Nhãn danh mục / trạng thái / sắp xếp đứng ngoài ô chọn để không cắt mất tên bộ lọc.
* **Phím tắt hỗ trợ:** Nhấn `/` để focus ô tìm kiếm; nhấn `Esc` để đóng Right Panel, Drawer/Bottom Menu hoặc XLSX Modal.

### Chi tiết và nhập XLSX
- Panel Chi tiết hiển thị các quy cách bán thực tế: tên, hệ số quy đổi, giá riêng và quy cách mặc định. Không nhân giá đơn vị để thay cho giá lốc/vỉ/thùng.
- XLSX cập nhật SKU chỉ đổi giá và (nếu có nhập) tên quy cách cơ sở. Quy cách bổ sung, ảnh quy cách, tồn kho, giá vốn hiện có và trạng thái bán không được gửi lại từ bản xem trước. Ô định mức bỏ trống giữ giá trị hiện tại. Combo dùng màn hình quản lý riêng.
- Dùng chính file mẫu .xlsx để nhập. Đọc sheet “Nhap san pham” (hoặc sheet dữ liệu hiển thị đầu tiên nếu dùng file riêng), tối đa 500 dòng / 5 MB. Giữ mô tả nhiều dòng và số dòng Excel. Không nhập công thức hoặc CSV.

- Nếu mất phản hồi, tạm dừng và hiển thị số dòng chưa xác nhận. Thử lại ngay trong hộp thoại hoặc chọn lại nguyên tệp .xlsx chưa chỉnh sửa; dòng đã lưu trả về SKU cũ, không cập nhật hoặc cộng tồn lần nữa. Tệp đã sửa/lưu lại là lượt nhập mới.

- Hộp thoại nhập Excel luôn có một CTA chính theo bước: chọn tệp, nhập các dòng hợp lệ, thử lại hoặc đóng kết quả. Bảng desktop ghim tiêu đề cột; mobile trình bày toàn bộ dữ liệu mỗi dòng dưới dạng thẻ, không cuộn ngang. Kết quả và số dòng chưa xác nhận nằm trên danh sách, CTA ở chân hộp thoại.

- Danh sách ưu tiên đối chiếu giá cơ sở và tồn khả dụng: giá căn phải trên desktop, tác vụ nhập thiếu tồn có nhấn amber. Panel chi tiết nhóm ảnh, giá và nhận diện SKU, tiếp theo là các số tồn và giá từng quy cách. Giữ nút chỉnh sửa hoặc nhập kho là hành động chính theo quyền; ngừng bán vẫn đi qua xác nhận.
- Form Thêm/Sửa chia nhóm thông tin, giá/quy cách, tồn/trạng thái và ảnh. Giá và tồn hiển thị theo cặp trên mobile, gợi ý giá đặt sát trường giá, mỗi quy cách có nhãn riêng, ảnh là preview nhỏ. Nút lưu ở chân panel, không cuộn cùng nội dung.


### Điều chỉnh phiếu nhập đã ghi kho
Dùng PosSelect để chọn cập nhật giá vốn hiện hành hoặc hiệu chỉnh giá nhập sai. Nút Xem tác động mở PosModalSheet màu cảnh báo với số lượng tồn/giữ hàng, giá vốn, giá bán cơ sở, chênh lệch giá trị tồn và lợi nhuận. Quay lại hoặc Escape giữ bản nháp, không ghi dữ liệu. Chỉ xác nhận sau khi API đối soát dữ liệu; không cho lưu chế độ hiệu chỉnh khi không đủ chứng cứ. Chi tiết phiếu hiển thị lịch sử điều chỉnh giá vốn hàng bán; báo cáo giữ giá vốn gốc và giá vốn sau điều chỉnh.

### Báo cáo đối soát SKU
Giữ nhóm tab, kỳ báo cáo và thao tác xuất Excel của Báo cáo. Hiển thị 3 KPI (tiền hàng thuần / giá vốn hiệu lực / lãi lỗ), chỉ rõ tổng kỳ không phụ thuộc bộ lọc, dùng màu sky/neon/coral/amber đúng nghĩa. Dùng bảng trên desktop và thẻ trên mobile; chi tiết SKU mở `PosRightPanel` có số liệu dòng bán, bút toán giá vốn và link đúng đơn/phiếu. Thiếu dữ liệu hiển thị rõ, không dùng giá hiện hành để thay thế snapshot.
