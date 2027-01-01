# DOP Mart · Chạy trên Windows

Mở Terminal trong VS Code ở thư mục gốc. **Chọn một việc. Không chạy lần lượt các lệnh.**

| Cần làm gì? | Lệnh |
|---|---|
| Mở API, Admin và Storefront trên máy phát triển đã cài đặt | `npm run dev` |
| Khởi tạo DB cửa hàng mới hoặc nâng cấp, giữ dữ liệu | `npm run db:production` |
| Mở môi trường local với dữ liệu trải nghiệm 6 tháng mới nhất (không xóa DB cũ) | `npm run db:local` |
| Chỉ chuyển profile về local (không khởi tạo/kiểm tra DB trải nghiệm) | `npm run db:local -- --switch-only` |
| Dựng lại dữ liệu demo cho QA/CI, chấp nhận xóa DB demo trong schema public | `npm run db:setup` |
| Kiểm tra DB & profile đang kết nối (chỉ đọc) | `npm run db:status` |

Tất cả npm script DB chỉ ở package.json gốc. `db:validate` và `db:generate` phục vụ QA/build, không phải bước nâng cấp production riêng. Chỉ đổi giao diện thì không cần chạy lệnh DB. Máy mới xem [thiết lập Windows](../SETUP_AND_TEST_GUIDE.md). Nếu cần thêm V43, thay lệnh dev bằng `npm run dev:all:v43`. Nếu chưa chắc API đang dùng DB nào, xem `npm run db:status` trước khi mở ứng dụng.

## Dữ liệu trải nghiệm local/test (6 tháng)

- DDL chung: `apps/api/prisma/ddl.sql` và `schema.prisma`. DML production: `dml.production.sql` (không thay đổi). `dml.sql` giữ fixture nhỏ cho CI. `dml.local.sql` bổ sung bộ trải nghiệm có định danh riêng.
- Local: dừng API, bảo đảm `DATABASE_URL_LOCAL` trỏ PostgreSQL local. Chạy **`npm run db:local`** (hoặc `npm run db:local -- --experience`). Lệnh tạo DB riêng `dopmart_demo_experience`, dùng cùng role/cổng local, kiểm tra đối soát và Prisma, rồi chọn profile local. DB local cũ vẫn giữ nguyên. Không chuyển sang production. Khởi động lại API bằng `npm run dev`.
- Test: cấu hình `DOPMART_DB_PROFILE=environment` và `DATABASE_URL` trỏ DB riêng `dopmart_test_experience`, owner đúng, localhost; chạy **`npm run db:setup -- --experience`**. Có thể tạo DB tự động nếu role có CREATEDB.
- Dùng production DML đã commit làm nguồn catalog/mệnh giá/ưu đãi khai trương (không đọc DB production thực); SKU bổ sung từ catalog local sẵn có. Giá và quy cách SKU trùng giữ của production. Ngày, tồn, giao dịch và người dùng bổ sung đều giả lập; ảnh đặc sản là ảnh minh họa AI.
- Lần chạy lại kiểm tra dữ liệu và không tạo trùng/xóa/ghi đè đơn, khách, tồn hoặc mật khẩu. Dữ liệu mô phỏng có mốc tương đối tại lần khởi tạo, không tự dời ngày hoặc tái kích hoạt voucher hết hạn sau thời gian trải nghiệm. Nếu cần bộ dữ liệu mới, chọn DB test/experience mới được phép (không reset DB có dữ liệu).
- Tài khoản đăng nhập riêng được xuất vào `TEST_LOGIN_ACCOUNTS.generated.md`, đồng thời 7 tài khoản đồng bộ giống Production được tạo sẵn và xuất vào `PROD_LOGIN_ACCOUNTS_local.generated.md`; bảo vệ file, không commit. Các đồng nghiệp bổ sung chỉ là nhân vật giả lập, không có thông tin đăng nhập. Không gửi thông báo tới người thật.

<a id="kiem-tra"></a>
## Khởi tạo hoặc nâng cấp DB cửa hàng

**Chuẩn bị một lần.** Máy có Node 22.18+, PostgreSQL 16+, các phụ thuộc đã cài bằng `npm ci` và công cụ pg_dump, pg_restore tương thích server. Windows tự tìm trong Program Files/PostgreSQL, sau đó dùng PATH. Với bản cài riêng, cấu hình PG_DUMP_PATH và PG_RESTORE_PATH trong môi trường API. Chọn ổ đủ chỗ và cấp quyền riêng cho thư mục backup.

