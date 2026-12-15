# Database workflow

The database bootstrap uses exactly two SQL files:
- `apps/api/prisma/ddl.sql`: complete PostgreSQL schema (tables, columns, constraints, foreign keys and indexes).
- `apps/api/prisma/dml.sql`: canonical initial categories and six demo accounts.

`schema.prisma` remains the Prisma Client model definition and must stay structurally aligned with `ddl.sql`. It is not a migration history.

## Windows setup

Tất cả file SQL được lưu UTF-8. Script `db:setup` ép `PGCLIENTENCODING=UTF8` cho mọi tiến trình `psql`, tránh Windows tự dùng bảng mã vùng như SJIS/CP932 khi chạy dữ liệu tiếng Việt.

Prerequisites: Node.js 22, PostgreSQL 16 service running, and `psql` available (the setup script also checks the standard PostgreSQL Windows installation directory).

Configure `apps/api/.env`:
```env
DATABASE_URL="postgresql://dopmart:YOUR_APP_PASSWORD@localhost:5432/dopmart?schema=public"
PG_ADMIN_USER=postgres
PG_ADMIN_PASSWORD=YOUR_POSTGRES_SUPERUSER_PASSWORD
JWT_SECRET="at-least-32-characters-long-random-secret"
```

Then run once from repository root:
```powershell
npm ci
npm run db:setup
```

**Destructive operation:** `db:setup` drops and recreates the `public` schema in the database named by `DATABASE_URL`. All existing tables and records in that schema are deleted. Back up first and verify the target database name before running. The script does not delete the PostgreSQL database or change an existing application-role password.

The setup applies `ddl.sql`, then `dml.sql`, then runs Prisma validation and client generation. No timestamped migration files are used.

Do not run QA fixture data against a real database. Product, inventory, promotion, order and combo business data are intentionally not fabricated by the initial DML.

### Update catalog names in an existing database

Use the name-only patch only after selecting and confirming the authorized target and backing up its catalog:

```bash
psql -X -v ON_ERROR_STOP=1 -f apps/api/prisma/updates/20261215_short_catalog_names.sql
```

The patch changes up to 29 active products from the tracked catalog. It matches each exact SKU and its known previous name, returns the affected SKUs and old/new names, and is safe to re-run. A customized or archived product is not overwritten. Identical short names on differently sized SKUs are intentional; the SKU and separate unit fields still distinguish them. Prices, inventory, images, packages, combos, and order snapshots are not changed by this patch. Use the canonical seed for fresh setup only; do not use `db:setup` or re-seed inventory just to rename products.

### Cập nhật ví voucher trên database đang dùng

Sau khi pull bản có ví voucher, dừng API và kiểm tra `DATABASE_URL` trỏ đúng database. Chạy một lệnh:

```powershell
npm run db:update:voucher-wallet
```

Lệnh chỉ thêm bảng `SavedVoucher`, khóa ngoại và chỉ mục, rồi tạo lại Prisma Client. Có thể chạy lại; không xóa bảng, đơn hàng, lịch sử hay dữ liệu sản phẩm. Sau đó khởi động lại API và V43. Không dùng `db:setup` cho lần cập nhật này.

Danh sách mã đã lưu mới theo tài khoản, đồng bộ khi đăng nhập trên trình duyệt khác. Mã cũ chỉ lưu trên trình duyệt không tự gán cho bất kỳ tài khoản nào, tránh gộp dữ liệu khi nhiều người dùng chung máy. Lưu mã không giữ chỗ hoặc làm thay đổi hạn mức; API vẫn kiểm tra giá trị, ngưỡng và lượt dùng tại checkout.

### Cập nhật quy cách đặt nhóm trên database đang dùng

Dừng API, xác nhận `DATABASE_URL` đúng database, rồi chạy từ thư mục gốc:

```powershell
npm run db:update:sale-units
```

Lệnh chỉ thêm `GroupOrderItem.unitId`, cập nhật khóa duy nhất để một thành viên có thể mua cùng SKU theo nhiều quy cách, rồi tạo lại Prisma Client. Chạy lại được. Không reset, seed lại, sửa tồn kho, chứng từ, đơn hàng hay các dòng đã chốt. Nếu có nhóm cũ đang mở/đã khóa, trưởng nhóm cần kiểm lại quy cách và giá trước khi xác nhận lại báo giá. Giỏ cá nhân sao chép từ phiên cũ thiếu khóa quy cách được giữ nguyên để không xóa nhầm.

Tồn kho luôn tính bằng đơn vị cơ sở. Số lượng thành phần combo tính theo đơn vị bán mặc định của từng sản phẩm (ví dụ 1 lốc = 4 hộp); giá bán combo đã cấu hình không bị ghi đè. Giỏ nhóm giữ quy cách đã chọn/sao chép; yêu cầu cũ không chỉ định quy cách dùng đơn vị bán mặc định hiển thị. Đơn mới lưu tên, mã, hệ số và giá vốn theo quy cách, cộng số lượng vật lý theo SKU. Đặt giữ chỗ, hủy trả giữ chỗ, và chỉ khi giao xong mới trừ tồn vật lý.

Seed mới ghi giá vốn nhập theo đơn vị cơ sở cho các SKU lốc đã biết, không đổi giá bán hoặc số tồn seed. Không chạy lại seed lên DB đang dùng. Các DB đã nhập seed cũ có thể còn giá vốn tính theo lốc; đối chiếu sổ nhập và xác nhận giá vốn theo hộp/lon trước khi tin báo cáo lãi. Migration trên không ghi đè giá vốn của DB hiện hữu.

Không dùng bản cập nhật này để tự điều chỉnh đơn đã phát sinh sai trước đây. Kiểm kê và đối soát các đơn cũ riêng trước khi điều chỉnh tồn.
