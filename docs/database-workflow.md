# Database workflow

## DB chuẩn của API (không reset)

Giữ nguyên `DATABASE_URL` và volume ảnh trên máy đang chạy API danh mục. Storefront (5173), Admin (5174) và V43 (5175) đều gọi cùng Nest API (3000). Khởi động bằng `npm run dev:all:v43` không ghi DB hay đồng bộ ảnh. Không chạy `db:setup` trên DB chuẩn.

Chạy trên host có đúng kết nối hiện tại của API (biến môi trường host hoặc `apps/api/.env`):

```sh
npm run db:extract:catalog
```

Cần `pg_dump` cùng major version hoặc mới hơn PostgreSQL server, trong PATH hoặc trỏ `PG_DUMP_PATH` tới executable. Lệnh dùng snapshot PostgreSQL chỉ đọc và xuất hai file trong `apps/api/prisma/catalog-baseline.generated/` (Git ignore):

- `ddl.sql`: schema của các bảng Prisma, không kèm quyền/owner.
- `dml-catalog.sql`: danh mục, sản phẩm, tồn kho, tất cả quy cách, combo/thành phần và voucher. Chỉ lưu đường dẫn ảnh; không chứa file ảnh, user/admin, mật khẩu, token, đơn hàng hay chứng từ kho. Số giữ hàng và suất combo đã sử dụng được đưa về 0 **trong bản xuất**, vì bản demo không mang theo các đơn của cửa hàng. Không thay đổi nguồn.

Xem diff với DDL đã commit và kiểm tra tương thích `schema.prisma` trước khi cập nhật baseline chung. Không commit bản xuất chứa giá vốn/dữ liệu kinh doanh nếu chưa duyệt; không ghi đè các file đã theo dõi bằng một dump chưa kiểm thử. Script từ chối ghi đè thư mục export cũ; lưu riêng bản đó trước khi xuất lại. Để chạy clone trên máy khác, cấp volume ảnh có đúng các path mà DB đã lưu.

## Khởi tạo demo có dữ liệu đầy đủ

Tạo **DB PostgreSQL local rỗng** với tên như `dopmart_demo`, schema `public`, thuộc role cấu hình trong bản local của `apps/api/.env`. DB đang dùng cho cửa hàng không phải mục tiêu. Cài phụ thuộc theo hướng dẫn, chạy **một lệnh** `npm run db:setup`, rồi `npm run dev:all:v43`. Không cần `psql` hoặc chạy seed sản phẩm, combo, voucher riêng.

- Nếu có bộ export, setup dùng DDL/DML export và thêm tài khoản/đơn mẫu. Tồn từ bản xuất trở thành tồn đầu kỳ của DB demo, có bút toán mở sổ riêng. Những đơn mới mô phỏng chỉ thay đổi tồn và giữ chỗ trên DB demo; không chép đơn/lịch sử kho từ DB gốc. Đơn giao xong lẻ được chọn từ SKU đang còn hàng, không thuộc New hoặc Sale. Thiếu dữ liệu hoặc path ảnh thì setup báo lỗi, không tự bịa dữ liệu thay bản export.
- Nếu chưa có bộ export, setup dùng baseline có trong repo: bảy danh mục, 29 SKU, tồn kho tính theo đơn vị lẻ, giá ưu đãi theo lốc/vỉ, không seed thùng; stock đầu kỳ được tăng để thử nhiều lượt mua và quy cách; combo/voucher dùng mốc tương đối từ ngày setup. Combo có mẫu 2–4 món, giới hạn theo ngày/giờ/suất và các trạng thái tạm ngừng, chưa mở, hết hạn. Voucher có giảm phần trăm/tiền cố định, có và không giới hạn lượt, đã hết lượt, hết hạn, chưa mở và tạm ngừng; mẫu vận chuyển luôn tắt vì giao nội bộ miễn phí.
- Bộ đơn mẫu có giao xong, chờ xử lý, xác nhận, đang giao và đã hủy. Giao xong trừ tồn theo quy cách và ghi xuất kho; đơn đang xử lý chỉ giữ chỗ; đơn hủy không làm đổi tồn. Setup đối soát tồn, số giữ chỗ, chứng từ, dòng đơn, số suất combo và lượt voucher trước khi commit.
- Khởi tạo áp dụng SQL và tài khoản trong một giao dịch. Không có lệnh drop/reset; chạy lại vào DB có bảng bị từ chối. Mỗi lần cần reset test, tạo một DB mới rỗng. Terminal và `TEST_LOGIN_ACCOUNTS.generated.md` hiển thị email/mật khẩu mới; file bị Git ignore.
- DOP Deals/Sales, DOP New và DOP Best Seller không dùng trùng SKU trên cả hai storefront. Ưu tiên có giảm giá ở đơn vị lẻ → mới → bán chạy. Bán chạy xếp theo số đơn vị vật lý giao xong trong 30 ngày; không dùng cờ Nổi bật hoặc đơn chờ/hủy.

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

Cập nhật quy cách không đổi giá bán hoặc tồn của DB hiện hữu. Bộ seed demo ghi giá vốn nhập theo đơn vị cơ sở, với số tồn riêng cho môi trường test. Không chạy lại seed lên DB đang dùng. Các DB đã nhập seed cũ có thể còn giá vốn tính theo lốc; đối chiếu sổ nhập và xác nhận giá vốn theo hộp/lon trước khi tin báo cáo lãi. Migration trên không ghi đè giá vốn của DB hiện hữu.

Không dùng bản cập nhật này để tự điều chỉnh đơn đã phát sinh sai trước đây. Kiểm kê và đối soát các đơn cũ riêng trước khi điều chỉnh tồn.