1. Kiểm tra `DATABASE_URL_PRODUCTION` trong `apps/api/.env` trỏ đến đúng máy, cổng, DB `dopmart-production`, schema public và role sở hữu DB. Kiểm tra cả cấu hình trong terminal. Đích của sync có thể khác DB hiện tại của API. Nếu DB chưa có và role thiếu CREATEDB, cấu hình một lần `DATABASE_ADMIN_URL` trỏ maintenance database `postgres` cùng host/port, hoặc tạo DB trống do role ứng dụng sở hữu. Dừng API, watcher, worker và các kết nối tới DB trước khi nâng cấp.
2. Chạy **`npm run db:production`**. Đọc dòng đích và danh sách thay đổi. Nếu DB đã khớp, không ghi DB; lệnh chỉ chọn profile production. Nếu chỉ muốn xem, nhấn Enter để hủy. Có thể kiểm tra khi API đang mở bằng `npm run db:production -- --check` mà không ghi DB.
3. Khi đúng đích và đã duyệt thay đổi, nhập chính xác **`SYNC dopmart-production`**. Với DB chưa có hoặc trống, lệnh khởi tạo từ `ddl.sql` + `dml.production.sql` trong một giao dịch, đối soát baseline, xuất tài khoản và chọn profile production. Với DB đã khởi tạo đúng marker, chương trình kiểm tra lại dữ liệu, tạo và kiểm tra backup, nâng cấp rồi đối soát trong cùng giao dịch trước COMMIT. Không cần chạy thêm lệnh seed, SQL tay hoặc preflight riêng.
4. Khi báo thành công, lưu bản sao archive cùng checksum sang nơi bảo mật độc lập. Kiểm tra profile API, mở lại các dịch vụ cùng phiên bản, kiểm tra đăng nhập, đơn, tồn và thẻ. Nếu đang dùng bản build, triển khai bản build đã kiểm thử.

**Ưu đãi khai trương:** dùng `npm run db:production -- --opening-offers` **thay cho** sync mặc định nếu muốn tạo và bật ưu đãi ngay trong cùng giao dịch. Có thể chạy trước với `-- --check` để chỉ xem kế hoạch. Lệnh giữ 5 voucher và 5 combo từ manifest; chỉ bật những bản nháp gốc, đủ SKU/quy cách/tồn khả dụng, giữ bản đã sửa/xóa/tắt sau lần kích hoạt. Ba mã theo tài khoản/ngày có hạn mức 10 lượt/mã, dùng chung một mã/ngày, từ 00:00 28/12 tới trước 00:00 31/12 (giờ VN). Mã và combo thiếu điều kiện được báo bỏ qua; không tạo sản phẩm/tồn kho giả. Hết hạn không chạy lại được. Sync thông thường chỉ tạo bản nháp chưa bật; không cần lệnh SQL riêng. Local/test đã có `npm run db:setup -- --opening-offers` không reset.

**Kho voucher chung:** cùng lệnh production tạo bảng SavedPartnerVoucher khi thiếu; khóa khách hàng + ID mã của gian hàng, không đổi các mã DOP đã lưu. Không reset, không thêm npm script.

**Mua lại và chuyển giỏ khách V1:** cùng lệnh production bổ sung bảng CartRebuy khi thiếu để ghi nhận mỗi yêu cầu thêm món đúng một lần, kể cả mất phản hồi hoặc reload. Giữ nguyên giỏ, đơn và tồn hiện có, không cần SQL hay npm script riêng. Chuyển giỏ và đối soát lần đặt khách dùng chung ledger đã có, phân biệt loại yêu cầu; không phát sinh migration mới nếu CartRebuy đã tồn tại. Nâng cấp DB trước khi chạy API mới.

**Quy tắc voucher/Gift mới:** cùng lệnh production bổ sung giới hạn lượt theo tài khoản (mã đang phát hành giữ nguyên điều kiện; mã tạo mới mặc định 1 lượt, có thể cấu hình 0), và cờ phạm vi thẻ Gift. Thẻ đã phát hành giữ quyền lợi; thẻ mua dưới mệnh giá phát hành sau nâng cấp chỉ dùng cho món lẻ nguyên giá DOP. Không cần chạy SQL hoặc npm script bổ sung.

