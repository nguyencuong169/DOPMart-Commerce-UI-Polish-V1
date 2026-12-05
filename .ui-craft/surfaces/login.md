## Surface: Login (Admin) — Đăng nhập quản trị DOP Mart

### Step 1 — Clarify (tự đáp, phù hợp DOP Mart Admin)

| Câu | Đáp án |
|-----|--------|
| Hành động chính | **Xác thực** **đăng nhập quản trị** |
| Hiển thị mặc định vs ẩn | **Mặc định:** email, mật khẩu, quầy POS, ca làm việc, ghi nhớ phiên, nút đăng nhập, khung demo điền nhanh. **Ẩn:** alert banner (chỉ khi có sự kiện), modal quên mật khẩu (chỉ khi mở). |
| Thành công trông như thế | Toast `AUTH_OK // POS_01 ONLINE`, alert neon "XÁC THỰC THÀNH CÔNG", redirect về `/`. |
| Người dùng chính | Quản trị viên ca trực / thu ngân trưởng, desktop POS (biên lai 80mm) + mobile. |

### Step 2 — Content inventory

- **P0** Brand hero (logo D, "DOP MART SYSTEM", tagline, slogan banner ★ SMALL MONEY - BIG HAPPY ★)
- **P0** Tiêu đề form: `[DANG_NHAP_QUAN_TRI]` + phụ đề xác thực
- **P0** Tag `ADMIN_AUTH` (sky)
- **P0** Trường Email / Mã nhân sự Admin + icon + lỗi
- **P0** Trường Mật khẩu truy cập + nút "Quên mật khẩu?" + toggel HIỆN/ẨN + lỗi
- **P0** Select Quầy POS (POS_01, POS_02, KHO_01)
- **P0** Select Ca làm việc (CA_SANG, CA_CHIEU, FULL_DAY)
- **P0** Checkbox Ghi nhớ phiên + TLS 1.3
- **P0** Nút MỞ CA & ĐĂNG NHẬP POS → (neon, toàn rộng)
- **P0** Khung demo: TÀI KHOẢN DEMO // ADMIN_01 (CƯỜNG) + nút Điền nhanh
- **P1** Alert banner (neon/coral) — chỉ hiện khi có sự kiện
- **P1** Modal quên mật khẩu (OTP_SENT) — chỉ hiện khi mở
- **P1** Toast POS_READY / AUTH_OK / AUTH_FAILED — góc dưới phải

### Step 3 — ASCII layout

**Desktop**
```
┌─────────────────────────────────────────────────────────────┐
│  POS_AUTH_SHELL (centered, full viewport, dark receipt grid)│
├─────────────────────────────────────────────────────────────┤
│  ┌───────────────────────────────────────────────────────┐  │
│  │  RECEIPT-TICKET (scale 1.5 desktop, max-width 480px)  │  │
│  │                                                       │  │
│  │  [D] DOP MART SYSTEM / CONVENIENCE & SNACK POS        │  │
│  │  [POS_01 • 80MM]  ★ SMALL MONEY - BIG HAPPY ★         │  │
│  │                                                       │  │
│  │  [DANG_NHAP_QUAN_TRI]  Xác thực ...  [ADMIN_AUTH]     │  │
│  │                                                       │  │
│  │  (alert banner, ẩn mặc định)                          │  │
│  │                                                       │  │
│  │  Email / Mã nhân sự Admin   [ ID // EMAIL ]           │  │
│  │  [ icon ][ cuong.admin@dopmart.vn ]                   │  │
│  │                                                       │  │
│  │  Mật khẩu truy cập      [ Quên mật khẩu? ]            │  │
│  │  [ icon ][ •••••••• ][HIỆN]                           │  │
│  │                                                       │  │
│  │  Quầy POS: [POS_01 // Quầy chính]  Ca: [CA_01 ...]    │  │
│  │                                                       │  │
│  │  [x] Ghi nhớ phiên ...   TLS 1.3                      │  │
│  │                                                       │  │
│  │  [ MỞ CA & ĐĂNG NHẬP POS → ]  (neon, full width)      │  │
│  │                                                       │  │
│  │  TÀI KHOẢN DEMO // ADMIN_01 (CƯỜNG)   [Điền nhanh]    │  │
│  │                                                       │  │
│  └───────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

**Mobile (≤ 860px)**
```
┌─────────────────────────────────────────────────────────────┐
│  POS_AUTH_SHELL (padding nhỏ hơn, flex-end modal)           │
├─────────────────────────────────────────────────────────────┤
│  ┌───────────────────────────────────────────────────────┐  │
│  │                                                       │  │
│  │  [D] DOP MART SYSTEM ... [POS_01 • 80MM]              │  │
│  │  ★ SMALL MONEY - BIG HAPPY ★                          │  │
│  │                                                       │  │
│  │  [DANG_NHAP_QUAN_TRI]  [ADMIN_AUTH]                   │  │
│  │                                                       │  │
│  │  Email / Mã nhân sự Admin                            │  │
│  │  [ icon ][ cuong.admin@dopmart.vn ]                   │  │
│  │                                                       │  │
│  │  Mật khẩu truy cập      [ Quên mật khẩu? ]            │  │
│  │  [ icon ][ •••••••• ][HIỆN]                           │  │
│  │                                                       │  │
│  │  [x] Ghi nhớ phiên ...   TLS 1.3                      │  │
│  │                                                       │  │
│  │  [ MỞ CA & ĐĂNG NHẬP POS → ]                          │  │
│  │                                                       │  │
│  │  TÀI KHOẢN DEMO ...   [Điền nhanh]                    │  │
│  └───────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

