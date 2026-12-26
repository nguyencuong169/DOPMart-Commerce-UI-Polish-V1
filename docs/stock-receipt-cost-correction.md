# Điều chỉnh giá nhập sau khi đã bán — DOP Mart Admin

## Nghiệp vụ

Phiếu đã ghi kho có hai lựa chọn khi thay đổi đơn giá nhập.

- **Cập nhật giá vốn hiện hành** giữ nguyên toàn bộ chi phí và lợi nhuận đã ghi nhận. Giá vốn bình quân tồn kho và giá bán cơ sở được tính theo quy tắc hiện hành.
- **Hiệu chỉnh giá nhập sai** dùng giá vốn bình quân đã hiệu chỉnh để đối soát các dòng hàng đã giao kể từ phiếu nhập cuối cùng, theo đơn vị cơ sở. Hệ thống lưu bút toán chênh lệch có dấu theo từng dòng đơn, kèm phiếu nhập, ngày ghi nhận, người sửa, lý do và giá vốn trước/sau. Giá bán, tổng tiền, số lượng và giá vốn snapshot gốc của đơn hàng không đổi.

Báo cáo quản trị DOP Mart hiển thị giá vốn sau điều chỉnh = giá vốn snapshot + tổng bút toán; lợi nhuận gộp = doanh thu thuần tiền hàng - giá vốn sau điều chỉnh. Bút toán được phản ánh vào kỳ ghi nhận **đơn đã giao**; thời điểm thực hiện hiệu chỉnh được lưu riêng trong lịch sử trên phiếu. Không dùng đây để tự động ghi sổ kế toán pháp định hay điều chỉnh hóa đơn thuế.

Ví dụ nhập 100 lon ở 10.000đ, bán 30 lon ở 11.500đ, sửa giá nhập lên 12.000đ theo chế độ hiệu chỉnh. Doanh thu đơn gốc 345.000đ; giá vốn gốc 300.000đ; điều chỉnh +60.000đ; giá vốn sau điều chỉnh 360.000đ; lợi nhuận gộp -15.000đ; tồn kho 70 lon, trị giá 840.000đ. Giá bán cơ sở mới 13.800đ.

## Đối soát và hạn chế

- Preview server là dữ liệu chỉ đọc, được tính từ phiếu, tồn kho, cơ sở giá vốn, stock movement và snapshot đơn hàng. PATCH tính lại trong Serializable; token preview và trạng thái phiếu phải khớp.
- Chỉ áp dụng cho dòng thay đổi đơn giá. Từ chối tự động hiệu chỉnh hồi tố khi đã có nhập/điều chỉnh tăng kho sau phiếu, có hàng đang giữ cho đơn chưa giao, xuất kho thủ công/không khớp số lượng đơn, đơn đặt trước phiếu, hoặc thiếu snapshot/basis xác thực. Khi đủ dữ liệu, hiệu chỉnh tiếp theo chỉ ghi chênh lệch so với giá vốn hiệu lực đã điều chỉnh, tránh cộng trùng.
- Đơn vị bán lốc/hộp và thành phần combo sử dụng quantity × unitMultiplier từ snapshot. Giá bán cơ sở 115% giá vốn, làm tròn 100đ; pack/combo có giá cấu hình độc lập. Sai số làm tròn giá vốn bình quân theo VND có thể làm tổng phân bổ lệch nhẹ so với chênh lệch hóa đơn.
- API cũ không gửi mode giữ hành vi CURRENT_ONLY. API mới gửi mode và previewToken. Chỉ SUPER_ADMIN và STORE_MANAGER được xem preview, lưu hoặc đọc bút toán.
- Không tự động backfill giao dịch đã sửa trước bản nâng cấp. Không triển khai hoàn trả hàng hoặc kế toán nhiều kỳ đã khóa sổ trong phạm vi này.

## Triển khai

1. Sao lưu và kiểm tra database mục tiêu. Trên bản sao thử nghiệm, chạy `npm run db:sync:production -- --check`, sau đó dùng quy trình [nâng cấp production](database-workflow.md) đã duyệt. Khối thêm `OrderCostAdjustment` nằm trong `ddl.sql`, không chạy SQL thủ công; bảng mới phải rỗng, số liệu cũ giữ nguyên. Không chạy db:setup trên DB thật. Schema mới và DDL canonical dành cho database demo đã đồng bộ.
2. Chạy `npm run db:generate`, `npm run check` hoặc build/typecheck/test riêng cho API và Admin theo quy trình hiện hành.
3. Trên bản sao DB thực nghiệm, kiểm tra `POST /api/admin/inventory/receipts/:id/cost-preview`, `PATCH /api/admin/inventory/receipts/:id/cost`, lịch sử `GET /api/admin/inventory/receipts/:id/cost-adjustments`, Dashboard và Báo cáo / XLSX.
4. Triển khai API và Admin đồng bộ. Không xóa bảng điều chỉnh khi rollback vì có thể đã phát sinh bút toán cần bảo tồn.

## Kiểm thử bổ sung

- `apps/api/tests/order-cost-adjustment-migration.integration.mjs` dùng một database rỗng được chỉ định rõ, tạo baseline rồi áp dụng migration, so sánh digest dữ liệu hiện có.
- `apps/api/tests/stock-receipt-cost-adjustment.integration.mjs` dùng database QA được seed lại theo DDL/DML, API loopback, biến DOP_GROUP_PARITY_FIXTURE=1. Có thể chạy với OPENING=0 hoặc OPENING=50, cung cấp email/password admin test. Tùy chọn DOP_QA_WAREHOUSE_PASSWORD kiểm tra phân quyền kho.
- `qa/admin-receipt-cost-impact.py` dùng fixture riêng của integration test khi DOP_RECEIPT_UI_FIXTURE=1, API 3000 và Admin 5174. Kiểm tra preview, hủy, lưu, responsive, lịch sử và báo cáo.
