# DOP Mart Design System — Login (Cyber POS Receipt)

Tài liệu đặc tả **Design System** dành riêng cho màn hình **Đăng nhập Quản trị / Mở ca POS (`admin-login.html`)** của hệ thống **DOP Mart**, kế thừa trực tiếp nền tảng **Cyber POS Receipt** (`dop_mart_design_system_cyber_pos_receipt.md`) để đảm bảo tính nhất quán tuyệt đối về màu sắc, chữ, viền biên lai và trải nghiệm tương tác trên mọi thiết bị.

---

## 1. Mục Tiêu & Triết Lý Màn Hình Login

* **Tập trung 100% vào xác thực & mở ca:** Loại bỏ thanh điều hướng hoặc cột giới thiệu rườm rà; chỉ hiển thị **một thẻ biên lai đăng nhập duy nhất (`.login-ticket`) căn chính giữa màn hình** (`max-width: 460px`).
* **Nổi bật thương hiệu ngay cửa ngõ hệ thống:** Đặt khối nhận diện **DOP MART SYSTEM** và dải khẩu hiệu **`★ SMALL MONEY - BIG HAPPINESS ★`** ở ngay đầu biên lai đăng nhập.
* **Thao tác nhanh tại quầy POS:** Hỗ trợ chọn **Quầy POS**, **Ca làm việc**, **Điền nhanh tài khoản demo**, hiển thị/ẩn mật khẩu, kiểm tra hợp lệ có rung cảnh báo, khôi phục mật khẩu OTP qua Modal/Bottom Sheet và phản hồi tức thì qua Toast/Alert Banner.

---

## 2. Design Tokens Áp Dụng Cho Login

### 2.1. Bề mặt & Nền

| Token | Giá trị | Vai trò trên màn hình Login |
| :--- | :--- | :--- |
| `--bg-pos` | `#090C10` | Nền trang toàn màn hình kết hợp lưới chấm `radial-gradient(#1B2331 1px, transparent 1px)` kích thước `18px 18px` |
| `--surface-pos` | `#10151D` | Bề mặt chính của `.login-ticket` và hộp thoại khôi phục mật khẩu (`.pos-modal-box`) |
| `--surface-elev` | `#151C27` | Khối nhận diện thương hiệu (`.receipt-brand-hero`), thẻ tài khoản demo (`.demo-strip`), nút phụ |
| `--surface-pill` | `#1A2331` | Nút chuyển `HIỆN / ẨN` mật khẩu và nút `Điền nhanh` |

### 2.2. Đường viền biên lai & Trường nhập

| Token | Giá trị | Vai trò trên màn hình Login |
| :--- | :--- | :--- |
| `--line-crisp` | `#2A3546` | Viền mặc định của ô nhập liệu (`.pos-input`), ô chọn (`.pos-select`), đường chia `.panel-head` |
| `--line-bright` | `#3F4E66` | Viền nét đứt phụ trên nút điều khiển và thẻ thao tác |
| `--line-neon` | `rgba(74, 222, 128, 0.45)` | Viền đứt `2px` trên `.login-ticket`, khung thương hiệu `.receipt-brand-hero`, dải slogan `.slogan-banner` |
| `--line-amber` | `rgba(251, 191, 36, 0.48)` | Viền đứt `1.5px` bao quanh dải tài khoản demo `.demo-strip` |
| `--line-coral` | `rgba(255, 107, 87, 0.48)` | Viền cảnh báo lỗi xác thực (`.pos-alert-banner--coral`) và viền ô nhập lỗi (`.is-error`) |

### 2.3. Chữ & Tín hiệu ngữ nghĩa

| Token | Giá trị | Vai trò trên màn hình Login |
| :--- | :--- | :--- |
| `--text-ink` | `#FFFFFF` | Tên thương hiệu `DOP MART SYSTEM`, tiêu đề `[DANG_NHAP_QUAN_TRI]`, chữ trong ô nhập |
| `--text-sub` | `#D6DFEE` | Mô tả phụ, nhãn trường nhập liệu, nội dung thông báo trong Alert Banner & Modal |
| `--text-dim` | `#9AA7BD` | Mã phụ đề `CONVENIENCE & SNACK POS`, nhãn `ID // EMAIL`, placeholder, chỉ báo `TLS 1.3` |
| `--neon` | `#4ADE80` | Logo chữ `D`, badge `POS_01 • 80MM`, chữ `★ SMALL MONEY`, nút chính `MỞ CA & ĐĂNG NHẬP POS →`, Toast |
| `--amber` | `#FBBF24` | Nhấn mạnh `- BIG HAPPINESS ★` và nhãn `TÀI KHOẢN DEMO // ADMIN_01 (CƯỜNG)` |
| `--coral` | `#FF6B57` | Thông báo lỗi trường bắt buộc (`.field-err`), viền ô lỗi, cảnh báo sai thông tin đăng nhập |
| `--sky` | `#38BDF8` | Badge trạng thái xác thực `ADMIN_AUTH` |

---

## 3. Typography & Thang Cỡ Chữ (Type Scale)

* **Font Sans:** `"Be Vietnam Pro"` (`500`, `600`, `700`, `800`) cho nhãn tiếng Việt, mô tả, nút hành động.
* **Font Mono:** `"JetBrains Mono"` (`600`, `700`, `800`, bật `font-variant-numeric: tabular-nums`) cho mã trạm (`POS_01 • 80MM`), slogan, tiêu đề khối `[...]`, email/mật khẩu, mã lỗi và Toast.

