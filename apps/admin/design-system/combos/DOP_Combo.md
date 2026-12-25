# DOP Mart Design System — Quản lý Khuyến mãi, Gói Combo & Logic Tính Bill / Doanh Thu

Tài liệu đặc tả **Design System** và **kiến trúc nghiệp vụ khuyến mãi & gói Combo** cho màn hình **Quản lý Khuyến mãi & Combo (`dop_mart_promotions_cyber_pos_receipt.html`)** theo phong cách **Cyber POS Receipt** của hệ thống **DOP Mart** (*"Small Money, Big Happiness"*).

## 1. Kiến Trúc Điều Hướng: Nên Gộp Combo Với Khuyến Mãi Hay Tách Menu Riêng?

* **Quyết định thiết kế:** **Gộp chung trong phân hệ `Khuyến mãi & Combo` (sử dụng thanh chuyển đổi 2 tab ngay đầu workspace: `Mã giảm giá & Lễ hội` | `Gói Combo POS`)**, không tách thành mục điều hướng cấp 1 riêng trên Sidebar.
* **4 Lý do cốt lõi cho trạm bán lẻ POS (`POS_01`):**
  1. **Giữ gọn thanh điều hướng:** Sidebar duy trì đúng **5 phân hệ cốt lõi** (`Tổng quan`, `Sản phẩm & Kho hàng`, `Đơn hàng`, `Khuyến mãi & Combo`, `Báo cáo`), tương thích 1-1 với thanh **Bottom Nav 5 nút** trên thiết bị di động.
  2. **Thống nhất Engine chống chồng ưu đãi:** Khi nằm cùng một bộ máy tính giá, POS dễ dàng kiểm soát quy tắc *hóa đơn đã mua theo giá Combo thì mặc định không cộng dồn thêm mã giảm giá toàn đơn* (`allowStackPromo = false`), tránh thất thoát biên lợi nhuận.
  3. **Hạch toán Doanh thu thuần nhất quán:** Tổng chiết khấu từ cả **Voucher sự kiện** lẫn **Gói Combo** đều quy về một sổ cái giảm trừ để tính **Doanh thu thuần (`Net Revenue`)** trên Dashboard.
  4. **Trải nghiệm tìm kiếm một cửa:** Thu ngân chỉ cần nhấn phím `/` là tra cứu đồng thời cả mã voucher (`XMAS2026`, `WELCOME20`) lẫn mã gói Combo (`CMB-SANG-01`).

---

## 2. Logic Đóng Gói Combo, Phân Bổ Giá Từng Món & Thời Gian Available

### 2.1. Cấu Trúc Đóng Gói Nhóm Sản Phẩm (`Combo Bundle`)
* Một gói Combo gồm **tối thiểu 2 dòng SKU** lấy từ danh mục hàng hóa POS, mỗi dòng kèm số lượng định mức $Q_i \ge 1$ và bán theo **Giá trọn gói (`ComboPrice`)** thấp hơn tổng giá bán lẻ niêm yết (`TotalRetail`).
* **Tính suất Combo khả dụng tự động theo tồn kho:**
  $$
  \text{AvailableSets} = \min_{i \in \text{Combo}} \left\lfloor \frac{\text{Stock}_i}{Q_i} \right\rfloor
  $$
  Khi bất kỳ SKU thành phần nào hết hàng ($\text{AvailableSets} = 0$), gói Combo tự động khóa bán trên POS để tránh bán vượt tồn.

### 2.2. Logic Giảm Giá Cho Từng Món Trong Combo (`Pro-rata Discount Allocation`)
Để xuất biên lai `80mm` minh bạch từng dòng hàng, trừ tồn kho đúng từng SKU và tính chính xác doanh thu theo từng nhóm danh mục (ví dụ tách riêng doanh thu *Đồ uống* vs *Mì ly* trong cùng một Combo), tổng tiền giảm của Combo ($\Delta = \text{TotalRetail} - \text{ComboPrice}$) được **phân bổ theo tỷ trọng giá bán lẻ từng món**:

$$
\text{LineGross}_i = P_i \times Q_i, \qquad \text{TotalRetail} = \sum_{k=1}^{m} \text{LineGross}_k
$$

$$
\text{LineDiscount}_i = \text{Round}\!\left(\Delta \times \frac{\text{LineGross}_i}{\text{TotalRetail}}\right), \qquad \text{LineNet}_i = \text{LineGross}_i - \text{LineDiscount}_i
$$

