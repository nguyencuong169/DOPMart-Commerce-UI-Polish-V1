# DOP Mart v39 · Nghiệm thu prototype

Bản giao diện giữ nguyên bản dựng v38. Mốc so sánh sàn diễn là v36 (a0726c4). Dữ liệu, xác nhận và tình huống lỗi là mô phỏng cục bộ.

## Chạy lại

Cần Python với Playwright, Pillow và Chromium. Có thể đặt CHROME tới file thực thi Chromium. REFERENCE trỏ tới thư mục dist đã dựng riêng từ v36.

```sh
npm test
npm run build
export SHOTS=/tmp/dop-review
python tests/ui/flows.py
python tests/ui/acceptance.py 390 844 group personal cases stress pages keyboard
python tests/ui/acceptance.py 1440 900 group personal pages keyboard
REFERENCE=/tmp/ref36 python tests/ui/tour.py
```

## Phạm vi đã kiểm tra

- Chromium ở 320×568, 390×844, 768×1024, 844×390, 915×412, 1024×768 và 1440×900. Kiểm tra tràn ngang, điểm chạm trên sàn diễn, danh mục, chi tiết, giỏ, nhận hàng, Back và dữ liệu nháp.
- 390 và 1440 px kiểm tra tìm kiếm, kết quả rỗng, biến thể, mã giảm giá, lỗi nhập, đơn cá nhân, tạo nhóm, chọn món theo người, khóa và mở nhóm, xác nhận đơn thử. Kiểm tra Enter, Tab, Shift+Tab, Escape và trả focus ở giỏ trống.
- 390 px kiểm tra 16 thành viên và 16 mặt hàng, lỗi tải, ảnh, tồn kho, giá, mã hết hạn, đóng cửa, lỗi gửi và kết quả chưa rõ. Thử ngắt mạng sau khi trang đã tải.
- So sánh ảnh giảm chuyển động của ba tab ở 390 và 1440 px. Cả sáu ảnh khớp v36. Với chuyển động bình thường, hai lần đổi tab ghi nhận trung bình 19 và 19 ms mỗi khung trên mobile, 18 và 17 ms trên desktop. Mỗi lần trên mobile có một khung trên 50 ms. Đây là mẫu đo ngắn trong môi trường mô phỏng.

## Trước khi đưa vào vận hành

Kiểm tra lại trên Android và iOS thật với bàn phím ảo, thanh trình duyệt, vùng an toàn, TalkBack và VoiceOver. Chưa kiểm tra khởi động ngoại tuyến, giao dịch thật hoặc đồng bộ nhóm nhiều thiết bị. Khi tích hợp máy chủ cần kiểm tra quyền, tồn kho và chống gửi trùng tại máy chủ.