**Nếu gặp lỗi, dừng tại đó.** Không thử lệnh reset. Với `Lệch đối soát: holds=…/stock=…`, chạy `npm run db:production -- --check` để xem SKU, tồn, tổng sổ kho, lượng giữ và đơn mở theo đơn vị cơ sở (tối đa 20 SKU). Combo là cấu hình bán, không có tồn kho riêng: bản ghi Product ẩn chỉ tham chiếu giỏ/yêu thích/nhóm được loại khỏi đối soát vật lý khi không có Inventory, đơn, phiếu nhập, quy cách, thành phần hoặc biến động kho. Không tự tạo tồn kho hay đặt lượng giữ về 0 để bỏ lỗi. Giữ log đã che bí mật, đường dẫn backup và file tài khoản. Trường hợp thiếu cột lẻ, sai định nghĩa index hoặc lệch tồn, cần kiểm tra nguồn dữ liệu trước khi chạy tiếp.

<details>
<summary>Phạm vi tự động và các trường hợp bị chặn</summary>

- Chấp nhận DB production trống hoặc đã có marker chuẩn, UTF-8, không có schema riêng, không ở chế độ standby; DB đang vận hành phải UTC. Chỉ khởi tạo DB mới khi xác nhận đúng đích; chỉ lưu profile production sau khi nâng cấp và đối soát thành công hoặc DB đã khớp; không tự đóng kết nối. Chế độ kiểm tra chỉ đọc, kể cả DB chưa tồn tại. Nếu có thay đổi cần áp dụng, terminal phải xác nhận, không có cờ tự bỏ qua xác nhận.
- Kiểm cấu trúc 49 bảng theo catalog chuẩn. Chỉ cho phép thiếu các đối tượng được hỗ trợ. Bổ sung CHECK giá và hệ số ProductUnit nếu dữ liệu hợp lệ. Nếu hoàn toàn chưa có thẻ, tạo khối thẻ và đặt prepaidAmount đơn cũ bằng 0. Với cấu trúc 7db632a2, thêm 6 cột, thay 2 CHECK, cấp 24 giờ cho yêu cầu chờ và đặt lại mốc link thẻ chưa nhận. Schema hiện hành bỏ qua bước này. Trạng thái dở dang dừng để rà soát.
- Thêm snapshot chia món đơn nhóm và 15 index trong DDL. Với bảng `OrderCostAdjustment`, tạo toàn bộ cấu trúc và 4 index (kể cả khóa chính và unique) nếu chưa có; nếu đúng cấu trúc giữ nguyên mọi bút toán; nếu lệch định nghĩa cột, CHECK, FK hoặc index, dừng. Không backfill giá vốn đơn cũ. Không xóa bảng điều chỉnh khi rollback bản API. Tạo hoặc sửa tên 4 Staff chuẩn nếu cần, giữ mật khẩu cũ. ID, email, vai trò, trạng thái khóa hoặc hash thiếu gây xung đột. Giữ file `PROD_LOGIN_ACCOUNTS.generated.md` và các bản lưu riêng tư. Sync chỉ công bố báo cáo khi có thay đổi Staff. Nếu bị gián đoạn, dùng quy trình khôi phục báo cáo bên dưới.
- Thêm gói thiếu, giữ giá hiện có. Hai gói nháp seed 200k và 300k có thể được mở khi không có log Admin tắt và không có gói đang mở cùng mệnh giá. Không phát hành thẻ, sửa số dư hoặc nạp lại catalog. Khối nháp khai trương trong DML chỉ bổ sung combo tạm dừng và mã chưa bật còn thiếu; dùng giá quy cách cơ sở hiện tại, bỏ qua SKU không phù hợp, giữ nguyên các bản đã sửa/tạm dừng/xóa, không tự bật bán. Đối soát chính xác các dòng mới và giữ checksum mọi dòng cũ.
- Đối soát tồn vật lý theo StockMovement, phiếu nhập theo hệ số, giữ hàng theo từng phần đơn và quy cách lúc bán. So sánh tổng đơn, từng thẻ, ISSUE, DEBIT, REFUND và REVERSAL. So dấu dữ liệu của các bảng trước và sau, kiểm riêng thay đổi Staff, gói và cột mới.
- Nếu phải viết migration khác, thay đổi schema phải được kiểm thử trên bản sao với DDL, Prisma và hợp đồng catalog khớp nhau. Không chạy DDL/DML tổng trên DB đang vận hành. Đây là nâng cấp schema ứng dụng, không đổi major PostgreSQL.

</details>

### Sao lưu, đối chiếu phục hồi và xuất lại tài khoản