*(Đã bỏ: dòng RECEIPT-TICKET scale/mobile, và hai dòng Quầy POS / Ca làm việc trên mobile để tránh chen chæs.)*

### Step 3b — Cân đối lại font size (khớp reference HTML + tokens.css)

| Thành phần | Font size | Token | Ghi chú |
|------------|-----------|-------|---------|
| `.pos-brand-text b` | 14px | `--fs-md` | Brand "DOP MART SYSTEM" — khớp reference login ticket |
| `.panel-head h2` | 15px | `--fs-lg` | `[DANG_NHAP_QUAN_TRI]` |
| `.pos-input` | 13px | `--fs-sm` | Input email/mật khẩu |
| `.pos-select` | 12px | `--fs-xs` | Select Quầy POS / Ca làm việc |
| `.tag-pos` | 11px | `--fs-2xs` | `POS_01 • 80MM`, `ADMIN_AUTH` |
| `.panel-head p` | 12px | `--fs-xs` | Phụ đề xác thực |
| `.pos-link-btn` | 11px | `--fs-2xs` | "Quên mật khẩu?" |
| `.pos-btn` | 13px | `--fs-sm` | Nút đăng nhập neon |
| `.act-btn` | 11px | `--fs-2xs` | "Điền nhanh", "Đóng", "Gửi mã OTP" |
| `.pos-alert-banner` | 12px | `--fs-xs` | Alert banner |
| `.pos-modal-head h3` | 15px | `--fs-lg` | `KHOI_PHUC_MAT_KHAU` |
| `.pos-toast` | 12px | `--fs-xs` | Toast |

Kết luận: Cân đối hoàn toàn với reference HTML `dop_mart_admin_login_cyber_pos_receipt.html` và token spine `tokens.css`. Không có bước nhảy font size bất thường (11 → 12 → 13 → 14 → 15).

### Step 4 — State list

| State | Xử lý trên màn hình | Bắt buộc? |
|-------|---------------------|-----------|
| **idle** | Form sẵn sàng nhập, alert ẩn | ✅ Required |
| **loading** | Nút disabled, label "ĐANG XÁC THỰC TRẠM POS..." | ✅ Required |
| **error** | Alert coral, shake receipt-ticket, toast AUTH_FAILED | ✅ Required |
| **success** | Alert neon, toast AUTH_OK, redirect `/` | ✅ Required |
| empty / partial / conflict / offline | N/A — form login không có danh sách dữ liệu | ❌ N/A |

### Step 5 — Open questions

1. Accent color — đã định sẵn (`--neon`, `--coral`, `--amber`). Có thay đổi không?
2. Typography — dùng `Be Vietnam Pro` + `JetBrains Mono` từ `tokens.css`. Có giữ nguyên không?
3. Data source — `login()` từ `../auth` hiện là mock/demo. Có cần kết API thật không?

### Step 6 — Persistence

Đã ghi vào `.ui-craft/surfaces/login.md`. Pipeline tiếp theo: **Gate 4 craft (build)** (đã pass typecheck + build) → **Gate 5 converge** (loop anti-slop nếu có lệnh) → **Gate 6 ship** (`/finalize`).