| Biến / Cấp độ | Kích thước | Thành phần trên màn hình Login |
| :--- | :--- | :--- |
| `--fs-lg` | `15px` | Tiêu đề khối `[DANG_NHAP_QUAN_TRI]` và tiêu đề Modal `KHOI_PHUC_MAT_KHAU` |
| `--fs-md` | `14px` | Cỡ chữ nền chuẩn toàn trang |
| `--fs-sm` | `13px` | Giá trị trong `.pos-input`, nút hành động chính `.pos-btn` |
| `--fs-xs` | `12px` | Dải slogan `.slogan-banner`, mô tả `.panel-head p`, nhãn trường, thông tin tài khoản demo, Toast |
| `--fs-2xs` | `11px` | Tag `POS_01 • 80MM`, `ADMIN_AUTH`, link `Quên mật khẩu?`, nhãn `ID // EMAIL`, `TLS 1.3`, dòng lỗi `.field-err` |

---

## 4. Giải Phẫu Bố Cục Thẻ Biên Lai Login (Single Centered Receipt)

1. **Khung căn giữa (`.pos-auth-shell`):** Dùng `display: flex; align-items: center; justify-content: center; min-height: 100vh;` để `.login-ticket` luôn nằm chính giữa theo cả chiều ngang và chiều dọc.
2. **Thẻ biên lai chính (`.login-ticket`):** Rộng tối đa `460px`, cạnh trái `4px solid var(--neon)`, 3 cạnh còn lại `2px dashed var(--line-neon)`, bo góc `11px`.
3. **Khối thương hiệu nổi bật (`.receipt-brand-hero`):**
   * Hàng trên: Logo `D` (`40×40px`, nền `--neon`, chữ `#07100A`), tên **`DOP MART SYSTEM`** (`17px`, `800`), phụ đề `CONVENIENCE & SNACK POS`, bên phải là tag `POS_01 • 80MM`.
   * Hàng dưới: Dải **`.slogan-banner`** viền đứt xanh neon hiển thị **`★ SMALL MONEY`** (`--neon`) và **`- BIG HAPPINESS ★`** (`--amber`).
4. **Header biểu mẫu (`.panel-head`):** Tiêu đề `[DANG_NHAP_QUAN_TRI]`, mô tả *Xác thực tài khoản Admin / Thu ngân trưởng DOP Mart*, badge `ADMIN_AUTH`.
5. **Alert Banner (`.pos-alert-banner`):** Hiển thị động khi có lỗi xác thực (`--coral`), gửi OTP thành công (`--neon`) hoặc đăng nhập mở ca thành công (`--neon`).
6. **Biểu mẫu mở ca & đăng nhập (`.pos-form`):**
   * **Email hoặc Mã nhân sự Admin** (`ID // EMAIL`).
   * **Mật khẩu truy cập** kèm nút `Quên mật khẩu?` ở nhãn và nút chuyển `HIỆN / ẨN` bên trong ô nhập.
   * **Lưới 2 cột (`.pos-row-2`):** Chọn **Quầy POS** (`POS_01`, `POS_02`, `KHO_01`) và **Ca làm việc** (`CA_01`, `CA_02`, `FULL_DAY`).
   * **Ghi nhớ phiên làm việc** kèm chỉ báo bảo mật `TLS 1.3`.
   * **Nút CTA chính:** `MỞ CA & ĐĂNG NHẬP POS →` (nền `--neon`, chữ `#07100A`, đậm `800`).
7. **Thẻ tài khoản Demo (`.demo-strip`):** Viền đứt `--line-amber`, hiển thị `TÀI KHOẢN DEMO // ADMIN_01 (CƯỜNG)` (`cuong.admin@dopmart.vn / dopmart123`) và nút `Điền nhanh`.

---

## 5. Quy Tắc Tương Tác & Trạng Thái

* **Validation & Shake:** Kiểm tra định dạng email và độ dài mật khẩu tối thiểu `6` ký tự; nếu sai sẽ tô viền `--coral`, hiện thông báo lỗi `[ERR_EMAIL]` / `[ERR_PASS]` và kích hoạt hiệu ứng rung `.shake` trên `.login-ticket`.
* **Điền nhanh Demo:** Điền sẵn `cuong.admin@dopmart.vn` và `dopmart123`, xóa lỗi cũ và phát Toast `FILLED // ADMIN_01 (CƯỜNG)`.
* **Xác thực & Mở ca:** Hiển thị trạng thái đang xử lý (`ĐANG XÁC THỰC TRẠM POS...`), sau đó chuyển sang trạng thái thành công (`✓ ĐÃ MỞ CA TRỰC POS`) hoặc báo từ chối truy cập (`AUTH_FAILED`) kèm rung thẻ.
* **Khôi phục mật khẩu:** Mở Modal (hoặc Bottom Sheet trên mobile) qua nút `Quên mật khẩu?`, hỗ trợ đóng bằng nút `✕`, bấm nền tối hoặc phím `Esc`.

---

## 6. Chuẩn Mobile App UI Pattern (`<= 860px` & `<= 480px`)

* **Padding & Safe Area:** Áp dụng `env(safe-area-inset-top)` và `env(safe-area-inset-bottom)` cho `.pos-auth-shell` và `.pos-toast`.
* **Bottom Sheet Modal (`<= 860px`):** `.pos-modal-backdrop` chuyển sang `align-items: flex-end`, `.pos-modal-box` bo góc trên `16px` và có viền trên `3.5px solid var(--neon)`.
* **Xếp chồng Quầy & Ca (`<= 480px`):** `.pos-row-2` chuyển từ 2 cột sang 1 cột để dễ chạm trên màn hình nhỏ.