Chạy từ thư mục gốc trên máy đọc được đúng các ổ ảnh của API. Dừng API, worker và mọi nguồn ghi khác trong suốt lúc sao lưu hoặc đối chiếu cho tới khi quyết định chuyển kết nối. Khóa bảng không ngăn được tiến trình ngoài ứng dụng thay file. Dùng đúng `DATABASE_URL_PRODUCTION` của DB nguồn, kể cả khi profile của API đang là local.

| Lệnh | Phạm vi |
|---|---|
| `npm run db:production -- --backup` | Tạo một phiên bản riêng ngay cả khi không cần migration. Lấy khóa như sync, không chạy DDL, seed, đổi profile hay xuất tài khoản. |
| `npm run db:production -- --verify-backup` | Kiểm tra SHA-256 của manifest, dump và các ảnh trong thư mục tuyệt đối `DOPMART_ARCHIVE_DIR`. Không kết nối DB. |
| `npm run db:production -- --restore-check` | Đọc DB nguồn và DB đã phục hồi riêng, đối chiếu cả hai với manifest và đối soát nghiệp vụ. Không tự đổi tên, chọn profile, chuyển lưu lượng hoặc ghi vào DB. |
| `npm run db:production -- --recover-report` | Xuất lại báo cáo khi có mật khẩu trong file tạm khớp DB mà báo cáo hiện hành chưa có. Không thay đổi mật khẩu hoặc quyền. |

Mỗi bản có `dopmart-production.dump`, `manifest.json`, hai file `.sha256` và `media/`. Chỉ dùng bản hoàn tất có manifest cuối cùng. Sync cũng tạo bản này trước khi thay đổi dữ liệu. Không tự xóa phiên bản cũ. Sao chép nguyên thư mục sang nơi bảo mật độc lập và giữ checksum ở nơi tin cậy. SHA-256 phát hiện hỏng file, không xác nhận nguồn phát hành.

- Media gồm ảnh cục bộ được DB tham chiếu của sản phẩm, quy cách, logo đối tác, danh mục và Rao vặt chưa bị xóa. Dùng cùng đường dẫn với API qua `PRODUCT_IMAGES_ROOT`, `CATEGORY_IMAGES_ROOT`, `CLASSIFIED_IMAGES_ROOT` và ảnh sản phẩm đóng gói. Lưu đúng phiên bản ứng dụng cho tài nguyên tĩnh. Sao lưu riêng tệp ngoài phạm vi này, cấu hình, role, secret và báo cáo tài khoản. Không đưa thư mục ảnh riêng tư của Rao vặt lên web tĩnh.
- Đặt `DOPMART_ARCHIVE_DIR` tới thư mục phiên bản cần kiểm tra. Kiểm tra checksum trước khi restore. Sau khi phục hồi theo hướng dẫn bên dưới, đặt `DOPMART_RESTORE_URL` tới DB trống ban đầu đã nhận dump, có tên khác `dopmart-production`, dùng role sở hữu DB. Đặt `DOPMART_RESTORE_MEDIA_DIR` tới **bản sao riêng** của `media/` chứa các thư mục con `products/`, `categories/`, `classifieds/` nếu có. Không dùng thư mục gốc của archive làm bản phục hồi.
- Chạy `npm run db:production -- --restore-check` trước khi mở ghi. Mã khác 0 yêu cầu dừng và điều tra. Lệnh so khớp nghiêm ngặt theo bảng, bao gồm đơn, giao dịch thẻ, tồn kho, phiên và nhật ký. Thay đổi hợp lệ sau migration cũng có thể gây chênh lệch. Đối chiếu thủ công các thay đổi này và các giao dịch mới, không tự ghi đè DB nguồn. Nếu nguồn không còn truy cập được, không thể kết luận đã đủ mọi giao dịch sau backup.
- Nếu mất phản hồi COMMIT hoặc không công bố được báo cáo, giữ file tạm và chạy `npm run db:production -- --check`. Khi có cảnh báo báo cáo cũ, kiểm tra đúng DB và chạy `npm run db:production -- --recover-report`. Lệnh đọc các mật khẩu ứng viên, kiểm lại với hash trong DB, lưu bản báo cáo cũ và xuất lại qua file tạm. Mật khẩu không xác minh được sẽ không được in. Nếu thiếu file tạm, không có mật khẩu mới khớp hoặc Staff còn cần cập nhật, lệnh dừng. Giữ file tạm trong nơi riêng cho tới khi đã kiểm tra đăng nhập và xử lý theo quy định lưu giữ. Không chọn theo ngày sửa file.

