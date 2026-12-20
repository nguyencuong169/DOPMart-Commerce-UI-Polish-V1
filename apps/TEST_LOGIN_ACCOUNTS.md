# DOP Mart – tài khoản khởi tạo

Danh sách tài khoản chuẩn được tạo bởi `npm run db:setup`. File này chỉ lưu định danh và vai trò, không lưu mật khẩu.

| Vai trò | Tên | Username (email) |
|---|---|---|
| SUPER_ADMIN | Tú Anh | `tu.anh.admin@dopmart.vn` |
| STORE_MANAGER | Hùng Cường | `hung.cuong.admin@dopmart.vn` |
| PRODUCT_MANAGER | Ngọc Anh | `ngoc.anh.admin@dopmart.vn` |
| WAREHOUSE_STAFF | Nhân viên kho mẫu | `warehouse@demo.example` |
| SALES_STAFF | Nhân viên bán hàng mẫu | `sales@demo.example` |
| STAFF | Nhân viên mẫu | `staff@demo.example` |
| CUSTOMER | Khách hàng kiểm thử 01 | `customer01@dopmart.vn` |
| CUSTOMER | Khách hàng kiểm thử 02 | `customer02@dopmart.vn` |
| CUSTOMER | Khách hàng kiểm thử 03 | `customer03@dopmart.vn` |

Mỗi lần chạy `npm run db:setup`, các tài khoản kiểm thử được tạo mật khẩu ngẫu nhiên mới, ghi vào file local `TEST_LOGIN_ACCOUNTS.generated.md` ở thư mục gốc. File này được Git ignore. Chỉ dùng các tài khoản này trên database demo local; không dùng trên DB cửa hàng.
