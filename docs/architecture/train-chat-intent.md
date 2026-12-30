# Train model nhận diện câu hỏi cho Badmilux

Model thử nghiệm đọc tin nhắn và dự đoán ý định như tìm vợt theo tầm giá, hỏi giá một mẫu, hỏi tồn kho, xem thông số hoặc nhắn người bán. Nó được train cục bộ trên CPU bằng Python. Dữ liệu gồm các câu tiếng Việt có dấu, không dấu và cách gõ tắt được soạn cho Badmilux, không lấy từ hội thoại thật của khách.

## Chạy lại trên máy

Mở terminal ở thư mục `Badmilux` chứa `docker-compose.yml`. Dùng Python 3, không cần cài thêm thư viện.

```powershell
python backend/scripts/chat_intent.py train
python backend/scripts/chat_intent.py evaluate
python backend/scripts/chat_intent.py predict "giá hơn 2tr thì sao"
python backend/scripts/chat_intent.py predict "xin chào cho tôi hỏi sản phẩm này con không"
```

Lệnh `train` đọc `backend/chat_intent/train.tsv`, học các từ và đoạn chữ thường xuất hiện trong từng nhóm câu hỏi bằng Multinomial Naive Bayes, rồi ghi model vào `backend/chat_intent/model.json`. Lệnh `evaluate` đọc 40 câu kiểm tra giữ riêng trong `holdout.tsv`. Lệnh `predict` trả về nhãn và độ chênh điểm giữa hai nhãn đứng đầu. `needs_review` có nghĩa là model chưa đủ chắc để quyết định.

| Thư mục `backend/chat_intent` | Cách dùng |
| --- | --- |
| `train.tsv` | Thêm câu mẫu theo dạng nhãn, một ký tự tab, rồi đến tin nhắn. |
| `eval.tsv` | Tập câu phát triển để kiểm tra khi bổ sung dữ liệu. |
| `holdout.tsv` | Tập đánh giá giữ riêng. Nếu dùng kết quả ở đây để sửa model, giữ một tập mới để đo lần tiếp theo. |
| `model.json` | Model đã train. Để cập nhật, sửa tập train và chạy lại lệnh. |

## Kết quả và phạm vi

Model học từ 216 tin nhắn thuộc 8 nhóm. Trên 40 câu kiểm tra giữ riêng, model đúng 32 câu, trả `needs_review` ở 7 câu và đoán sai 1 câu. Các câu tự soạn giúp kiểm tra bước đầu. Kết quả thực tế còn cần đo trên các cách nhắn đa dạng hơn, đặc biệt là hỏi giá ngắn, thông số và câu ngoài phạm vi.

FastAPI dùng model như một tín hiệu bổ sung khi khách hỏi tiếp trong chat. Chẳng hạn, sau khi khách chọn một SKU, câu “Cây đó còn dư mấy chiếc?” được nhận ra là hỏi tồn kho và được trả lời từ Aiven. Câu “Mình muốn nhích giá lên hơn 2tr xíu” dùng ngữ cảnh đang tìm vợt để lọc lại catalog trên 2 triệu. Khi model không chắc hoặc file chưa có, các quy tắc tư vấn hiện tại tiếp tục xử lý câu hỏi.

Sau khi train lại, chạy `docker compose up -d --build backend` để đưa `model.json` mới vào Docker Badmilux. Bản huấn luyện, suy luận và lọc theo giá chạy trên CPU. Gemini có thể soạn lời tư vấn sau khi FastAPI lấy dữ liệu sản phẩm.