<details>
<summary>Backup và xử lý khi nâng cấp lỗi</summary>

- Mặc định ở `%USERPROFILE%\\DOPMart-backups` theo thời điểm, có thể đặt `DOPMART_BACKUP_DIR` là đường dẫn tuyệt đối ngoài Git. Mỗi lần nâng cấp dùng thư mục mới, không tự xóa bản cũ. Bảo vệ thư mục bằng quyền hệ điều hành. Backup nằm trên máy chạy lệnh.
- Khi có thay đổi, chương trình khóa ghi bảng, sao lưu dump và media theo cùng mốc, đọc giải nén archive bằng pg_restore và kiểm tra SHA-256. Không dùng file .partial. Kiểm tra archive không thay cho diễn tập phục hồi thật trên cluster riêng. Không dùng `git clean` hay reset thư mục media.
- Lỗi trước COMMIT sẽ hủy giao dịch. Nếu mất phản hồi COMMIT hoặc DB đã commit mà công bố file tài khoản lỗi, kiểm tra lại bằng chế độ chỉ đọc và giữ file tạm. Không chạy lại mù.
- Nếu chưa có ghi mới, giữ nguyên DB lỗi và tạo DB trống riêng cùng chủ, quyền, mã hóa và locale. Kiểm tra SHA-256 trước khi phục hồi.
- Khi phục hồi vào DB đã tạo sẵn, `pg_restore` không đặt lại múi giờ mặc định của DB nguồn. Xác nhận đúng máy và tên **DB phục hồi** rồi chạy `ALTER DATABASE "ten_db_phuc_hoi" SET timezone TO 'UTC';` với tên DB vừa tạo. Không đổi múi giờ toàn cụm hoặc DB đang vận hành.
- Dùng `pg_restore --single-transaction --exit-on-error` với đích là DB phục hồi. Mở kết nối mới bằng role ứng dụng, chạy `SELECT current_database(), current_setting('TimeZone');` và kiểm tra đúng tên DB cùng múi giờ UTC. Đối chiếu cấu trúc, dữ liệu từng bảng, tồn kho, hàng giữ chỗ, đơn và số dư thẻ với mốc sao lưu trước khi chuyển kết nối hoặc đổi tên và khôi phục bản ứng dụng cũ.
- Nếu đã có ghi mới, cô lập hai bản để đối soát phát sinh trước khi chuyển. Không tự trả lại dump cũ hoặc phát lại ledger.

</details>

<details>
<summary>Đổi cấu hình kết nối · chỉ khi chủ động đổi môi trường</summary>

Trong `apps/api/.env`, kiểm tra `DATABASE_URL_LOCAL` và `DATABASE_URL_PRODUCTION`. `npm run db:local` tự chuẩn bị DB trải nghiệm 6 tháng mới nhất và chọn profile local (dùng `npm run db:local -- --switch-only` nếu chỉ đổi profile). `npm run db:production` kiểm tra/nâng cấp nếu cần rồi chọn profile production. `npm run db:status` chỉ đọc; khởi động lại API sau khi đổi profile. Không commit thông tin đăng nhập.

</details>

<details>
<summary>Dành cho phát triển · quy ước schema và xuất catalog</summary>

## Quy ước thay đổi schema

Giữ baseline tạo mới trong `apps/api/prisma/ddl.sql` đồng bộ với `schema.prisma`. Dữ liệu demo ở `dml.sql`. Trên DB demo dùng một lần, kiểm tra Prisma diff rỗng sau khi dựng lại. Kiểm tra thêm CHECK và index có điều kiện trên PostgreSQL. Với DB đang vận hành, DBA phải đối chiếu thay đổi và duyệt riêng từng bước bổ sung. Không chạy toàn bộ DDL hoặc DML trên DB đang vận hành.

## Trích bản đối chiếu từ DB chuẩn (chỉ đọc)

Giữ nguyên `DATABASE_URL` và volume ảnh trên máy đang chạy API danh mục. Storefront (5173), Admin (5174) và V43 (5175) đều gọi cùng Nest API (3000). Khởi động bằng `npm run dev:all:v43` không ghi DB hay đồng bộ ảnh. Không chạy `db:setup` trên DB chuẩn.

Chạy trên host có đúng kết nối hiện tại của API (biến môi trường host hoặc `apps/api/.env`):

```sh
cd apps/api
node --import tsx prisma/db-extract-catalog.ts
```

