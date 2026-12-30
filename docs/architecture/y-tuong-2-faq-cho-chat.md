# Ý tưởng 2 — FAQ cho trợ lý Badmilux

Ghi chú cho lần triển khai sau. Trong dự án Badmilux, yêu cầu **“làm Ý tưởng 2”** chỉ việc soạn bộ câu hỏi thường gặp và nối nội dung đã được shop duyệt vào luồng truy xuất của trợ lý.

## Các câu hỏi thường gặp

| Chủ đề | Ví dụ khách hỏi | Cách trợ lý xử lý |
| --- | --- | --- |
| Chọn vợt | “Mới chơi chọn cây nào?”, “Vợt tầm 1 triệu có mẫu nào?” | Hỏi thêm tầm giá hoặc lối chơi nếu cần, rồi tìm vợt trong danh mục. |
| Giá và tồn kho | “Cây này nhiêu?”, “Bản 4U còn không?” | Xác định SKU từ câu hỏi hoặc thẻ đã gửi, rồi lấy giá và tồn hiện tại từ Aiven. |
| Giao hàng | “Có giao về Huế không?”, “Ship bao nhiêu?”, “Mấy ngày tới?” | Hỏi nơi nhận nếu cần, tra chính sách giao hàng đã duyệt hoặc mời khách nhắn shop để xác nhận. |
| Đơn đã đặt | “Đơn mình đi tới đâu rồi?”, “Mình nhập sai địa chỉ thì sao?” | Hướng dẫn khách mở mục **Đơn hàng**. Chuyển cho shop nếu cần xác minh hoặc sửa thông tin. |
| Đổi trả | “Vợt nhận bị lỗi thì sao?”, “Shop gửi nhầm bản có đổi được không?” | Tra điều kiện đổi trả đã duyệt. Nếu cần xét trường hợp cụ thể, hướng dẫn khách chuẩn bị mã đơn và mô tả tình trạng để shop kiểm tra. |
| Bảo hành | “Vợt bảo hành bao lâu?”, “Nứt khung có được bảo hành không?” | Hỏi mẫu vợt và tình trạng, rồi tra chính sách của mẫu đó hoặc mời khách nhắn shop. |
| Gặp người bán | “Cho mình gặp admin”, “Mình muốn nói chuyện với shop” | Hiện nút **Nhắn chủ shop** để khách xác nhận chuyển hội thoại. |

## Cách chuẩn bị và dùng nội dung

1. Lưu FAQ bằng Markdown. Mỗi mục có câu hỏi chính, các cách hỏi tương đương, câu trả lời shop đã duyệt và nguồn chính sách nếu có.
2. Khi khách hỏi chính sách chung, hệ thống truy xuất mục FAQ phù hợp để trợ lý trả lời. Với giá, tồn kho và thông số theo SKU, tiếp tục tra danh mục Aiven.
3. Nếu chưa có chính sách được duyệt hoặc câu hỏi cần shop kiểm tra riêng, trợ lý hỏi thêm thông tin cần thiết hoặc mời khách nhắn người bán. Ví dụ, “Bạn cho shop mã đơn và mô tả tình trạng vợt nhé. Mình có thể chuyển cuộc trò chuyện để shop kiểm tra trường hợp của bạn.”

Khi soạn nội dung thật, lấy thời hạn đổi trả, điều kiện bảo hành, phạm vi giao hàng và cách tính phí từ chính sách shop đã chốt.
