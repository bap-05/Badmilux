# Luồng và cách triển khai chat Badmilux

Bản chat hiện tại chạy được trên Docker với MySQL Aiven. Khách có thể tìm vợt, giày, trang phục, dây cước, túi và phụ kiện, hỏi giá và tồn kho, gửi thẻ sản phẩm hoặc ảnh, rồi chuyển hội thoại cho người bán. Bộ câu hỏi **Tìm vợt** vẫn phục vụ riêng việc chọn vợt theo lối chơi. Realtime đã được kiểm thử với khách và admin trên môi trường MySQL thử nghiệm. Ca hỏi tồn kho từ thẻ sản phẩm cũng đã được xác nhận trên Aiven.

## Luồng xử lý trong khung chat

```mermaid
flowchart TD
    Open["Khách mở Badmilux Companion"] --> Session{"Đã đăng nhập?"}
    Session -->|Chưa| Guest["Xem lời chào và dùng bộ câu hỏi Tìm vợt"]
    Session -->|Rồi| Input["Gửi câu hỏi hoặc ảnh cần tư vấn"]
    Input --> Save["FastAPI lưu lượt chat và đọc SKU gần đây"]
    Save --> Intent{"Khách cần gì?"}
    Intent -->|Tư vấn sản phẩm, hỏi giá hoặc tồn| Catalog["Quy tắc và model nhận diện ý định<br/>Tra SKU, giá, tồn và thông số từ MySQL Aiven"]
    Intent -->|Đọc sản phẩm trong ảnh| Image["Gemini đọc tên hoặc SKU nhìn thấy"]
    Image --> Catalog
    Intent -->|Hỏi hỗ trợ, ngoài phạm vi hoặc muốn gặp shop| Help["Trả lời hướng dẫn hoặc mời Nhắn chủ shop"]
    Catalog --> Reply["Trả thông tin và thẻ sản phẩm<br/>Gemini có thể soạn lời tư vấn"]
    Help --> Confirm{"Khách xác nhận nhắn shop?"}
    Confirm -->|Có| Handoff["Chuyển hội thoại sang chờ và báo cho admin"]
    Confirm -->|Chưa| Input
    Handoff --> Shop["Admin mở lịch sử và nhận hội thoại khi trả lời đầu tiên"]
    Shop --> Chat["Khách và shop nhắn tiếp realtime<br/>Bot vẫn hỗ trợ tra giá, tồn và thông số"]

    classDef data fill:#e6f3eb,stroke:#528674,color:#173b30;
    classDef human fill:#fff4df,stroke:#bb9354,color:#4d351a;
    class Catalog,Reply data;
    class Help,Confirm,Handoff,Shop,Chat human;
```

Model đã train bằng Python giúp hiểu các cách hỏi như “Cây đó còn dư mấy chiếc?”. FastAPI dựa vào SKU trong lượt chat gần đây để tra dữ liệu. Nếu còn nhiều mẫu có thể khớp, bot hỏi lại để khách chọn. Nếu Gemini lỗi hoặc hết lượt, bot vẫn có thể trả thẻ và câu trả lời theo mẫu từ catalog. Khi chưa đọc được ảnh, bot xin tên hoặc SKU để tra tiếp.

### Một lượt nhắn với người bán

```mermaid
sequenceDiagram
    participant C as React khách hàng
    participant A as FastAPI
    participant D as MySQL Aiven
    participant S as React admin
    C->>A: Xác nhận Nhắn chủ shop
    A->>D: Cập nhật hội thoại và lưu thông báo
    A-->>S: WebSocket chat.changed
    S->>A: Mở hội thoại và đọc lịch sử
    S->>A: Gửi phản hồi đầu tiên qua HTTP
    A->>D: Gán admin và lưu tin
    A-->>C: WebSocket chat.changed
    C->>A: Tải lại tin mới qua HTTP
    A-->>C: Hiển thị phản hồi của người bán
```

HTTP gửi và đọc tin nhắn. WebSocket phát tín hiệu có thay đổi để giao diện tải lại. Cả khách và admin truy cập cùng máy chủ khi dùng Wi-Fi hay 4G. Phần chạy qua hai mạng cần xác nhận lại trên tên miền deploy.

## Công cụ và vai trò

