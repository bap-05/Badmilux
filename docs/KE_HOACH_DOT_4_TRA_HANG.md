# Đợt 4 · Trả hàng phía khách hàng và Admin

**Nôm · 31/12/2026 · `feature/nom-order` tích hợp `origin/DEV` tại `a9fefef`**

Mục tiêu là hoàn tất bản thử trên MySQL riêng ngày 07/01, trước báo cáo 08/01/2027. Đây là checklist triển khai. [Mục 10 của kế hoạch tổng](KE_HOACH_NOM_GIO_HANG_DON_HANG.md#dot-4) chứa đối chiếu mã nguồn, thiết kế bảng, sơ đồ trạng thái, hợp đồng API, danh sách giao diện và ca kiểm thử.

## 1. Bảy quyết định đã nhận

1. Chỉ đơn `HOAN_THANH` được gửi trong 168 giờ từ lần giao thành công gần nhất. Đơn hoàn thành sau khi hết hạn không được trả. Không xử lý đơn cũ thiếu ngày giao.
2. Chỉ trả phần khách đã nhận. Giao thiếu hoặc chưa nhận thuộc khiếu nại giao hàng riêng. Không tạo hồ sơ trả cho phần thiếu và không gia hạn vì xác minh kéo dài.
3. Hàng lỗi, giao sai sản phẩm đã nhận và không hài lòng đều cần ảnh. Mỗi hồ sơ có 1–4 ảnh JPG, PNG hoặc WebP, tối đa 5 MB/ảnh. Chỉ chủ hồ sơ và Admin có quyền xem. Khách tự trả phí gửi lại, hệ thống không tính phí.
4. Studio chỉ trả nguyên bộ. Không hoàn phí dịch vụ hoặc vật tư đã dùng. Chốt dữ liệu giá với người phụ trách Studio.
5. Mỗi đơn có tối đa một yêu cầu hiệu lực. Khách chủ động rút trước duyệt được gửi lại nếu còn hạn và đủ điều kiện. Admin xét duyệt, từ chối, duyệt một phần hàng thường và kiểm nhận. Không gửi lại sau từ chối. Giữ lịch sử, người xử lý, thời gian và kết quả từng lần.
6. Chỉ tính hoàn cho số lượng thực tế được chấp nhận sau kiểm nhận theo giá thực trả tại thời điểm mua sau ưu đãi, không lấy giá hiện tại, áp dụng ngoại lệ Studio. Nam xử lý tiền và cung cấp API. Đề xuất Nam lưu bản ghi riêng liên kết đơn, giao dịch thu, yêu cầu trả, số tiền, phương thức, thời điểm và trạng thái. Hiển thị **Chờ hoàn tiền**, **Đã hoàn tiền** hoặc **Hoàn tiền thất bại** theo kết quả thực tế. Chỉ hiện thành công khi giao dịch thành công.
7. Đã đồng ý mô hình hồ sơ, chi tiết, lịch sử, ảnh. Nôm viết migration khi triển khai. Thử trên DB riêng. Chỉ đưa lên Aiven sau khi ổn định và nhóm thống nhất.

Nôm phụ trách cả hai giao diện và API trả hàng. Với đơn thông thường, Nôm chỉ làm phía khách. Giữ nguyên trang quản lý đơn Admin. Giỏ, địa chỉ và tạo đơn chỉ cần kiểm thử hồi quy.

## 2. Quyết định đã chốt và phần cần phối hợp

- [x] **Giá hoàn** · Nếu xác định được món hưởng ưu đãi, dùng đúng giá thực trả của món đó. Nếu không, lấy giá trị thực trả của dòng × lượng thực tế được chấp nhận / lượng mua. Ví dụ 3 món giá 100.000 đồng, 1 món giảm 30.000 đồng thì hoàn 90.000 đồng cho 1 món theo bình quân. Tổng hoàn không vượt thực trả.
- [x] **Kiểm nhận** · Bắt buộc ghi lý do cho phần không được chấp nhận, kể cả hàng gửi về thiếu. Chỉ tính tiền cho phần được chấp nhận, tách số nhập kho bán lại được.
- [x] **Trạng thái** · Chỉ khi kiểm nhận và chấp nhận toàn bộ sản phẩm trên đơn gốc mới chuyển `HOAN_THANH → HOAN_HANG`. Trả một phần, từ chối hoặc rút giữ `HOAN_THANH`. Theo dõi tiền riêng dù giao dịch chờ hoặc thất bại.
- [ ] **Bên giao hàng** · Thống nhất nguồn số lượng khách thực nhận theo dòng. Mua 3 nhận 2 chỉ chọn tối đa 2 nếu đủ điều kiện. Kết quả xác minh không tự mở lại hạn.
- [ ] **Chờ nhóm xác nhận** · `QUAN_LY` và `ADMIN_TAM_THOI` có được xem ảnh, xét duyệt, từ chối và kiểm nhận trả hàng không? Chưa cấp quyền khi chưa xác nhận. Chỉ `ADMIN` chính được phê duyệt hoàn tiền.
- [ ] **Studio, Ngọc và Nam** · Chốt giá bộ vợt, vật tư đã dùng, cách nhập từng SKU và thời điểm bàn giao tiền. Không cộng khoản giao đi vào giá sản phẩm.

## 3. Thứ tự thực hiện

### 4.1 · Database · 01–02/01

- [x] Rà Alembic head mới nhất. Migration [0019](../backend/alembic/versions/0019_order_returns.py) nối tiếp [0018](../backend/alembic/versions/0018_order_gifts.py). Không thêm bảng khiếu nại vào migration trả hàng.
- [x] Thiết kế `yeu_cau_tra_hang` chỉ giới hạn duy nhất theo đơn đối với hồ sơ đang hiệu lực, giữ các lần đã rút, `chi_tiet_tra_hang` duy nhất theo hồ sơ và dòng đơn, `lich_su_tra_hang` chỉ ghi thêm, `minh_chung_tra_hang` lưu ảnh WebP riêng tư.
- [ ] Thử migration, FK, khóa duy nhất, dữ liệu cũ và khôi phục trên MySQL riêng. Giữ nguyên `ck_thanh_toan_flow`, không dùng khoản thu để ghi hoàn một phần.

### 4.2 · Backend khách và điều kiện trả · 03/01

- [ ] Tính hạn từ lần vào `DA_GIAO` gần nhất trong lịch sử. Kiểm tra lại phiên, chủ đơn, lượng đã nhận, trạng thái, hạn và lịch sử hồ sơ ở mỗi lần gửi.
- [ ] Loại giao thiếu và chưa nhận khỏi lý do trả ở API. Đọc dữ liệu thực nhận từ luồng giao hàng. Không tự suy đủ số lượng từ trạng thái đơn.
- [x] API kiểm tra điều kiện, gửi kèm ảnh, xem tiến độ, rút và gửi mới sau rút với khóa mới. Chặn gửi lại sau từ chối. Kiểm tra ảnh thật, giới hạn dung lượng, dọn tệp lỗi và bảo vệ từng lần xem. Khóa chống lặp, kiểm tra phiên bản khi hai tab cùng thao tác.

### 4.3 · Backend Admin, kho và tiền · 04/01

- [x] Danh sách, chi tiết, duyệt đủ/một phần, từ chối có lý do, kiểm nhận theo dòng. Phân biệt số duyệt, thực nhận, chấp nhận và có thể bán lại. Bắt buộc lý do cho phần không chấp nhận. Đối chiếu mọi dòng với đơn gốc khi chốt kiểm nhận.
- [ ] Kiểm tra quyền ở backend. Lưu lịch sử cùng giao dịch. Phối hợp Ngọc ghi kho đúng một lần. Không dùng đường `GIAO_THAT_BAI → HOAN_HANG` của [luồng cũ](../backend/app/services/order_stock.py) để nhập cả đơn.
- [ ] Đối chiếu tổng đã hoàn, đang chờ và đề nghị mới với tiền thực trả trước khi bàn giao cho Nam. Chỉ Admin chính phê duyệt hoàn tiền theo [mục 9c](Badmilux-nghiep-vu-don-hang.md). Không tự thực hiện COD, Stripe hay đánh dấu đã hoàn khi mới duyệt trả.

### 4.4 · Frontend khách · 05/01

- [x] Cập nhật [danh sách và chi tiết](../frontend/src/pages/CustomerOrders.tsx), [thao tác](../frontend/src/pages/OrderActions.tsx). Hiện hạn, số lượng bị khóa, lý do, nút yêu cầu hoặc theo dõi theo quyền API trả về.
- [x] Form chọn toàn bộ phần hợp lệ hoặc từng dòng, lý do, ghi chú, ảnh và xác nhận giới hạn một yêu cầu có hiệu lực. Dùng đúng ID dòng cho các bộ Studio khác cấu hình.
- [x] Trang theo dõi riêng, rút trước duyệt, gửi lại khi đủ điều kiện, xem lịch sử từng lần, kết luận công khai và trạng thái tiền. Lỗi API không được hiển thị thành công.

### 4.5 · Frontend Admin · 06/01

- [x] Mở route `/admin/tra-hang` và chi tiết riêng qua [AppRoutes](../frontend/src/routes/AppRoutes.tsx). Thêm menu theo quyền, giữ nguyên `/admin/don-hang`.
- [x] Danh sách, bộ lọc, xem ảnh, xét từng dòng, bắt buộc lý do từ chối từng phần, kiểm nhận, lịch sử và kết quả hoàn tiền chỉ đọc.

### 4.6 · Nghiệm thu · 07/01

- [ ] Chạy pytest với [DB thử](../compose.cart-test.yml), Playwright với [ứng dụng thử](../compose.cart-local.yml) và build frontend. Đối chiếu đủ ma trận mục 10.7 của kế hoạch tổng.
- [ ] Kiểm tra hoàn thành muộn, gửi sát hạn, khiếu nại qua hạn, nhận một phần, rút đồng thời với duyệt, gửi lại sau rút trong/ngoài hạn, gửi lại sau từ chối, hai tab, ảnh sai hoặc khác chủ, hai cấu hình cùng SKU, giá hiện tại thay đổi, ưu đãi một phần và khoản hoàn thất bại.
- [ ] Thử duyệt 3, nhận 2, chấp nhận 1. Chặn khi thiếu lý do, chỉ hoàn cho 1. Phân biệt trả đủ hồ sơ với trả đủ đơn. Kiểm tra chuyển trạng thái một lần, hoàn lặp, vượt trần và vai trò chưa được cấp quyền.
- [ ] Demo khách gửi hai dòng, Admin duyệt một phần, kiểm nhận và ghi kho một lần, khách xem kết luận và tiến độ tiền. Dùng hồ sơ khác cho tình huống từ chối và rút.
- [x] Ghi kết quả thực tế, phần giả lập và điểm chưa nghiệm thu. Chưa có API Nam thì chỉ dùng dữ liệu giả lập trong kiểm thử, không công bố giao dịch thành công.

## 4. Bản thử và kết quả kiểm tra

Ngày 31/12/2026, Aiven `badmilux_shop` đã nâng từ `0018_order_gifts` lên `0019_order_returns`. Đã kiểm tra bốn bảng, chín khóa ngoại, khóa duy nhất cho đơn đang xử lý và truy vấn danh sách. Ứng dụng chạy trên máy phát triển tại http://localhost:5173 và http://localhost:8000/docs. Sau khi lấy nhánh có migration này, chạy `docker compose up -d --build` để cập nhật ứng dụng. Không seed hay chạy lại migration trên Aiven.

Các kiểm thử có ghi dữ liệu chỉ dùng MySQL tạm và [Compose riêng](../compose.cart-local.yml) tại http://127.0.0.1:5180. API thử tại http://127.0.0.1:8011/docs.

- 213 kiểm thử backend đạt trên MySQL tạm. Đã thử nâng lên 0019, hạ về 0018 khi bảng trả còn trống và nâng lại 0019. Migration từ chối hạ khi đã có hồ sơ để tránh mất dữ liệu.
- 28 kiểm thử Playwright đạt ở [trả hàng](../frontend/tests/returns.spec.ts), [lịch sử đơn](../frontend/tests/order-history.spec.ts), giỏ hàng và đặt hàng với API mô phỏng. Frontend build thành công. Lint các file nguồn trả hàng đạt, lint toàn frontend còn 7 lỗi và 4 cảnh báo ngoài phần thay đổi.
- Đơn quà tặng miễn phí không có giao dịch thu nên không mở yêu cầu hoàn. Khi một dòng có cả hàng mua và hàng tặng mà không nhận diện được từng món, dùng giá thực trả bình quân trên dòng. Dòng tặng toàn bộ có giá trị hoàn bằng 0.
- [Một ca tích hợp hai phiên](../frontend/cart-integration/returns.spec.ts) đạt qua API thật trên DB riêng. Khách mua 3 món, yêu cầu trả 2, Admin duyệt và chấp nhận 1. Cả hai thấy kết quả kiểm nhận, tiền đề nghị hoàn 90.000 đồng. Đơn vẫn hoàn thành. Chưa thực hiện giao dịch tiền.

### Thử thủ công trên máy

Khi bộ Docker riêng đang chạy, dùng lệnh sau trong CMD để tạo cặp tài khoản thử mới và đơn đủ điều kiện. Lệnh chỉ hoạt động với DB thử. Không lưu thông tin đăng nhập vào Git.

```cmd
docker exec badmilux-cart-local-api-1 python -m scripts.returns_local_fixture
```

Đăng nhập bằng `buyer` ở cửa sổ thường và `admin` ở cửa sổ riêng tư tại cùng địa chỉ 127.0.0.1:5180. Chọn **Đơn hàng của tôi → Trả hàng**. Sau khi gửi, vào **Admin → Trả hàng**, tìm mã đơn, mở hồ sơ và ảnh, nhập số duyệt từng dòng (0 để từ chối), rồi kiểm nhận. Tải lại trang khách để xem kết quả. Dữ liệu thử nằm trong bộ nhớ và sẽ mất khi dừng MySQL thử.

### Hợp đồng tích hợp còn mở

- [API](../backend/app/api/v1/endpoints/returns.py) nhận JSON với `requestKey`, `version`, `received: true`, `items` và `images` dạng Base64 thuần. [Bộ xử lý ảnh](../backend/app/services/return_images.py) nhận ảnh tĩnh tối đa 24 megapixel, đọc tối đa 5 MB/tệp, thu nhỏ cạnh dài về tối đa 2048 pixel và mã hóa WebP trước khi lưu vào DB. Chỉ trả ảnh sau kiểm tra quyền. Cần cân nhắc dung lượng Aiven trước triển khai.
- [Nghiệp vụ trả hàng](../backend/app/services/returns.py) dựa vào lần xác nhận nhận của chủ đơn, khai báo của khách và số lượng mua. Hiện báo chưa nhận chỉ có thông báo cấp đơn. Nếu có báo cáo, chặn cả đơn đến khi có dữ liệu xác minh. Chưa đối chiếu tự động số thực nhận riêng từng dòng khi khách báo thiếu.
- [Giá hoàn](../backend/app/services/return_pricing.py) làm tròn một lần đến đồng, từ nửa đồng làm tròn lên. Studio dùng cấu hình đã hoàn tất làm căn cứ loại dây, quấn cán và công ghi trên dòng. Chờ xác nhận cách nhận diện vật tư thực sự đã dùng. Kho chỉ cộng biến thể chính theo số bán lại được.
- Nam đọc mã đơn, mã thanh toán, mã yêu cầu và số tiền đề nghị từ hồ sơ đã kiểm nhận. Sau khi đối soát, dịch vụ thanh toán có thể gọi nội bộ `sync_refund_result` trong giao dịch của mình với `case_id, order_id, payment_id, reference, value, status`. Dùng mã tham chiếu ổn định. Không có API công khai để tự ghi đã hoàn. Nam cần kiểm tra tổng các giao dịch ngoài module, xử lý tiền thật và kết nối kết quả. Hiện mới kiểm thử đồng bộ với dữ liệu thử.
