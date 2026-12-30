# RAG tư vấn sản phẩm Badmilux

Bản thử nghiệm dùng catalog đang công khai trên MySQL Aiven. ChatWidget gọi `POST /api/v1/advice/rackets` bằng phiên đăng nhập hiện có. FastAPI trả câu trả lời cùng tên sản phẩm, SKU, giá, tồn khả dụng và thông số dùng làm căn cứ.

## Cách truy xuất và trả lời

1. Chuẩn hóa tiếng Việt có dấu và không dấu. FastAPI trả lời trực tiếp lời chào và hướng dẫn các mục hỗ trợ của Badmilux. Câu ngoài phạm vi nhận lời từ chối ngắn trước khi gọi model. Với yêu cầu tìm vợt, nhận diện tên sản phẩm, SKU, trọng lượng, cỡ cán và tầm giá.
2. Lấy vợt, giày, trang phục, dây cước, túi và phụ kiện từ catalog. Nhận diện danh mục, SKU, hãng, giá và biến thể như cỡ, màu, trọng lượng hoặc cỡ cán tùy mặt hàng. Gợi ý mua ưu tiên biến thể còn hàng trong tiêu chí. Khi hỏi đúng mẫu hay SKU, có thể hiển thị biến thể hết hàng kèm trạng thái. Bộ câu hỏi **Tìm vợt** dùng riêng cho vợt.
3. Xếp hạng bằng mức khớp từ khóa của câu hỏi với tên, thương hiệu, mô tả, thông số và một số quy tắc ưu tiên có thể kiểm tra. Ví dụ, tín hiệu “mới chơi” tăng ưu tiên cho thân dẻo hoặc trung bình. Mỗi mẫu đóng góp một biến thể ở câu hỏi gợi ý chung.
4. Với câu nối tiếp như “mẫu thứ hai còn hàng không?”, React gửi các SKU trong gợi ý gần nhất. FastAPI tra lại sản phẩm và biến thể theo SKU để lấy giá và tồn hiện tại. Câu hỏi còn mơ hồ sẽ được hỏi lại tên hoặc số thứ tự mẫu.
5. Khi cấu hình Gemini, FastAPI gửi thông số của tối đa ba kết quả và nhu cầu đã nhận diện để soạn một hoặc hai đoạn tư vấn, tập trung vào mẫu phù hợp và khác biệt liên quan. Với câu hỏi giá hoặc tồn của một mẫu cụ thể, FastAPI trả lời trực tiếp từ MySQL. React hiển thị giá, tồn, SKU và link từ kết quả truy vấn. Khi mô hình lỗi hoặc chưa có key, FastAPI vẫn trả kết quả catalog.
6. Khi người dùng gửi ảnh sản phẩm, FastAPI chuyển ảnh cho Gemini để đọc tên, SKU hoặc thông số biến thể ghi trên ảnh. Giá và tồn chỉ lấy sau khi đối chiếu tên hoặc SKU với catalog MySQL. Nếu không đọc được tên, chat yêu cầu ảnh rõ hơn hoặc tên mẫu.