| Công cụ | Vai trò trong Badmilux |
| --- | --- |
| React, TypeScript, Vite | Khung chat khách, trang tin nhắn admin và thẻ sản phẩm. React Query tải lại hội thoại khi nhận sự kiện. |
| FastAPI, Uvicorn | API tư vấn, xác thực, hội thoại, phân quyền và endpoint WebSocket. |
| Python, Multinomial Naive Bayes | Train và chạy model nhận diện ý định trên CPU. FastAPI đọc trọng số đã lưu trong `model.json`. |
| RAG danh mục | FastAPI lọc bằng từ khóa, SKU, giá và thông số từ MySQL rồi dùng kết quả làm căn cứ trả lời. |
| Gemini API | Soạn lời tư vấn từ dữ liệu đã tra hoặc đọc tên sản phẩm trên ảnh. Key nằm ở backend. |
| MySQL Aiven, SQLAlchemy, Alembic | Lưu catalog, tồn kho, hội thoại, tin nhắn và thông báo. Alembic quản lý thay đổi cấu trúc bảng. |
| Cloudinary | Lưu ảnh chat. FastAPI kiểm tra quyền xem hội thoại trước khi cấp link ảnh ngắn hạn. |
| Docker Compose, pytest | Chạy ứng dụng và chạy kiểm thử backend với MySQL riêng. Có thể dùng Workbench hoặc DBeaver để xem database. |

Sơ đồ trong tài liệu này được viết bằng Mermaid. Để xem hoặc chỉnh riêng, chép nội dung bên trong khối `mermaid` vào [Mermaid Live Editor](https://mermaid.live/). GitHub cũng hiển thị Mermaid trong file Markdown. [Tài liệu GitHub](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams)

## Chạy thử và deploy

1. **Local.** Điền thông tin kết nối Aiven và CA trong cấu hình backend theo mẫu của repo. `GEMINI_API_KEY` dùng cho phần sinh lời tư vấn và đọc ảnh. Cloudinary dùng cấu hình backend nếu cần gửi ảnh. Chạy `docker compose up -d --build` từ thư mục `Badmilux` rồi mở [giao diện local](http://localhost:5173/).
2. **Ứng dụng công khai.** Build React với `VITE_API_BASE_URL=/api/v1`. Cho React và API dùng chung tên miền HTTPS. Reverse proxy phục vụ React và chuyển nguyên đường dẫn `/api/v1` sang FastAPI, bao gồm WebSocket `/api/v1/chat/ws`. Đặt `FRONTEND_URL` và `CORS_ORIGINS` theo tên miền thật.
3. **Backend và dữ liệu.** Áp dụng migration cho database của môi trường deploy, rồi chạy một tiến trình Uvicorn và một bản backend ở lần triển khai đầu. Kết nối WebSocket hiện được theo dõi trong bộ nhớ của tiến trình. Nếu tăng số bản backend hoặc worker, bổ sung kênh phát sự kiện dùng chung. [Cấu hình chạy local](../../docker-compose.yml)
4. **Kiểm tra trước khi bàn giao.** Với hai tài khoản, thử tìm vợt, hỏi tiếp tồn của một SKU, chuyển cho shop và trả lời theo cả hai chiều. Trên bản deploy, cho admin dùng Wi-Fi và khách dùng 4G. Trong Network → WS, kiểm tra mã `101` và sự kiện `chat.changed` khi gửi tin.

## Phạm vi hiện tại

- Tư vấn sản phẩm, tra giá và tồn, bộ câu hỏi Tìm vợt, so sánh, thẻ sản phẩm, nhắn người bán và thông báo admin nằm trong phạm vi chat hiện tại.
- Luồng chốt SKU, số lượng, địa chỉ, xem trước, tạo đơn và thanh toán qua chat được ghi ở [Ý tưởng 1](y-tuong-1-dat-hang-qua-chat.md).
- Kho FAQ chính sách đã duyệt để RAG tra cứu được ghi ở [Ý tưởng 2](y-tuong-2-faq-cho-chat.md). Bản hiện tại dùng các câu hướng dẫn có sẵn cho một số chủ đề hỗ trợ.

Chi tiết kỹ thuật có trong [tài liệu RAG và chat với shop](racket-rag-mvp.md) và [hướng dẫn train model](train-chat-intent.md).