Cần `pg_dump` cùng major version hoặc mới hơn PostgreSQL server, trong PATH hoặc trỏ `PG_DUMP_PATH` tới executable. Lệnh dùng snapshot PostgreSQL chỉ đọc và xuất hai file trong `apps/api/prisma/catalog-baseline.generated/` (Git ignore):

- `ddl.sql`: schema của các bảng Prisma, không kèm quyền/owner.
- `dml-catalog.sql`: danh mục, sản phẩm, tồn kho, tất cả quy cách, combo/thành phần và voucher. Chỉ lưu đường dẫn ảnh; không chứa file ảnh, user/admin, mật khẩu, token, đơn hàng hay chứng từ kho. Số giữ hàng và suất combo đã sử dụng được đưa về 0 **trong bản xuất**, vì bản demo không mang theo các đơn của cửa hàng. Không thay đổi nguồn.

Xem diff với DDL đã commit và kiểm tra tương thích `schema.prisma` trước khi cập nhật baseline chung. Không commit bản xuất chứa giá vốn/dữ liệu kinh doanh nếu chưa duyệt; không ghi đè các file đã theo dõi bằng một dump chưa kiểm thử. Script từ chối ghi đè thư mục export cũ; lưu riêng bản đó trước khi xuất lại. Để chạy clone trên máy khác, cấp volume ảnh có đúng các path mà DB đã lưu.

</details>

<details>
<summary>Chỉ cho DB demo · xóa dữ liệu kiểm thử</summary>

## Reset demo đầy đủ bằng một lệnh

Dừng API. Trong `apps/api/.env` trỏ `DATABASE_URL` đến PostgreSQL **local**, ví dụ `dopmart_demo`, thuộc quyền sở hữu role đăng nhập. `dopmart` bị chặn mặc định. Khi đã chọn profile bằng `db:local` / `db:production`, kết nối trong .env được cố định, không bị biến terminal local/production cũ ghi đè. Để chạy QA trên DB fixture được chỉ định riêng, dùng tiến trình có `DOPMART_DB_PROFILE=environment` và DATABASE_URL của DB test. Nếu role có `CREATEDB`, script có thể tự tạo DB chưa tồn tại. Nếu không, tạo DB trống và chỉ định owner một lần ở pgAdmin.

```powershell
npm run db:setup
```

Trên Windows, `db:setup` dùng lại Prisma Client khi phiên bản và schema khớp và có sẵn DLL. Nếu cần tạo lại client và gặp `EPERM` ở `query_engine-windows.dll.node`, dừng cả tiến trình `npm run dev` của API bằng Ctrl+C rồi chạy lại `npm run db:setup`. Lỗi ở bước này xảy ra trước khi reset DB.

DDL đặt múi giờ mặc định của database là UTC để thời điểm ghi từ SQL và Prisma khớp nhau. Báo cáo vẫn tính ngày theo giờ Việt Nam. Sáu SKU bán theo lốc có giá đơn vị cơ sở trong `Product`, giá lốc và quy cách mặc định trong `ProductUnit`. Bộ dữ liệu có cả SKU còn hàng dưới ngưỡng nhập và SKU đã hết hàng.

