# Ý tưởng 1 — Đặt hàng và thanh toán qua chat

Ghi chú cho lần triển khai sau. Trong dự án Badmilux, yêu cầu **“làm Ý tưởng 1”** chỉ luồng dưới đây.

## Trải nghiệm của khách

1. Khi khách bấm mua từ thẻ sản phẩm hoặc nhắn muốn mua, bot xác định sản phẩm và biến thể từ thẻ đang nói tới. Nếu có nhiều lựa chọn, bot hỏi lại mẫu hoặc SKU. Sau đó bot hỏi **“Bạn muốn mua bao nhiêu?”** và kiểm tra tồn kho hiện tại.
2. Bot xin tên người nhận, số điện thoại, địa chỉ giao hàng và ghi chú nếu có. Khách có thể chọn địa chỉ đã lưu hoặc nhập địa chỉ mới.
3. Hiện nút **Dùng vị trí hiện tại** để khách tự chọn có chia sẻ hay không. Nếu khách đồng ý, lấy vị trí để đặt ghim giao hàng trên đơn. Khách kiểm tra ghim và xác nhận địa chỉ bằng chữ vì vị trí hiện tại có thể khác địa chỉ nhận hàng. Nếu khách từ chối hoặc thiết bị lấy vị trí thất bại, luồng vẫn tiếp tục với địa chỉ nhập tay.
4. Chat hiện bản xem trước gồm sản phẩm, biến thể, số lượng, đơn giá, phí giao hàng, tổng tiền, người nhận và địa chỉ. Khách có thể sửa rồi chọn **COD** hoặc **Stripe** và bấm xác nhận.
5. Backend kiểm tra lại giá và tồn kho lúc xác nhận. Với **COD**, tạo đơn với trạng thái chờ thu tiền khi giao. Với **Stripe**, tạo phiên thanh toán cho đơn và mở trang thanh toán Stripe. Chat hiện mã đơn và link xem đơn, cập nhật trạng thái thanh toán theo kết quả đã xác minh từ backend. Bấm xác nhận nhiều lần chỉ tạo một đơn cho cùng đề xuất.
6. Khi đặt hàng thành công, chat gửi lời cảm ơn kèm mã đơn và nút **Theo dõi đơn hàng**. Mẫu tin nhắn là “Cảm ơn bạn đã đặt hàng tại Badmilux! Đơn **{mã đơn}** đã được đặt thành công. Bạn vui lòng theo dõi đơn hàng để cập nhật tiến độ nhé.” Với **COD**, hiển thị thêm **Thanh toán khi nhận hàng**. Với **Stripe**, trong lúc chờ kết quả chỉ hiện trạng thái **Chờ thanh toán**. Gửi lời cảm ơn xác nhận thành công sau khi backend xác minh thanh toán. Mỗi đơn chỉ có một tin xác nhận thành công trong hội thoại.

Phần đề xuất và áp dụng ưu đãi trước khi khách xác nhận nằm trong [Ý tưởng 3](y-tuong-3-khuyen-mai-qua-chat.md).

## Điểm tích hợp khi bắt đầu làm

- Dùng `de_xuat_dat_hang` để lưu đề xuất gắn với hội thoại và liên kết đơn sau khi xác nhận. Chat thu thập lựa chọn của khách. Backend tính tiền, kiểm tra tồn kho, tạo đơn và cập nhật thanh toán qua luồng dùng chung với checkout.
- Router hiện có API COD theo mã đơn. Khi triển khai, kiểm tra luồng checkout và khả năng dùng lại API COD. Schema đã có các trường Stripe, còn router chính hiện chưa nối endpoint Stripe.
- Chỉ đưa ghim và thông tin giao hàng vào dữ liệu phục vụ đơn. Chat cập nhật tiến độ qua mã đơn và trạng thái. Khách nhập thông tin thẻ trên trang thanh toán Stripe.