Repo tham khảo dùng embedding và ChromaDB trên kho tài liệu. Bản này chọn truy xuất từ khóa cộng bộ lọc có cấu trúc làm đường cơ sở, phù hợp với catalog vợt nhỏ và các ràng buộc chính xác theo SKU. Để nghiên cứu bước sau, có thể so sánh với một bộ truy xuất embedding trên cùng tập câu hỏi, giữ nguyên quy tắc kiểm tra giá và tồn. [README Tech-docs-RAG](https://github.com/PotatoMine725/Tech-docs-RAG/blob/main/README.md)

## Cách thử

1. Chạy Badmilux theo README chính và đăng nhập bằng tài khoản thử nghiệm.
2. Mở **Trợ lý mua sắm** rồi hỏi “Mới chơi đánh đôi, vợt dưới 1,5 triệu?”. Khi có ít nhất hai gợi ý, hỏi tiếp “Mẫu thứ hai còn hàng không?”. Thử thêm “Astrox 100 ZZ có bản 4U không?” hoặc “Có vợt dưới 100 nghìn không?”.
3. Để bật phần sinh lời giải thích, điền `GEMINI_API_KEY` trong `backend/.env` rồi chạy `docker compose up -d backend`. Biến `RAG_GEMINI_MODEL` có mặc định `gemini-3.5-flash-lite`. Key này được dùng tại FastAPI và tách khỏi thông tin OAuth đăng nhập Google. [Gemini API](https://aistudio.google.com/api-reference/generate-content)

Chạy bộ kiểm thử với dữ liệu cố định.

```powershell
docker compose exec -T backend python -m pytest -q tests/test_racket_advice.py
```

## Tiêu chí đánh giá

| Tiêu chí | Kiểm tra |
| --- | --- |
| Đúng nguồn | Biến thể kỳ vọng xuất hiện trong tối đa ba gợi ý, chấm riêng các câu gõ SKU và tiếng Việt không dấu. |
| Đúng ràng buộc | Giá, SKU và tồn khả dụng trên thẻ khớp dữ liệu Backend. Thử thiếu hàng, sai danh mục, “dưới 1 triệu”, “hơn 2 triệu” và khoảng “2–3 triệu”. |
| Biết giới hạn | Câu ngoài chủ đề nhận lời từ chối và không gọi Gemini. Câu liên quan nhưng không có mẫu phù hợp nhận lời gợi ý đổi tiêu chí. |
| Hoạt động khi model lỗi | Kết quả catalog vẫn hiển thị nếu Gemini trả lỗi hoặc chưa có key. |
| Chất lượng phần sinh | Khi có key thật, chấm riêng lời giải thích dựa trên bằng chứng và đo thời gian phản hồi. Bộ test tự động dùng phản hồi model mô phỏng. |

## Kết quả lần thử đầu

Kiểm tra đọc catalog trên Aiven cho ra `HONOR-S6-5U-G5` và `ARCSABER-7-4U-G5` với câu hỏi dưới 1,5 triệu, trả đúng SKU `ASTROX-100-4U-G5` cho câu hỏi theo mẫu và trọng lượng, và trả danh sách rỗng với ngân sách dưới 100 nghìn. Kết quả thay đổi theo giá và tồn thực tế. Trình duyệt trên một môi trường MySQL tạm đã kiểm tra đăng nhập, mở chat, xem hai gợi ý và mở được trang chi tiết sản phẩm.

## Chat với shop

Khung chat dùng `hoi_thoai` và `tin_nhan` để lưu tin theo tài khoản. Migration `0015_chat_details` bổ sung dữ liệu thẻ, liên kết và thông tin chuyển tiếp. Lịch sử cũ trong trình duyệt chưa được chuyển vào MySQL.

- HTTP chịu trách nhiệm ghi tin, khóa phiên nhận hội thoại và lưu thông báo cho admin. Gửi lại cùng UUID trả về tin đã ghi.
- Bot gửi lời chào khi khách mở hội thoại lần đầu. Khi khách yêu cầu gặp shop, phản hồi đầu tiên của admin sẽ tiếp nhận hội thoại ngay. Migration `0016_chat_inbox` cho phép shop ẩn từng tin hoặc ẩn hội thoại đến tin cuối tại thời điểm xóa. Khách vẫn giữ lịch sử và tin mới sẽ đưa hội thoại trở lại inbox.
- WebSocket `/api/v1/chat/ws` xác thực bằng cookie phiên hiện có và báo React tải lại dữ liệu. Bản đầu chạy một tiến trình Uvicorn. Khi triển khai nhiều tiến trình cần kênh phát sự kiện dùng chung.
- Ảnh gửi chat được lưu dưới `badmilux/chat` với quyền `authenticated` trên Cloudinary. FastAPI kiểm tra quyền truy cập hội thoại trước khi cấp link ngắn hạn. [Cloudinary media access](https://cloudinary.com/documentation/control_access_to_media)
- Khi chạy công khai, frontend và proxy cần hỗ trợ HTTPS/WSS. Proxy giữ đường dẫn `/api/v1` để trình duyệt gửi đúng cookie và tên miền frontend cần nằm trong `CORS_ORIGINS`. [FastAPI WebSockets](https://fastapi.tiangolo.com/advanced/websockets/)

Dùng `compose.cart-local.yml` để thử hai tài khoản trên MySQL riêng. Chạy `compose.cart-test.yml` để kiểm tra chuyển tiếp, thông báo, gửi lại, so sánh SKU và quyền truy cập ảnh. Triển khai trên Aiven cần chạy migration trước khi bật bản backend mới.