* **Xử lý sai số làm tròn:** Món cuối cùng trong danh sách nhận phần chênh lệch còn lại ($\text{LineDiscount}_m = \Delta - \sum_{i=1}^{m-1} \text{LineDiscount}_i$) để đảm bảo $\sum_{i=1}^{m} \text{LineNet}_i \equiv \text{ComboPrice}$ tuyệt đối đến từng đồng.
* **Ví dụ thực tế (`CMB-SANG-01`):**
  * *Mì ly Hảo Hảo (`12.000đ`)* + *Trà Ô Long C2 (`12.000đ`)* $\Rightarrow$ Tổng giá lẻ `24.000đ`, Giá Combo `20.000đ` (Tiết kiệm `4.000đ`).
  * Hệ thống phân bổ: Mì ly giảm `2.000đ` $\rightarrow$ còn `10.000đ`; Trà C2 giảm `2.000đ` $\rightarrow$ còn `10.000đ`. Tổng bill in ra đúng `20.000đ`.

### 2.3. Kiểm Soát Thời Gian Available Của Combo
Mỗi gói Combo hỗ trợ 2 lớp thời gian hoạt động đồng thời:
1. **Khoảng ngày hiệu lực (`startDate` $\rightarrow$ `endDate`):** Ví dụ mở bán theo mùa lễ hội `15/12/2026 – 25/12/2026`.
2. **Khung giờ mở bán trong ngày (`dailyHours`):** Ví dụ *Combo Bữa Sáng `06:00 – 10:30`*, *Combo Xế Chiều `13:30 – 22:00`*. Ngoài khung giờ này, trạng thái hiển thị `Theo khung giờ` để thu ngân nhận biết.

### 2.4. Bật / tắt bán trong Admin hiện hành

- Hai màn hình **Combo bán** và **Khuyến mãi → Ưu đãi trong combo** dùng chung thao tác trạng thái. Tắt bán chỉ chuyển sang “Tạm ngừng”, giữ combo trong danh sách, không ghi giá, tồn kho, số đã bán hoặc dữ liệu đơn.
- Tắt bán vẫn được phép khi giá SKU thành phần đã thay đổi. Với combo cấu hình tỷ lệ giảm từng món, nếu tổng giá không còn khớp, **Bật bán** bị chặn và hướng dẫn chỉnh giá tại **Combo bán**. Sau khi sửa giá, người vận hành chủ động bật lại. Lịch bán, tồn khả dụng và hạn mức vẫn do máy chủ áp dụng.
- Bản ghi không còn hoạt động ở cấp lưu trữ (`isActive=false`) không được bật lại bằng công tắc bán. Không suy đoán bản ghi cũ là tạm ngừng chỉ từ nhãn trạng thái; không tự khôi phục.

---

## 3. Phân Loại 4 Kịch Bản Voucher Khuyến Mãi

1. **Khuyến mãi dịp lễ / sự kiện (`Xmas`, `Tết`, `Valentine`...):** Áp dụng trên **1 SKU**, **1 Nhóm sản phẩm** hoặc **Toàn bộ sản phẩm** với mức giảm `%`, trần giảm tối đa và lịch `Start – End`.
2. **Mã chào đón Thành viên mới (`WELCOME20`):** Ràng buộc `completedOrdersCount === 0` (chỉ áp dụng cho **đơn hàng đầu tiên** của thành viên mới) và giới hạn `1 lần / tài khoản`.
3. **Mã chạy theo số lượng (`BUY3SNACK`):** Kích hoạt khi tổng số lượng sản phẩm hợp lệ đạt ngưỡng $\sum Q_i \ge \text{minQty}$.
4. **Mã theo sản phẩm cụ thể (`C2FLASH18`):** Áp dụng trực tiếp cho 1 mã SKU mục tiêu.

---

## 4. Công Thức Tính Bill `80mm` & Hạch Toán Doanh Thu

* **Doanh thu gộp (`Gross Revenue`):** Tổng giá trị hàng hóa theo giá bán lẻ niêm yết trước khi trừ chiết khấu Voucher và Combo.
* **Tổng chiết khấu (`Total Discount`):** $\sum \text{Discount}_{\text{Voucher}} + \sum \text{Discount}_{\text{Combo}}$.
* **Doanh thu thuần (`Net Revenue` — Doanh thu thực thu):**
  $$
  \text{NetRevenue} = \text{GrossRevenue} - \text{TotalDiscount}
  $$
* **Lợi nhuận gộp sau ưu đãi (`Gross Profit`):** $\text{NetRevenue} - \sum (C_i \times Q_i)$. Hệ thống tự động cảnh báo đỏ ngay trong trình tạo Combo/Voucher nếu giá bán sau giảm thấp hơn tổng giá vốn.
## Combo editor: safe partial updates
- A name or description edit must not rewrite component rows, published price, limits or the exact schedule timestamps. The form renders calendar days in Vietnam time and only serializes bounds the operator changed.
- Keep a fixed-price offer on its original pricing model until the operator explicitly edits pricing or composition. Confirm the conversion with the old and new prices before sending the update. Current component prices may drift without blocking a metadata-only edit, but explicit pricing writes and enabling sales still validate against the catalog.
- New offers start with two empty SKU slots. Present sellable pack size, its conversion and available base stock separately. Keep list actions to Detail and Edit; selling controls and archive stay in Detail.
