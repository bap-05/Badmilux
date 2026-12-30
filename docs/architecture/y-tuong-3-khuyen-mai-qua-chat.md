# Ý tưởng 3 — Đề xuất và áp dụng khuyến mãi qua chat

Ghi chú cho lần triển khai sau. Yêu cầu **“làm Ý tưởng 3”** chỉ việc tra, đề xuất và áp dụng ưu đãi đúng thời điểm cho mặt hàng khách đang xem hoặc chọn mua. Việc áp dụng vào đơn dùng luồng đặt hàng của [Ý tưởng 1](y-tuong-1-dat-hang-qua-chat.md).

## Trải nghiệm của khách

1. Khi bot gợi ý sản phẩm hoặc khách chọn một mặt hàng để mua, FastAPI tra khuyến mãi đang có hiệu lực theo thời điểm hiện tại và múi giờ của shop. Đối chiếu sản phẩm hoặc SKU, số lượng và các điều kiện áp dụng từ dữ liệu Aiven.
2. Nếu SKU khách đang chọn đủ điều kiện, bot chủ động báo mức giảm, giá sau giảm và thời gian kết thúc khi có. Có thể hiện **Xem ưu đãi** trên thẻ sản phẩm. Ví dụ minh họa “Bản 4U/G5 bạn đang xem đang được giảm 150.000 đ, còn 1.350.000 đ trong chương trình hôm nay.”
3. Nếu SKU đang chọn không được giảm nhưng có một biến thể hoặc mặt hàng khác phù hợp nhu cầu và có ưu đãi, bot có thể đề xuất để khách cân nhắc. Chỉ đổi sang lựa chọn khác khi khách chọn rõ. Nếu chương trình cần mã, hướng dẫn khách nhập mã và báo kết quả kiểm tra trước khi xác nhận đơn.
4. Trong bản xem trước đơn, hiển thị giá gốc, tên ưu đãi, số tiền giảm, giá sau giảm, phí giao và tổng phải trả. Khi khách xác nhận, backend kiểm lại hiệu lực, SKU, số lượng, hạn mức còn lại và tồn kho. Nếu giá hoặc điều kiện thay đổi, cập nhật bản xem trước và xin khách xác nhận lại trước khi tạo đơn hoặc mở phiên thanh toán mới.
5. Khi tạo đơn, backend lưu khuyến mãi đã áp dụng và mức giảm của từng dòng hàng cùng số tiền chốt. Tin xác nhận thành công có thể nhắc tổng tiền khách đã tiết kiệm nếu đơn có ưu đãi, rồi hiển thị mã đơn và nút **Theo dõi đơn hàng** theo Ý tưởng 1.

## Điểm tích hợp

- Kiểm tra lại cấu trúc `khuyen_mai`, `san_pham_khuyen_mai`, `bien_the_khuyen_mai` và dữ liệu giảm giá trong `chi_tiet_don_hang`. Dùng chung cách tính ở backend cho bản xem trước, đặt đơn và thanh toán.
- Bot diễn đạt ưu đãi từ kết quả backend trả về. Điều kiện cộng dồn, mã giảm và giới hạn lượt dùng lấy theo chương trình shop đã cấu hình.
- Ưu tiên kiểm thử các ca đúng và sai SKU, hết hạn giữa lúc xem trước và xác nhận, hết lượt khi nhiều khách cùng đặt, và gửi lại cùng yêu cầu xác nhận.