- Đây là lệnh **xóa trắng dữ liệu trong schema public của DB demo**, không phải lệnh cập nhật DB cửa hàng. Lệnh chỉ chấp nhận DB UTF-8 trên loopback mang tên `dopmart_demo`, `dopmart_test`, `dopmart_qa` (có thể thêm hậu tố), do role hiện tại sở hữu. Nếu DB đã có dữ liệu, lệnh chỉ reset bản demo do setup tạo hoặc bản demo cũ có đúng dấu nhận biết. DB demo không nhận diện được, schema tùy chỉnh, extension ở public, và `NODE_ENV=production` đều bị từ chối. Riêng **DB `dopmart` local đã xác nhận chỉ chứa dữ liệu test**, dùng `DATABASE_URL` trỏ đúng DB này và thêm `DOPMART_CONFIRM_LOCAL_RESET=dopmart` trong `apps/api/.env`. Lệnh sẽ xóa schema public ngay cả khi chưa có dấu nhận diện demo. Các kiểm tra loopback, owner, UTF-8 và production vẫn áp dụng. Gỡ dòng xác nhận để khóa lại.
- Lệnh chạy đúng **`prisma/ddl.sql` → `prisma/dml.sql`** rồi kiểm tra trong một giao dịch. Nếu nạp hoặc đối soát dữ liệu lỗi trước commit, schema và dữ liệu demo cũ được giữ. Prisma kiểm thêm 44 model sau commit; nếu đã báo **DOP Mart demo DB ready** mà bước Prisma lỗi, xử lý lỗi Prisma trước khi reset lại.
- Dữ liệu gồm danh mục, sản phẩm và quy cách/ảnh theo API, tồn mở sổ và mẫu hết hàng, sản phẩm Mới/Khuyến mãi/Bán chạy/Nổi bật, đơn lẻ và đơn combo theo năm trạng thái, combo 2–4 món, giới hạn tổng/khung giờ/thời hạn, voucher phần trăm/tiền cố định, voucher hết lượt/hết hạn/sắp mở/tạm ngừng, danh sách voucher đã lưu, địa chỉ, yêu thích, giỏ nhóm đang mở/đã chốt và lịch sử nhóm đã giao xong. Có giỏ cá nhân theo quy cách, khách mới/thường xuyên/VIP, phiếu nhập nháp/đã xác nhận và nhật ký, năm trạng thái nhóm, hộp thư đã đọc/chưa đọc, bản tin nháp/đã phát hành và tài khoản nhân viên bị khóa. Các phiên đăng nhập do API tạo khi đăng nhập. Không có cờ nhập tay cho Mới, Bán chạy hay Nổi bật:
  - **Mới**: tự tính theo `Product.createdAt`, trong 14 ngày kể từ lúc tạo SKU (seed đặt ngày tạo lùi 3 hoặc 90 ngày).
  - **Bán chạy**: xếp hạng theo số đơn vị vật lý đã giao trong 30 ngày.
  - **Nổi bật**: 5 SKU đứng đầu bảng xếp hạng bán chạy đó.
  - **Khuyến mãi**: có giá gốc (`ProductUnit.oldPrice`) cao hơn giá bán, nhập ở form Sửa sản phẩm trong admin.
- Mở **`TEST_LOGIN_ACCOUNTS.generated.md`** ở thư mục gốc để lấy username/password ngẫu nhiên của 6 vai trò nhân viên và 3 khách sau mỗi lần chạy. Mật khẩu cũ không còn dùng được; file bị Git ignore và không in mật khẩu ra terminal.
- Lệnh luôn dùng bộ seed đã commit. Bản export từ `prisma/db-extract-catalog.ts` chỉ phục vụ kiểm tra/đối chiếu; không tự thay bộ demo hoặc chép dữ liệu thật vào test. Ảnh trong thư mục API không bị đổi.

### Chạy SQL trực tiếp trên DB demo trống

Nếu chỉ cần nạp schema và fixture SQL mà không cần tài khoản đăng nhập demo, dùng `psql` trên **DB demo trống đã chọn**, không dùng trên DB đang vận hành:

```sh
psql -X -v ON_ERROR_STOP=1 --single-transaction -d dopmart_demo -f apps/api/prisma/ddl.sql -f apps/api/prisma/dml.sql
```

Tùy chọn này không tạo mật khẩu hoặc Prisma Client. Nếu cần môi trường demo đầy đủ chỉ dùng `npm run db:setup` như trên.

</details>

<details>
<summary>Chỉ khi đã duyệt thay toàn bộ DB production</summary>

## Thay toàn bộ dữ liệu production · chỉ dành cho DBA

Không còn npm script reset để tránh nhầm thao tác. DBA phải chạy trực tiếp entry point có xác nhận riêng. Không dùng để khởi tạo, nâng cấp hoặc sửa lỗi; mọi trường hợp thông thường dùng `npm run db:production`.

Dừng API và đóng các kết nối production. Tạo và thử khôi phục bản sao độc lập trước khi thay DB đang có dữ liệu. Cấu hình `DATABASE_URL_PRODUCTION` trỏ đúng `dopmart-production`; nếu role ứng dụng thiếu quyền CREATEDB/đổi tên DB, dùng `DATABASE_ADMIN_URL` trỏ maintenance database `postgres` cùng host/port.

```powershell
cd apps/api
node --import tsx prisma/db-setup-production.ts
```

- Với DB trống/chưa tồn tại, dùng lệnh sync theo quy trình trên. Baseline đã duyệt gồm 16 SKU, 17 quy cách, 66 đơn vị vật lý và phiếu PN-PROD-OPENING-01.
- DB có dữ liệu và đúng marker production: terminal yêu cầu nhập chính xác `RESET dopmart-production`. DB chuẩn bị phải nạp và đối soát thành công trước khi đổi tên hai DB trong một transaction. DB cũ được giữ nguyên dưới tên backup có timestamp; DB mới mang tên production. Không xóa DB cũ, không ngắt kết nối của người khác. Nếu hủy, nạp thất bại hoặc đổi tên thất bại, DB cũ vẫn dùng được. Nếu cần khôi phục sau khi đã xác nhận thành công, DBA dừng API, giữ DB mới bằng cách đổi tên nó riêng rồi đổi tên backup về `dopmart-production`.
- Lệnh tự tạo mật khẩu seed, lưu file tài khoản mới (file cũ được lưu riêng nếu có), và cố định profile production trong .env của API (đồng bộ .env ở gốc nếu có). Cấu hình chạy API, Prisma và PostgreSQL LISTEN/NOTIFY dùng chung profile; biến terminal cũ cùng server không thể làm API quay lại DB local. Không cần chạy thêm lệnh. Để quay lại môi trường local, dùng `npm run db:local`; không reset dữ liệu.
- **Reset là thay toàn bộ dữ liệu hoạt động**, bao gồm tài khoản, đơn hàng, tồn phát sinh, voucher/thẻ trả trước, gian hàng và Rao vặt, theo baseline production đã commit, không phải lệnh nâng cấp DB vận hành.


Bản baseline có 4 tài khoản nhân viên, 3 khách và 5 gói thẻ. DB lưu tên backup cùng cluster không thay thế bản sao độc lập. Bảo vệ file tài khoản và đổi mật khẩu khi bàn giao. Nếu cần thay DB, role bảo trì cần quyền tạo và đổi tên DB. Cấu hình bí mật ngoài Git và gỡ quyền bảo trì khỏi cấu hình sau khi hoàn thành.

</details>

### Nâng cấp API có khóa checkout nhóm dùng chung
Bản sử dụng khóa PostgreSQL cấp transaction không cần migration mới. Nếu đang chạy nhiều tiến trình API, hãy dừng/drain **toàn bộ tiến trình API phiên bản cũ** (đặc biệt tiến trình có quyền đặt/hủy đơn) rồi mới khởi động các tiến trình phiên bản mới. Không chạy đồng thời API cũ dùng khóa trong bộ nhớ và API mới dùng khóa PostgreSQL. Chờ yêu cầu đang xử lý kết thúc, hoặc kiểm tra lại trạng thái đơn trên máy chủ nếu kết nối đã mất; không gửi lại bằng mã yêu cầu mới. Khóa tự giải phóng khi giao dịch kết thúc hoặc tiến trình mất kết nối.

### Passkey (Storefront V1, optional)
The existing root `npm run db:production` adds only `CustomerPasskey` and `CustomerAuthChallenge` when both are absent, preserving existing accounts, sessions and commerce data; no extra npm script. Partial schema or drift is rejected. Run the normal backup and reconciliation workflow before starting the upgraded API.

With both settings blank, the normal `npm run dev` entry point (or explicit `NODE_ENV=development`) enables Passkey for the fixed V1 origin `http://localhost:5173` and RP `localhost`. No extra command or environment setup is needed. Open that exact URL, not a LAN address. Production and ordinary non-development starts remain disabled unless both `CUSTOMER_PASSKEY_ORIGIN` and `CUSTOMER_PASSKEY_RP_ID` are configured in the effective API environment. A partial or invalid explicit pair disables Passkey rather than falling back. Example: `https://shop.example.com` and `shop.example.com` (replace with the actual storefront origin and hostname). The two must match exactly; do not use HTTP LAN IPs. Local development may use `http://localhost:5173` and `localhost`, never production. Credentials are scoped to that RP; changing domains normally requires new enrollment. Password login remains available. Desktop native browser QR/Bluetooth cross-device support, Android and iOS biometric prompts depend on actual devices and need physical acceptance testing. SSO/Windows AD is deliberately out of scope.

On push and pull requests, the commerce integration job runs the real V1 browser regression once (locale `C`) with a Chromium virtual authenticator. The visual job covers mocked browser states separately. The production sync fixture checks migration and restore on its own disposable cluster.

For a local browser regression, use an isolated disposable demo PostgreSQL database with the demo schema marker, API and V1 preview on loopback, configure the matching Passkey origin, then run `node qa/customer-passkey.mjs` with `DOP_PASSKEY_QA=1`, `DATABASE_URL`, optionally `DOP_PASSKEY_QA_SITE` and `DOP_PASSKEY_QA_API` (default localhost:4173 and 127.0.0.1:3000/api). This creates QA accounts and uses Chromium's virtual authenticator; never run against production.
