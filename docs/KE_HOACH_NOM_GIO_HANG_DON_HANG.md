# Kế hoạch của Nôm — Giỏ hàng và Đơn hàng Badmilux

## 1. Mốc bàn giao và cách dùng

- Nhánh triển khai **`feature/nom-cart`** tách ngày 29/12/2026 từ [DEV tại `eeba29c`](https://github.com/bap-05/Badmilux/commit/eeba29c68ba4d2408b0338ebb783abc293328995). Mốc rà soát ban đầu là [`f1aec00`](https://github.com/bap-05/Badmilux/commit/f1aec008d80445082e5ecf6d22413e057b832b90) ngày 28/12/2026.
- **Tiến độ P1.** Đã nối bốn API giỏ theo SKU với dấu +, Xem nhanh, trang chi tiết, biểu tượng giỏ, giỏ nhanh và trang giỏ. Khách chọn dòng hợp lệ để xem lại ở checkout. API báo giá, tạo đơn và thanh toán còn chờ tích hợp. Cách thử trên MySQL độc lập ở mục 8.
- **Đề xuất** là phương án thảo luận. **Cần xác nhận** là quyết định còn mở ở mục 9, gồm phí giao hàng, khuyến mãi và các bước liên quan đến tạo đơn. Khi tiếp tục, kiểm tra nhánh, trạng thái Git, thay đổi trên DEV và phân công các màn hình ở mục 3.
- Tài liệu dùng chung gồm [README](../README.md), [Frontend](../frontend/README.md), [tài khoản và email](../backend/docs/email-account.md), [dịch vụ email](../backend/docs/email-service.md) và [COD](../backend/docs/cod.md).

### Kiến trúc đã xác minh

- [Compose của ứng dụng](../docker-compose.yml) chạy Vite cổng 5173 và FastAPI cổng 8000 với MySQL Aiven dùng chung. Dùng [Compose cho giao diện và API](../compose.cart-local.yml) hoặc [Compose kiểm thử Backend](../compose.cart-test.yml) ở mục 8 để thử ghi trên MySQL độc lập.
- Đường dẫn Backend dưới đây tính từ `backend/app/`. `main.py` gắn `api/v1/router.py` tại /api/v1. Nhánh này có health, products, brands, home, auth, payments và cart. [Giỏ hàng](../backend/app/api/v1/endpoints/cart.py) dùng `current()` và cùng SQLAlchemy Session với xác thực. Xem [schema](../backend/app/schemas/cart.py), [service](../backend/app/services/cart.py) và [repository](../backend/app/repositories/cart.py). Hai endpoint COD hiện trả 503 do còn chờ tích hợp xác thực.
- Frontend tính từ `frontend/src/`. React, TypeScript, Vite, React Router qua `routes/AppRoutes.tsx`. [services/cart.ts](../frontend/src/services/cart.ts) gửi cookie bằng Axios với `withCredentials: true`. [stores/cart.ts](../frontend/src/stores/cart.ts) đồng bộ giỏ từ API, làm mới phiên qua `services/auth.ts` khi gặp 401 và bỏ phản hồi cũ khi đổi tài khoản. `stores/shop.ts` giữ dữ liệu demo riêng.
- [README frontend](../frontend/README.md) mô tả bản demo cũ. Thực tế Axios `services/api.ts` đã được `services/catalog.ts`, `services/home.ts` dùng. GET /products và /products/{slug} có dữ liệu thật, id chuỗi là slug, productId là ID sản phẩm, variants[].id là ID biến thể, sku là mã hiển thị. Không suy SKU từ nhãn. Đơn demo đã chia sẻ một phần giữa khách và Admin qua `pages/orderFlow.ts`, useAdminData và sự kiện admin-data.

## 2. Phạm vi và phối hợp

| Người | Trách nhiệm và đầu vào cần thống nhất |
|---|---|
| Nôm | Phụ trách dữ liệu, API và nghiệp vụ giỏ, tạo đơn, tồn kho, lịch sử, thao tác khách, quản lý đơn Admin, báo chưa nhận và trả hàng. Tại checkout và trang kết quả đặt hàng, Nôm chỉ tích hợp dữ liệu, API và xử lý nghiệp vụ thuộc phạm vi của mình. Nôm xây dựng API sổ địa chỉ (lấy danh sách, thêm, sửa, xóa, đặt mặc định), kết nối với trang tài khoản và checkout, đổi nhãn “Thoát phiên” thành “Đăng xuất” và giữ nguyên logic đăng xuất. Phần Admin tập trung vào quản lý đơn đã có. Tạo đơn thay khách là chức năng bổ sung theo điều kiện ở mục 8. |
| Anh Quân | Thống nhất với Nôm cách xác thực phiên, xác định tài khoản đang đăng nhập, lấy email tài khoản và kiểm tra trạng thái tài khoản, quyền quản trị. |
| Ngọc | Cùng xác nhận định danh SKU, trạng thái bán, ảnh, giá, khuyến mãi, khóa tồn, thời điểm giữ/trừ/nhả và ghi lịch sử kho. |
| Nam | Phương thức khả dụng, COD, Stripe, phiên thanh toán, giao dịch, webhook, hoàn tiền và gửi thông báo đơn hàng đến email Nôm đã lưu trong `don_hang.email_nhan`. Chốt hợp đồng sự kiện cập nhật đơn và tồn kho với Nôm. Kết quả Stripe thành công đã xác minh là căn cứ trừ số lượng đã mua khỏi giỏ đúng một lần. |
| Nhóm trưởng và người phụ trách UI | Cùng Nôm đối chiếu 14 hạng mục tại mục 3 với DEV mới nhất và phân công từng phần trước khi sửa. Người phụ trách UI thực hiện các thay đổi giao diện tại checkout và trang kết quả đặt hàng nếu cần hỗ trợ nguồn Mua ngay hoặc dữ liệu đơn. |

## 3. Danh sách 14 hạng mục phối hợp giao diện

**Đã chốt ở câu 10 mục 9.** Nôm trao đổi với người phụ trách UI để thống nhất ai làm từng phần, đối chiếu các thay đổi đang thực hiện trên cùng file và tận dụng component đã có. Với phần giao diện đã hoàn thành, Nôm kết nối API, xử lý nghiệp vụ và kiểm thử theo phân công. Các đường dẫn Frontend dưới đây tính từ `frontend/src/`.

| STT | Màn hình và file liên quan | Đã xác minh tại mốc rà soát | Nội dung cần phối hợp và nghiệm thu |
|---|---|---|---|
| 1 | **Thẻ sản phẩm** · `components/ProductCard.tsx`, `utils/catalogCards.ts` | Dấu + mở hộp chọn khi có nhiều biến thể. Với một biến thể, thêm trực tiếp qua API theo ID và số lượng 1. | Kiểm tra các sản phẩm chỉ có trong catalog API và trường hợp chỉ còn một trong nhiều biến thể có hàng. |
| 2 | **Xem nhanh** · `components/CartVariant.tsx` | Liên kết cuối hộp là **Xem chi tiết**. Nút Thêm vào giỏ mở hộp chọn khi có nhiều biến thể. | Đặt **Mua ngay** cạnh **Thêm vào giỏ**. Cả hai dùng chung hộp chọn khi có nhiều biến thể, số lượng 1. Yêu cầu đăng nhập khi khách bấm Mua ngay. |
| 3 | **Chi tiết sản phẩm** · `/san-pham/:id`, `pages/CatalogPages.tsx` | Thêm vào giỏ gửi đúng ID biến thể và số lượng khách chọn qua API, kể cả sản phẩm ngoài danh mục demo. | Đặt **Mua ngay** cạnh **Thêm vào giỏ**. Dùng selected.id và đúng quantity, kiểm tra đăng nhập khi Mua ngay. Đồng bộ trạng thái hết hàng và bố cục trên điện thoại. |
| 4 | **Giỏ hàng nhanh** · `layouts/StoreLayout.tsx` | Dùng số lượng, ảnh và giá từ API. Có chọn dòng, sửa số lượng, xóa, cảnh báo tồn kho, tạm tính, phí và tổng dự kiến. | Hiển thị ngay tại từng dòng thông báo hết hàng, số lượng còn lại nếu thiếu tồn hoặc ngừng bán theo mục 5. Cho khách sửa số lượng hoặc xóa. Giữ liên kết Xem giỏ hàng và Tiến hành thanh toán. |
| 5 | **Trang giỏ hàng** · `/gio-hang`, `pages/CommercePages.tsx` | Đã nối lấy, sửa và xóa dòng, đồng bộ ô chọn và cảnh báo với giỏ nhanh. | Kiểm tra ô tích từng dòng và **Chọn tất cả sản phẩm hợp lệ**. Hiện cảnh báo tồn kho theo dòng, tính tiền hàng, ưu đãi, phí và tổng theo các dòng đã chọn. |
| 6 | **Racket Studio** · `/ca-nhan-hoa`, `pages/ExperiencePages.tsx` | Đã vô hiệu hóa “Thêm thiết kế vào giỏ”. | Giữ nguyên giao diện, lựa chọn tùy chỉnh, xem trước, tính tổng dự kiến cùng mọi chức năng còn lại. Chờ nhóm hoàn thiện và thống nhất DB trước khi tích hợp API. |
| 7 | **Sổ địa chỉ** · `/tai-khoan/dia-chi`, `pages/AccountPages.tsx`, `components/AddressFields.tsx` | CRUD local, tự đặt địa chỉ đầu tiên và chọn lại khi xóa mặc định. Tỉnh/phường/đường ghép một dòng, có xử lý dữ liệu cũ. | Nôm nối API chung, giữ bộ chọn và ánh xạ tên địa bàn sang mã. Chỉ đổi mặc định khi khách yêu cầu. Khóa xóa địa chỉ mặc định và thông báo “Vui lòng đặt địa chỉ khác làm mặc định trước khi xóa địa chỉ này.” |
| 8 | **Đơn hàng của tôi** · `/tai-khoan/don-hang`, `pages/AccountPages.tsx`, `pages/OrderStatus.tsx` | Có bộ lọc trạng thái qua URL và thẻ đơn demo. | Hiển thị đầy đủ trạng thái đơn và thanh toán thực tế, lọc theo dữ liệu Backend và chỉ cho phép các thao tác hợp lệ với từng đơn. |
| 9 | **Chi tiết đơn hàng** · `/tai-khoan/don-hang/:id`, `pages/CommercePages.tsx` | Có tiến trình, một số đơn demo có nút hủy hoặc xác nhận nhận hàng. `/nhan-hang/:token` nằm ngoài RequireSession, tra local. | Hiển thị **Mua lại**, **Hủy đơn** kèm lý do, **Đã nhận hàng**, **Chưa nhận hàng** và **Yêu cầu hoàn sản phẩm** theo điều kiện. Chỉ chủ đơn đăng nhập thao tác xác nhận tại đây. Token demo không cấp quyền xem hoặc xác nhận đơn. |
| 10 | **Form báo chưa nhận hàng** · mở từ chi tiết đơn | Chưa thấy form riêng. | Cho khách nhập mô tả, bổ sung minh chứng nếu có, gửi báo cáo và theo dõi tiến độ, kết quả xử lý từ Admin. |
| 11 | **Form yêu cầu hoàn sản phẩm** · mở từ chi tiết đơn | Chưa thấy form yêu cầu hoàn riêng cho khách. | Chọn lý do, tải minh chứng, ghi chú, gửi yêu cầu và theo dõi trạng thái. Cho chọn dòng và số lượng nếu nhóm duyệt hoàn một phần. |
| 12 | **Quản lý đơn hàng Admin** · `/admin/don-hang`, `pages/AdminPages.tsx`, `pages/AdminCommerce.tsx` | Danh sách đã bỏ cột Sản phẩm. Chi tiết có ảnh theo SKU. Có tìm/lọc, xem, StatusPicker, liên kết nhận hàng, thêm đơn và hoàn tiền demo. | Xử lý hủy đơn kèm lý do, báo chưa nhận và yêu cầu hoàn sản phẩm. Khóa thao tác theo quyền và trạng thái, hiển thị lịch sử và kết quả từng hồ sơ. Nếu giữ liên kết nhận hàng, chỉ dẫn tới trang chi tiết có kiểm tra đăng nhập và chủ đơn. Thêm đơn thuộc phạm vi bổ sung ở mục 8. |
| 13 | **Form chỉnh sửa đơn Admin** · `pages/OrderEditor.tsx`, `pages/AdminCommerce.tsx` | Bút sửa qua query edit, cho chọn SKU, số lượng, người nhận, địa chỉ và tính lại tiền. Đã có kiểm tra editable. Tìm khách qua API nhưng còn dùng ID theo email, địa chỉ và lưu đơn demo. | Dùng quyền và trạng thái thực để khóa cả bút sửa, form và thao tác lưu khi hết điều kiện. Nếu trạng thái đổi trong khi mở form, hiển thị xung đột và tải lại đơn. Chặn sửa làm đổi tiền đã thu theo mục 5. |
| 14 | **Menu tài khoản** · `pages/AccountPages.tsx` | Chỉ hiển thị nút **Đăng xuất** gọi `logout()` cho phiên hiện tại. | Kiểm tra trong `frontend/tests/access.spec.ts` rằng nút chỉ gọi `POST /api/v1/auth/logout`. |

**Dữ liệu chung cho hai giỏ.** API cung cấp ảnh, tên, SKU, nhãn, đơn giá, thành tiền, số lượng, tồn và trạng thái từng dòng. Biểu tượng giỏ đếm toàn bộ số lượng. Giỏ nhanh và trang giỏ đồng bộ lựa chọn, tạm tính, cảnh báo theo mục 5 và thao tác tải lại khi lỗi. Phí giao hàng hiện là ước tính của giao diện. Chờ API báo giá để xác nhận phí và ưu đãi.

### Checkout và trang kết quả đặt hàng

**Phạm vi riêng của Nôm.** Tại hai trang trong `pages/CommercePages.tsx`, Nôm tích hợp dữ liệu, API và nghiệp vụ. Giữ thiết kế checkout hiện có. Nếu cần thêm hoặc sửa thành phần hiển thị cho Mua ngay, thông tin đơn hay trạng thái giao dịch, Nôm cung cấp dữ liệu và phối hợp với người phụ trách UI để họ điều chỉnh giao diện.

| Trang | Đã xác minh tại mốc rà soát | Phần Nôm tích hợp |
|---|---|---|
| Checkout `/thanh-toan` | Hiển thị đúng dòng đã chọn từ giỏ API, giữ lựa chọn khi tải lại. Khóa xác nhận đơn khi dùng giỏ API để tránh tạo đơn demo hoặc xóa sản phẩm. | Kiểm tra phiên, nhận đúng các dòng CART đã chọn hoặc SKU và số lượng BUY_NOW, kể cả giỏ rỗng và khi tải lại. Nối sổ địa chỉ, xử lý lựa chọn lưu, dùng email tài khoản mà không thêm ô nhập. Cấp SKU, chiết khấu, phí, tổng và lỗi theo dòng từ báo giá. Kiểm tra xác nhận, chống gửi lặp và tạo đơn theo mục 5. |
| Kết quả `/dat-hang-thanh-cong/:id` | Checkout demo điều hướng đến trang này sau khi tạo đơn local. | Tải lại đơn đúng chủ tài khoản. Cung cấp mã đơn, dữ liệu đơn, phương thức và trạng thái thanh toán thật để hiển thị đúng COD chưa thu, Stripe chờ, lỗi hoặc thành công. |

**Phân tách dữ liệu.** Giỏ API dùng `lineId` để sửa và xóa, `variantId` để thêm và `lineTotal` để tính tạm tính theo lựa chọn. Luồng đơn demo vẫn có `registerCheckout` dò SKU bằng chuỗi thuộc tính, useCustomerOrders trộn bản ghi Admin với đơn local. writeOrder tự chỉnh kho, lượt ưu đãi và trạng thái. Không chạy song song các tác động demo này với API thật. Giữ state giao diện, loại dữ liệu nghiệp vụ demo khỏi quá trình khôi phục phiên thật, không ảnh hưởng yêu thích hay so sánh.

## 4. Đối chiếu model và Alembic đã xác minh

Nguồn chính là [catalog.py](../backend/app/models/catalog.py) dùng ORM, [shop.py](../backend/app/models/shop.py) dùng SQLAlchemy Table và [các revision](../backend/alembic/versions/). 0001 tạo catalog, 0002_shop_erd tạo nghiệp vụ shop, 0006 bổ sung gallery biến thể, 0008 ảnh bìa, 0010_inventory_promotions mở rộng kho/ưu đãi, 0011_admin_workflows mở rộng quản trị và thanh toán, **0012_email_verification** bổ sung xác minh email, số lần đăng nhập sai và thời hạn khóa đăng nhập ở nguoi_dung. Bốn API giỏ dùng các bảng đã có. Đọc cả ALTER sau 0002. PK là khóa chính, FK là khóa ngoại, UQ là duy nhất. Các bảng nghiệp vụ chính dưới đây dùng PK id, trừ bảng nối được ghi riêng.

| Bảng | Ràng buộc và hệ quả |
|---|---|
| san_pham, bien_the_san_pham | FK biến thể về sản phẩm, UQ ma_sku và cặp sản phẩm/tên biến thể, giá gốc ≥ giá bán ≥ 0, tồn ≥ 0. Catalog lọc sản phẩm, hãng, danh mục và biến thể hoạt động. Không thấy cờ SKU mặc định trong model. |
| gio_hang, chi_tiet_gio_hang | FK người dùng bắt buộc và UQ, tối đa một giỏ/tài khoản. Xóa người dùng lan tới giỏ và dòng. FK dòng tới giỏ và biến thể bắt buộc, UQ (gio_hang_id, bien_the_id), số lượng > 0. Không lưu giá tại giỏ. |
| dia_chi | FK người dùng, tên, điện thoại, ma_dia_chi tối đa 20 ký tự và có thể null, dia_chi_chi_tiet 255, mac_dinh. Cột tính nguoi_dung_mac_dinh_id chỉ có giá trị khi mặc định và có UQ, cho phép 0 hoặc 1. Không có cột tỉnh/phường tách riêng. |
| don_hang | 0002 yêu cầu người dùng, 0011 cho phép FK null. UQ ma_don_hang, UQ (nguoi_dung_id, khoa_xac_nhan) và index biểu thức uq_guest_confirmation cho khách không có tài khoản. Khóa xác nhận bắt buộc tối đa 100. Lưu tên, điện thoại, địa chỉ giao 500, email_nhan 254 bắt buộc, ghi chú 255 tùy chọn, ngày đặt/cập nhật. Tiền hàng và phí ≥ 0, giảm từ 0 đến tiền hàng, tổng = hàng − giảm + phí. Index người dùng/ngày và trạng thái/ngày. |
| chi_tiet_don_hang | FK đơn, biến thể, FK khuyến mãi tùy chọn. UQ (don_hang_id, bien_the_id). Chụp tên sản phẩm, ma_sku, mo_ta_bien_the JSON, số lượng > 0, đơn giá ≥ 0, giảm mỗi SP trong [0, đơn giá], số được giảm trong [0, số lượng]. Không có cột ảnh riêng. CHECK không đối soát tổng các dòng với đầu đơn. |
| lich_su_trang_thai | FK đơn, FK người cập nhật có thể null, trạng thái cũ/mới, ghi chú, thời điểm. CHECK đầu đơn chỉ giới hạn tập giá trị, không kiểm soát chuyển bước, quyền hay thay đổi nội dung cùng trạng thái. 0011 có lich_su_quan_tri để phối hợp ghi vết. |
| giu_ton_kho, lich_su_kho | FK dòng đơn duy nhất, số giữ > 0, hết hạn sau lúc giữ, DANG_GIU/DA_TRU/DA_NHA. Index trạng thái/hạn. Lịch sử kho FK biến thể và người thao tác tùy chọn, loại, lý do, thời gian, trước + thay đổi = sau, trước/sau ≥ 0. |
| khuyen_mai, san_pham_khuyen_mai, bien_the_khuyen_mai | Mã duy nhất, khoảng thời gian, bật/tắt, phần trăm 1–100 hoặc số tiền dương, toàn cửa hàng/danh sách. Hai bảng nối dùng PK kép từ FK sản phẩm hoặc biến thể với khuyến mãi, mức giảm riêng ≥ 0 và giới hạn > 0 nếu có. Chưa có dịch vụ quyết toán ưu đãi cho đơn. |
| thanh_toan, su_kien_thanh_toan | FK đơn, COD/STRIPE, tiền ≥ 0, UQ Stripe session/intent và mã sự kiện. Cột tính duy nhất theo đơn có ngày thu, không đồng nghĩa mỗi đơn chỉ có một lần thử. DANG_CHO, THANH_CONG, THAT_BAI, HET_HAN, DA_HOAN_TIEN. 0011 thêm so_tien_hoan, ngay_hoan_tien, ly_do_hoan, ma_hoan_tien_stripe duy nhất. ck_thanh_toan_flow yêu cầu hoàn bằng toàn bộ số đã thu, ngày hoàn không trước ngày thu. |

**Quy tắc đã chốt cho đơn mới.** Dù migration 0011 cho phép `don_hang.nguoi_dung_id` nhận NULL, Backend phải gắn đơn với tài khoản đã xác thực từ phiên đăng nhập. Không dùng `uq_guest_confirmation` để mở luồng đặt hàng vãng lai.

### Ánh xạ địa chỉ và email theo quyết định ở câu 4

- `AddressFields.tsx` hiện dùng tên tỉnh/thành và phường/xã từ `pages/regions.json` rồi ghép với địa chỉ chi tiết. Khi tích hợp, Nôm dùng chung danh mục mã địa bàn cho sổ địa chỉ và checkout. Lưu mã vào `dia_chi.ma_dia_chi`, phần số nhà, đường và thông tin chi tiết vào `dia_chi.dia_chi_chi_tiet`. Backend kiểm tra mã và quan hệ phường/xã với tỉnh/thành. Với địa chỉ cũ thiếu mã, giữ nội dung để khách đối chiếu và chọn lại địa bàn nếu không xác định được chính xác.
- Ràng buộc duy nhất trên `nguoi_dung_mac_dinh_id` giới hạn số địa chỉ mặc định. API phải kiểm tra riêng điều kiện cấm xóa địa chỉ đang mặc định.
- Khi đặt hàng, Backend lưu địa chỉ giao đầy đủ tại thời điểm mua vào `don_hang.dia_chi_giao_hang` và chép `nguoi_dung.email` của tài khoản đăng nhập vào `don_hang.email_nhan`. Cả hai cột email đều bắt buộc, tối đa 254 ký tự. Thay đổi hồ sơ hoặc sổ địa chỉ sau đó không làm đổi thông tin đã lưu trên đơn.

### Khoảng trống và đề xuất cần phê duyệt

- **Chưa thấy** bảng hoặc trường chuyên quản yêu cầu trả sản phẩm, chi tiết trả, báo chưa nhận, người xử lý hoặc vòng đời các yêu cầu này. HOAN_HANG và ly_do_hoan của giao dịch không đủ biểu diễn yêu cầu đang chờ. Không dùng lịch sử trạng thái thay hồ sơ.
- **Đề xuất** hồ sơ gắn FK đơn, loại báo chưa nhận/trả hàng, người gửi, lý do, mô tả hoặc ghi chú theo loại yêu cầu, tham chiếu minh chứng gắn với hồ sơ, trạng thái, người phụ trách, kết quả, thời điểm gửi/cập nhật/quyết định/đóng và lịch sử thao tác. Khóa chống gửi trùng, giới hạn hồ sơ mở theo quy tắc nhóm. Báo chưa nhận đi từ mới → đang kiểm tra → đã giải quyết, lưu kết luận riêng.
- Trả hàng cần dòng liên kết hồ sơ và chi tiết đơn thuộc đúng đơn, duy nhất theo cặp, số đề nghị > 0, số duyệt, số thực nhận và số đủ điều kiện nhập lại. Khóa dòng khi kiểm tra tổng các yêu cầu mở và đã chấp nhận không vượt lượng mua. Trạng thái đề xuất chờ duyệt → từ chối hoặc chấp nhận → chờ hàng → đã nhận → kiểm tra → đóng. Tách kết quả hoàn tiền và nhập kho. **Cần xác nhận** thời hạn, mốc tính, trường hợp bắt buộc có minh chứng khi trả hàng, ngoại lệ hàng tùy chỉnh, toàn bộ hay một phần. Ưu tiên toàn bộ nếu nhóm giữ ràng buộc thanh toán hiện nay. Nếu hoàn tiền từng phần hoặc trừ phí, cần Nam cùng thiết kế bản ghi từng lần hoàn, tổng tối đa đã thu và sửa CHECK trước.
- **Racket Studio — Cần xác nhận.** Hai cấu hình có thể dùng cùng SKU. Các ràng buộc duy nhất `(gio_hang_id, bien_the_id)` và `(don_hang_id, bien_the_id)` hiện chặn lưu riêng hai dòng như vậy. Nhóm chưa chốt người thiết kế DB, cách phân biệt cấu hình, cách quản lý tồn linh kiện và phụ phí. Giữ các lựa chọn vợt, dây, màu dây, mức căng và màu quấn cán trong Studio. Việc tích hợp API đưa cấu hình vào giỏ chỉ bắt đầu sau khi nhóm hoàn thiện và thống nhất DB Studio. Giữ riêng quy tắc gộp dòng và định giá để có thể mở rộng sau này.
- **Đề xuất lưu dữ liệu phục vụ cập nhật giỏ.** Backend cần nhận biết nguồn CART hoặc BUY_NOW, dòng giỏ gốc, biến thể, số lượng đã mua và việc đã trừ số lượng khỏi giỏ cho từng đơn. Dữ liệu phải đủ để xử lý cả khi webhook Stripe đến sau khi khách đóng trình duyệt. Chưa thấy trường chuyên biệt cho nguồn checkout và dòng giỏ gốc trên đơn. Cách lưu và cơ chế chống trừ lặp cần nhóm duyệt.
- **Cần xác nhận** ảnh lịch sử nếu cần và dấu vân tay nội dung yêu cầu để phát hiện dùng lại khóa sai. Chưa thấy trường chuyên biệt cho các mục này trên đơn. Không tạo migration trong phiên này.

## 5. Luồng nghiệp vụ đề xuất

### Khi tồn kho hoặc trạng thái kinh doanh thay đổi sau khi thêm vào giỏ

**Yêu cầu đã xác nhận.** Backend kiểm tra lại trạng thái kinh doanh của cả sản phẩm và biến thể cùng tồn khả dụng của đúng SKU mỗi khi lấy giỏ, cập nhật giỏ, xem trước thanh toán và xác nhận đơn hàng. Khi đọc giỏ, lấy đủ các dòng đã lưu, kể cả SKU bị ẩn khỏi catalog công khai. Giỏ hàng nhanh và trang /gio-hang dùng chung kết quả để hiển thị ngay tại từng dòng.

| Điều kiện | Thông báo tại dòng | Thao tác của khách |
|---|---|---|
| Sản phẩm hoặc biến thể ngừng kinh doanh | “Sản phẩm không còn được bán” | Có thể xóa dòng. |
| Sản phẩm hoặc biến thể vẫn đang bán nhưng hết hàng | “Hết hàng” | Có thể xóa dòng hoặc giữ lại chờ có hàng. |
| SKU đang bán, còn N sản phẩm và N nhỏ hơn số lượng trong giỏ | “Chỉ còn N sản phẩm. Vui lòng điều chỉnh số lượng.” với N là số lượng khả dụng hiện tại | Nhập số lượng từ 1 đến N hoặc xóa dòng. |

- Giữ nguyên dòng, SKU và số lượng khách đã chọn. Không tự xóa, thay biến thể hoặc giảm số lượng. Luôn cho phép khách xóa dòng không hợp lệ. Khi khách sửa số lượng hoặc hàng có bán trở lại, cập nhật cả hai giao diện và gỡ cảnh báo nếu Backend xác nhận dòng đã hợp lệ.
- Chặn thanh toán nếu danh sách gửi mua chứa dòng không hợp lệ. Chỉ rõ các dòng cần xử lý, không tự bỏ qua dòng lỗi để đặt phần còn lại. Khách có thể bỏ chọn dòng lỗi và thanh toán các dòng hợp lệ đã tích. Dòng lỗi chưa chọn vẫn nằm trong giỏ và không chặn giao dịch.

### Giỏ → checkout và Mua ngay

1. **Đã chốt ở câu 2 mục 9.** Bắt buộc đăng nhập trước khi dùng Mua ngay hoặc đặt hàng. Nếu khách chưa đăng nhập, yêu cầu đăng nhập ngay khi bấm Mua ngay ở Xem nhanh hoặc trang chi tiết, hoặc khi vào checkout từ giỏ. Backend xác thực phiên và kiểm tra tài khoản hoạt động cho cả CART và BUY_NOW. Không nhận userId, quyền, đơn giá, phụ phí hay tổng tiền làm căn cứ từ client.
2. Ba điểm thêm gọi cùng một hàm và POST /cart/items. Dấu + và Xem nhanh dùng quy tắc đã chốt ở mục 9 và thêm 1. Chi tiết dùng biến thể và số lượng khách đã chọn. Khi đã xác định được SKU, khóa giỏ/dòng khi cộng, xử lý tạo giỏ đồng thời bằng UQ. Với POST kiểm tra lượng hiện có + lượng thêm, PATCH kiểm tra số đích tuyệt đối. Từ chối toàn bộ nếu vượt, trả lượng khả dụng và lý do. Giỏ không giữ tồn. Làm mới cả hai view và badge tổng số lượng sau thao tác, khi đổi tài khoản, mở lại hoặc quay lại tab. Tránh phản hồi cũ ghi đè kết quả mới.
3. **Thanh toán từ giỏ (CART).** Khách tích từng dòng hoặc dùng **Chọn tất cả sản phẩm hợp lệ** trên trang giỏ. Chỉ chọn các dòng được Backend cho phép thanh toán (`canCheckout`), giữ các dòng hết hàng, thiếu tồn hoặc ngừng bán trong giỏ cùng cảnh báo. Nếu dòng đã tích mất điều kiện, áp dụng quy tắc xử lý ở trên. Khi chưa chọn dòng nào, yêu cầu chọn ít nhất một dòng để tiếp tục. Chỉ gửi `lineId` và số lượng của từng dòng đã chọn khi lấy báo giá và xác nhận đơn. Backend kiểm tra quyền sở hữu, đối chiếu số lượng hiện tại và tính tiền hàng, ưu đãi, phí vận chuyển, tổng thanh toán trên phần đã chọn. Chỉ các dòng này được đưa vào đơn và giữ tồn. Giữ nguyên các dòng chưa chọn.
4. **Mua ngay (BUY_NOW).** Xem nhanh dùng số lượng 1, trang chi tiết dùng số lượng đã chọn. Khi tải lại /thanh-toan phải khôi phục đúng sản phẩm, biến thể và số lượng. Đề xuất giữ nguồn, `variantId` và `quantity` trong tham số trên URL để Backend tra lại sản phẩm từ biến thể và báo giá lại theo phiên đăng nhập. Không đưa thông tin cá nhân lên URL. Nếu dữ liệu thiếu hoặc SKU không còn hợp lệ, báo rõ và yêu cầu chọn lại. Không tự chuyển sang CART. Mở hoặc tải lại checkout không tạo đơn hay giữ tồn. Mua ngay không thêm, sửa hoặc xóa dòng giỏ ở bất kỳ bước nào, kể cả khi giỏ có cùng SKU.
5. **Sổ địa chỉ.** Dùng chung API của Nôm cho trang tài khoản và checkout. Khi tải xong, điền địa chỉ mặc định nếu khách chưa nhập hoặc chọn địa chỉ khác. Cho phép chọn địa chỉ đã lưu thuộc tài khoản hoặc nhập mới. Chỉ lưu địa chỉ mới và đặt mặc định khi khách chọn rõ từng thao tác.
6. **Đổi mặc định và xóa.** Backend kiểm tra quyền sở hữu và khóa theo tài khoản trong cùng giao dịch cho cả hai thao tác. Khi đổi, bỏ cờ cũ và đặt cờ mới cùng lúc. Khi xóa, kiểm tra lại trạng thái mới nhất và từ chối nếu địa chỉ đang là mặc định. Khách phải đặt địa chỉ khác làm mặc định trước khi xóa địa chỉ cũ. Nếu chỉ có một địa chỉ và đó là mặc định, khách cần thêm địa chỉ khác rồi đặt làm mặc định. Thao tác sửa thông tin địa chỉ không được gỡ cờ mặc định.
7. **Thông tin giao hàng.** Kiểm tra ở cả Frontend và Backend tên, điện thoại, mã địa bàn, phường/xã đúng tỉnh/thành, địa chỉ chi tiết và độ dài theo DB. Ghi chú là tùy chọn. Với cả CART và BUY_NOW, email nhận thông báo bắt buộc là email của tài khoản đang đăng nhập. Checkout không thêm ô nhập email và không gửi email trong yêu cầu đặt hàng. Backend tự lấy email từ tài khoản đã xác thực, kể cả khi người nhận hàng là người khác.
8. **Báo giá.** Trả từng SKU, số lượng, đơn giá, giảm và thành tiền, phí và tổng. Tính tiền nguyên VND, tiền hàng = tổng đơn giá × số lượng, giảm = tổng mức giảm mỗi SP × lượng được giảm. Xác nhận với Ngọc về cộng dồn, giới hạn và làm tròn. Không mặc định phí demo là chính sách thật.

### Xác nhận → tạo đơn → thanh toán và kho

1. Chỉ gửi khi bấm **Xác nhận đơn hàng**, đã tích checkbox và chọn phương thức hợp lệ. Giữ cùng khóa cho một ý định qua nhấp đúp, timeout và gửi lại. Khóa nút trong lúc chờ. Server xác thực lại phiên khi khách gửi yêu cầu, sau đó kiểm tra khóa theo tài khoản **trước khi kiểm tra lại các dòng giỏ có thể đã thay đổi**, trả đơn cũ nếu cùng nội dung, từ chối xung đột nếu khác. Đề xuất lưu dấu vân tay yêu cầu chuẩn hóa nếu nhóm duyệt. Khi đụng UQ đồng thời, rollback và đọc lại đơn thắng.
2. Một service chung cho CART và BUY_NOW. Trong giao dịch khóa dữ liệu nguồn, biến thể theo thứ tự ID ổn định và hạn mức ưu đãi liên quan. Kiểm tra lại số lượng, trạng thái bán, giá, phí, ưu đãi, địa chỉ và khả dụng. Nếu sản phẩm hoặc biến thể ngừng bán, hết hàng hoặc thiếu số lượng, trả lỗi theo dòng kèm số lượng khả dụng. Dừng trước khi tạo đơn hoặc giữ tồn và giữ nguyên giỏ. Nếu các dòng vẫn hợp lệ nhưng giá, phí hoặc ưu đãi thay đổi thì trả báo giá mới và yêu cầu xác nhận lại.
3. Sinh mã server, ghi đầu đơn, dòng chụp tại thời điểm mua, lịch sử đầu tiên, giữ tồn và dữ liệu bàn giao Nam theo hợp đồng. Ghi nhận nguồn checkout và các dòng gốc đã mua để cập nhật giỏ theo quy tắc bên dưới. Lỗi DB rollback toàn bộ. Gọi dịch vụ ngoài sau commit, có cơ chế thử lại theo mã đơn. Không dựng lịch sử từ giá catalog hoặc địa chỉ cá nhân mới.
4. [Repository catalog](../backend/app/repositories/catalog.py) cộng mọi DANG_GIU theo biến thể, **không lọc het_han_luc**. [Service](../backend/app/services/catalog.py) trả max(tồn vật lý − đang giữ, 0). Không trừ giữ lần nữa từ stock API. Đề xuất ghi DANG_GIU chưa giảm tồn vật lý. Tại mốc đã thống nhất, cùng giao dịch chuyển DANG_GIU → DA_TRU và giảm vật lý đúng một lần, ghi lịch sử. Hủy trước trừ hoặc hết hạn chuyển DA_NHA, không cộng vật lý. Đã trừ thì chỉ bù một lần khi đủ điều kiện, có dấu vết chống lặp. Khi sửa không tính giữ của chính đơn hai lần.
5. Chốt với Ngọc và Nam thời hạn, múi giờ, tác vụ quét và điều kiện hết hạn theo phương thức. Khóa đơn và dòng giữ, kiểm tra lại trạng thái khi tác vụ hết hạn cạnh tranh webhook. Không để giữ quá hạn treo trong catalog. Webhook đến muộn sau nhả phải đối soát với Nam, không tự cấp hàng. COD hiện ngay dù chưa thu. Stripe chỉ đổi sang đã thu từ kết quả server do Nam xác minh, không tin URL quay lại. Thanh toán lỗi/hủy cho thấy trạng thái thật và lựa chọn thử lại hợp lệ, tránh sinh đơn mới.

### Cập nhật giỏ theo nguồn và phương thức thanh toán

**Đã chốt ở câu 3 mục 9.** Chỉ trừ số lượng thực mua trên đúng dòng giỏ gốc. Xóa dòng khi số lượng còn lại bằng 0. Giữ nguyên phần dư và mọi dòng chưa mua.

| Nguồn | Thời điểm cập nhật giỏ |
|---|---|
| CART + COD | Trừ khi tạo đơn thành công. Đề xuất ghi đơn và cập nhật giỏ trong cùng giao dịch để cùng thành công hoặc cùng hoàn tác. |
| CART + Stripe | Chỉ trừ sau khi Backend nhận kết quả thanh toán thành công do Nam xác minh. Giữ nguyên giỏ khi mới tạo đơn, đang chờ, thanh toán lỗi, bị hủy hoặc hết hạn. URL quay lại từ Stripe không phải căn cứ trừ giỏ. |
| BUY_NOW + COD hoặc Stripe | Giữ nguyên giỏ kể cả sau khi đặt hàng hoặc thanh toán thành công. |

**Đề xuất chống trừ lặp.** Khóa và đối chiếu đơn, chủ giỏ, `lineId` gốc và `variantId` trước khi cập nhật. Ghi nhận đã xử lý giỏ theo đơn trong cùng giao dịch với thao tác trừ. Gửi lại yêu cầu tạo đơn hoặc nhận nhiều sự kiện thành công cho cùng đơn chỉ có hiệu lực một lần. Nếu khách thêm 2 vào dòng đang mua 3 trong lúc chờ Stripe, sau khi thanh toán giỏ còn 2. Nếu khách đã xóa dòng rồi thêm lại cùng SKU thành dòng mới, giữ nguyên dòng mới. Khi số lượng trên dòng gốc đã giảm, chỉ trừ tối đa phần còn trên dòng đó. Sau khi xử lý, tải lại giỏ và badge từ Backend.

### Theo dõi, nhận hàng và Admin

- Danh sách và chi tiết lấy theo tài khoản từ DB. Hiển thị mã, ngày, tên/ảnh nếu có, biến thể, SKU, số lượng, giá, giảm, phí, tổng, thông tin nhận, phương thức, trạng thái thanh toán và tiến trình theo lịch sử. Lọc theo mã trạng thái DB, tách trạng thái giao dịch. Dùng `allowedActions` từ Backend để xác định thao tác theo đơn. Khi khách chọn **Hủy đơn**, yêu cầu nhập lý do và kiểm tra lại trạng thái trước khi ghi nhận. Các bước được phép hủy còn chờ câu 7.
- **Mua lại → giỏ hàng.** Backend kiểm tra chủ đơn và từng biến thể trong đơn cũ theo giá, tồn khả dụng và trạng thái kinh doanh hiện tại. Dùng chung nghiệp vụ thêm giỏ, tính cả lượng cùng SKU đã có. Thêm các dòng hợp lệ và mở giỏ để khách xem giá mới, điều chỉnh số lượng và tích chọn trước khi thanh toán. Báo rõ tên, SKU và lý do từng dòng không thêm được. Dùng thông báo “Hết hàng” hoặc “Sản phẩm không còn được bán” theo trạng thái thực tế. Nếu thiếu tồn cho số lượng mua lại, báo lượng còn có thể thêm, không tự giảm số lượng hay thay SKU. Nếu tất cả đều không hợp lệ, giữ nguyên giỏ. Thao tác Mua lại không tạo đơn mới.
- Khi đơn ở DA_GIAO, chủ đơn đăng nhập và mở **Tài khoản → Đơn hàng → Chi tiết đơn hàng** để xác nhận. Chỉ hiển thị hai nút ở trang này dưới trạng thái “Đã giao – Chờ khách xác nhận”. Backend kiểm tra phiên, quyền sở hữu và trạng thái đơn cho cả hai thao tác. **Đã nhận hàng** chuyển HOAN_THANH, ẩn cả hai nút, hiện **Yêu cầu hoàn sản phẩm** nếu đủ điều kiện. **Chưa nhận hàng** mở form nhập mô tả và đính kèm minh chứng nếu có. Chỉ tạo báo cáo cho Admin khi khách gửi. Hiển thị mã, tiến trình và kết quả cho chủ đơn, chặn gửi trùng. Không tự chuyển GIAO_THAT_BAI, hoàn tiền hoặc chỉnh kho. Chốt cách xác nhận sau khi tìm thấy hàng.
- **Yêu cầu hoàn sản phẩm** mở form chọn lý do (lỗi, sai hàng, thiếu hàng, không hài lòng), tải minh chứng và ghi chú. Cho chọn sản phẩm và số lượng nếu nhóm duyệt hoàn một phần. Khi gửi, tạo hồ sơ để khách theo dõi trạng thái xử lý từ Admin. Nhân viên duyệt, ghi nhận thực nhận và kiểm định rồi mới xét nhập lại hàng bán được và chuyển Nam xử lý tiền theo chính sách. Không tự gắn HOAN_HANG cho cả đơn khi chỉ trả một phần.
- Admin tìm theo mã/khách, lọc trạng thái, ngày, phân trang, xem sản phẩm, khách, tổng, ngày, thanh toán, lịch sử và hồ sơ liên quan. Kiểm tra quyền và trạng thái trước khi hủy đơn, xử lý báo chưa nhận hoặc yêu cầu hoàn. Admin xem mô tả, lý do và minh chứng của từng hồ sơ, ghi nhận kết quả để khách theo dõi. Sau mỗi thao tác tải lại chi tiết, danh sách và bộ đếm từ DB, cập nhật khi mở lại hoặc định kỳ nếu cần. Không coi sự kiện local là đồng bộ giữa hai máy.
- Chỉ mở editor khi còn quyền sửa. Nếu đơn mất điều kiện trong lúc sửa, khóa form và thao tác lưu. Backend kiểm tra lại quyền, phiên bản và trạng thái dưới khóa kể cả khi gọi API trực tiếp. Đối chiếu cũ/mới theo SKU, tính lại chênh lệch kho, giữ, ưu đãi, phí và tổng trong một giao dịch. Không xóa tùy tiện dòng đã có FK giữ tồn. Ghi ai sửa, lý do, trước/sau, không sửa sổ cá nhân. Nếu đã thanh toán thì chặn thay đổi số tiền cho tới khi có quy trình với Nam. Nếu phiên Stripe đang mở, phối hợp vô hiệu hóa/báo giá lại trước khi sửa.

## 6. Ma trận chuyển trạng thái

**Đã xác minh** 12 mã ở cột đầu thuộc ck_don_hang_flow. Demo orderFlow cho sửa ba bước đầu của stages, trừ kho khi Đã xác nhận, cho Đã giao/Hoàn thành → Hoàn hàng trực tiếp và tự bù kho. Không chuyển nguyên quy tắc demo vào Backend. **Cần xác nhận** toàn bộ ma trận đích dưới đây, đặc biệt thứ tự thanh toán và xác nhận.

| Trạng thái hiện tại | Chuyển đề xuất và quyền |
|---|---|
| CHO_THANH_TOAN | Stripe chờ kết quả, có thể DA_THANH_TOAN khi Nam xác minh hoặc HET_HAN theo hạn. Hủy phải phối hợp phiên thanh toán. |
| DA_THANH_TOAN | Chốt dùng bước này hay chỉ phản ánh tiền ở thanh_toan. Nếu dùng, chuyển sang CHO_XAC_NHAN theo quy trình, không tự thanh toán lần hai. |
| CHO_XAC_NHAN | COD bắt đầu ở đây theo đề xuất. Admin xác nhận → DA_XAC_NHAN hoặc hủy → DA_HUY. Chốt quyền sửa và khách tự hủy. |
| DA_XAC_NHAN | Admin → DANG_DONG_GOI. Cho sửa/hủy có lý do trước bàn giao. Chốt quyền khách tự hủy như demo. |
| DANG_DONG_GOI | Nhãn Đang chuẩn bị. Admin sửa/hủy có lý do trước bàn giao hoặc chuyển DANG_GIAO khi bàn giao. |
| DANG_GIAO | Chỉ cập nhật DA_GIAO hoặc GIAO_THAT_BAI khi có kết quả vận chuyển. Khóa hàng và địa chỉ. Muốn hủy thì ghi yêu cầu phối hợp vận chuyển, không hủy ngay. |
| GIAO_THAT_BAI | Xác minh giao lại → DANG_GIAO hoặc nhận hàng quay về theo quy trình riêng. Không đồng nhất với khách báo chưa nhận. |
| DA_GIAO | Chủ đơn đã đăng nhập thao tác tại trang chi tiết đơn trong tài khoản. Xác nhận đã nhận hàng → HOAN_THANH hoặc báo chưa nhận và giữ trạng thái để kiểm tra. Không cho Admin đảo trạng thái. |
| HOAN_THANH | Không sửa/hủy. Chỉ qua hồ sơ trả được xử lý thực tế mới xét HOAN_HANG. |
| DA_HUY, HET_HAN, HOAN_HANG | Khóa chỉnh sửa thông thường, giữ lịch sử, đối soát tiền/kho riêng. |

Mọi chuyển đổi phải kiểm tra vai trò, chủ sở hữu, trạng thái nguồn và phiên bản ở Backend, ghi lich_su_trang_thai cùng giao dịch. Không cho client PATCH trạng thái tùy ý. Tách quyền xử lý đơn, xác nhận của khách và quyền hoàn tiền.

## 7. Hợp đồng API và tiến độ tích hợp

Theo tiền tố **/api/v1**. Với mỗi tên mô-đun M bên dưới, dự kiến `backend/app/api/v1/endpoints/M.py`, `schemas/M.py`, `services/M.py`, `repositories/M.py` dưới backend/app, đăng ký ở router.py, frontend `src/services/M.ts` dùng api.ts. Tái sử dụng orders cho nghiệp vụ Admin và checkout, tránh hai bộ chuyển trạng thái. Nôm phụ trách mô-đun `addresses` và tích hợp Frontend, dùng cơ chế xác thực thống nhất với Anh Quân. Dùng tên Python snake_case và JSON camelCase như catalog.

**K** là tài khoản đã xác thực, chỉ dữ liệu của mình. **A** là quyền quản lý đơn được Backend kiểm tra. Kiểm tra trạng thái tài khoản và quyền còn hiệu lực kể cả vai trò tạm thời nếu được cấp. Không suy quyền từ route. Các ID trong đường dẫn phải kiểm tra quan hệ sở hữu. Danh sách và chi tiết đơn trả trạng thái thực tế và `allowedActions` theo quyền hiện tại. Chi tiết gồm ảnh chụp, lịch sử, thanh toán và hồ sơ.

### Bốn API giỏ đã triển khai trên feature/nom-cart

- Cần phiên đăng nhập hợp lệ. Khi ghi, gửi `Origin` được cấu hình cho ứng dụng. Backend lấy chủ giỏ từ phiên, chặn gửi thêm các trường như `userId`, giá hoặc ưu đãi. POST nhận ví dụ `{"variantId": 42, "quantity": 2}` để cộng thêm 2. PATCH nhận `{"quantity": 2}` để đặt số lượng cuối cùng bằng 2. ID và số lượng phải là số nguyên dương.
- Cả bốn thao tác trả giỏ dạng `{items, totalQuantity, subtotal}`. Mỗi dòng có `lineId`, `variantId`, `slug`, `sku`, `name`, `label`, `image`, `quantity`, `available`, `unitPrice`, `lineTotal`, `canCheckout` và `issueCode`. Giá bán lấy từ biến thể, ảnh ưu tiên đúng SKU rồi tới ảnh sản phẩm. Khi SKU ngừng bán, số lượng khả dụng trả về là 0.
- `totalQuantity` đếm mọi số lượng đang lưu cho badge. `subtotal` là tổng tiền hàng các dòng đủ điều kiện của toàn giỏ, trước khuyến mãi và phí giao. Khi khách chọn một phần giỏ, chỉ cộng `lineTotal` của các dòng đã chọn và hợp lệ để hiển thị tạm tính. Báo giá cuối cùng của checkout sẽ do Backend tính lại cho đúng phần được chọn sau khi chốt câu 5.

| Mô-đun, quyền | Phương thức và đường dẫn | Đầu vào → kết quả và mục đích |
|---|---|---|
| cart K | GET /cart | Phiên → giỏ hiện tại hoặc rỗng cho cả ba nơi hiển thị. Trả cả dòng không hợp lệ với số lượng đã lưu và tồn khả dụng mới nhất |
| cart K | POST /cart/items | variantId, quantity tăng thêm → kiểm tra trạng thái bán và tổng lượng sau cộng, trả giỏ đã kiểm tra lại |
| cart K | PATCH /cart/items/{line_id} | Dùng `lineId` từ JSON, quantity đích > 0 → chỉ lưu nếu SKU còn bán và đủ tồn, trả giỏ đã kiểm tra lại |
| cart K | DELETE /cart/items/{line_id} | Dùng `lineId` từ JSON → cho xóa kể cả khi hết hàng hoặc ngừng bán, kiểm tra lại các dòng còn lại |

### Các API còn lại đang ở bước đề xuất

| Mô-đun, quyền | Phương thức và đường dẫn | Đầu vào → kết quả và mục đích |
|---|---|---|
| addresses K | GET /addresses | Phiên → danh sách địa chỉ của tài khoản, gồm id, name, phone, areaCode, detail và isDefault |
| addresses K | POST /addresses | name, phone, areaCode (mã địa bàn), detail và isDefault nếu khách chủ động chọn → địa chỉ mới |
| addresses K | PATCH /addresses/{id} | Các trường cần sửa trong name, phone, areaCode, detail → địa chỉ đã cập nhật. Đổi mặc định qua thao tác riêng |
| addresses K | DELETE /addresses/{id} | ID thuộc tài khoản → 204 nếu xóa thành công. Đề xuất trả 409 khi địa chỉ đang mặc định, kèm hướng dẫn đặt địa chỉ khác làm mặc định trước |
| addresses K | PUT /addresses/{id}/default | ID địa chỉ thuộc tài khoản → chuyển mặc định trong một giao dịch, trả danh sách với đúng một địa chỉ mặc định |
| checkout K | POST /checkout/preview | source CART + items[{lineId,quantity}] chỉ gồm các dòng đã tích hoặc BUY_NOW + items[{variantId,quantity}], địa chỉ nếu có → báo giá và mã phiên bản hoặc lỗi từng dòng nếu không đủ điều kiện thanh toán, không tạo đơn |
| orders K | POST /orders | Cùng nguồn và danh sách mua đã báo giá, quoteVersion, confirmationKey, addressId thuộc tài khoản hoặc thông tin nhận đã nhập (name, phone, areaCode, detail), note, paymentMethod, confirmed → Backend lấy email từ tài khoản đã xác thực, kiểm tra lại trạng thái bán và tồn trong giao dịch trước khi tạo đơn. Thành công trả mã/ID đơn, tổng, trạng thái đơn và tiền, bước tiếp theo từ Nam |
| orders K | GET /orders, GET /orders/{id} | status, page, pageSize hoặc ID → danh sách có tổng số hoặc chi tiết của chủ đơn |
| orders K | POST /orders/{id}/reorder | ID đơn của khách, requestKey chống cộng lặp → kiểm tra từng SKU và thêm các dòng hợp lệ bằng service giỏ. Trả giỏ mới, danh sách đã thêm theo giá hiện tại và lỗi từng dòng kèm tồn khả dụng |
| orders K | POST /orders/{id}/cancel | reason bắt buộc, version → đơn đã hủy nếu được phép, nếu không trả lỗi hành động |
| orders K | POST /orders/{id}/confirm-receipt | version → chỉ chủ đơn đã đăng nhập xác nhận đã nhận hàng ở DA_GIAO, trả đơn và quyền mới |
| order_requests K | POST /orders/{id}/requests | type, requestKey, description khi báo chưa nhận hoặc reason và note khi yêu cầu hoàn, tham chiếu tệp minh chứng, items[{orderItemId,quantity}] nếu cho phép hoàn một phần → hồ sơ chờ. Với báo chưa nhận, kiểm tra chủ đơn đã đăng nhập và trạng thái DA_GIAO |
| order_requests K | GET /orders/{id}/requests | ID đơn → mã hồ sơ, trạng thái, tiến độ, minh chứng và kết luận mà chủ đơn được phép xem |
| admin_orders A | GET /admin/orders, GET /admin/orders/{id} | q, status, from, to, page, pageSize hoặc ID → bảng có phân trang hoặc chi tiết |
| admin_orders A | PATCH /admin/orders/{id} | version, reason, items[{variantId,quantity}], recipient, address → đơn đã tính lại, không nhận giá do Admin gửi |
| admin_orders A | POST /admin/orders/{id}/transitions | action, reason, version → bước hợp lệ mới và lịch sử |
| order_requests A | GET /admin/order-requests, GET /admin/order-requests/{id} | type, status, orderId, phân trang hoặc ID → hàng đợi hoặc chi tiết hồ sơ gồm mô tả, lý do, minh chứng và lịch sử xử lý |
| order_requests A | POST /admin/order-requests/{id}/transitions | action, version, note, lượng duyệt/nhận theo dòng → hồ sơ, kết quả liên quan và việc cần bàn giao |

**Minh chứng cho hai form.** Hai form hỗ trợ tải minh chứng. Đề xuất gắn tham chiếu tệp với hồ sơ tương ứng và kiểm tra quyền của chủ đơn khi tải lên, quyền chủ đơn hoặc Admin khi xem. Thống nhất với người phụ trách UI về cách gửi tệp và hiển thị lỗi. Báo chưa nhận có thể gửi chỉ với mô tả. Điều kiện bắt buộc minh chứng khi trả hàng còn chờ chính sách của nhóm.

GET /cart trả 200 kể cả khi có dòng lỗi. Các mã `issueCode` gồm `NOT_FOR_SALE`, `OUT_OF_STOCK`, `INSUFFICIENT_STOCK` hoặc null. Khi thêm/sửa vượt tồn hoặc ngừng bán, HTTP 409 trả `detail` gồm `message`, `variantId`, `lineId` (có thể null), `issueCode` và `available`. Đề xuất dùng cùng cách báo lỗi cho báo giá và đặt hàng.

401 thiếu phiên, 403 thiếu quyền, 404 không tìm thấy hoặc không thuộc chủ đơn, 409 xóa địa chỉ mặc định/hết tồn/ngừng bán/giá đổi/xung đột phiên bản/khóa, 422 dữ liệu sai. Không tự gửi lại POST cộng số lượng khi chưa biết kết quả, tải lại giỏ trước. Không hỗ trợ đặt hàng vãng lai hay xác nhận nhận hàng bằng token thay cho phiên đăng nhập. Nam phụ trách API Stripe. Chỉ tích hợp API Racket Studio sau khi nhóm hoàn thiện và thống nhất DB. Trong thời gian chờ, đã vô hiệu hóa nút thêm thiết kế vào giỏ để chặn cả API giỏ thường lẫn addToCart demo. API Admin tạo đơn thay khách chỉ được xem xét theo điều kiện ở mục 8.

## 8. Thứ tự triển khai và nghiệm thu

| Giai đoạn | Phụ thuộc và kết quả cần đạt |
|---|---|
| P0 — Chốt phạm vi | Rà DEV và phân công 14 hạng mục UI ở mục 3. Xác định dữ liệu người phụ trách UI cần cho checkout và trang kết quả. Chốt các câu hỏi liên quan đến từng giai đoạn ở mục 9. Thống nhất xác thực phiên, quyền và cách lấy email tài khoản với Anh Quân, kho/giá với Ngọc, thanh toán với Nam. Chuẩn bị MySQL thử nghiệm độc lập, kiểm tra đúng đích trước mọi thao tác ghi. |
| P1 — Giỏ thật | Sau xác thực và định danh SKU. Kiểm tra model với migration trên DB thử, API giỏ và kiểm thử đồng thời trước, sau đó nối ba nút, drawer, badge và trang giỏ. Đồng bộ lựa chọn theo dòng và hỗ trợ chọn tất cả dòng hợp lệ trên trang giỏ. Kiểm tra cảnh báo, thao tác sửa/xóa và chặn dòng không hợp lệ trên cả hai giao diện. Tạm vô hiệu hóa nút thêm thiết kế Studio vào giỏ, giữ các chức năng còn lại. |
| P2 — Sổ địa chỉ và báo giá | Nôm triển khai năm thao tác API sổ địa chỉ, kết nối trang tài khoản và checkout theo mã địa bàn, đổi nhãn đăng xuất. Hoàn thiện kiểm tra thông tin giao hàng, ưu đãi, phí và preview. Khôi phục lựa chọn Mua ngay khi tải lại. Với CART, chỉ báo giá các dòng đã tích. Nghiệm thu chưa có đơn khi chỉ xem. |
| P3 — Tạo đơn | Sau P2 và quy tắc kho/tiền. Lưu địa chỉ và email tài khoản trên đơn, phối hợp với Nam kiểm tra người nhận thông báo. Giao dịch, chống trùng, ảnh chụp, hết hạn, kết quả COD và Stripe với Nam. Nôm nối dữ liệu thật vào trang kết quả, phối hợp với người phụ trách UI khi cần thay đổi cách hiển thị. Kiểm thử thay đổi tồn và trạng thái bán sau báo giá, trước khi xác nhận. Kiểm thử trừ giỏ đúng thời điểm theo nguồn và phương thức, kể cả khi gửi lại yêu cầu hoặc webhook. |
| P4 — Khách và Admin | Sau P3. Đọc/lọc đơn thật hai phía, quyền và lịch sử trước, sau đó chuyển trạng thái, khóa sửa theo điều kiện, hủy kèm lý do, xác nhận và đưa các SKU hợp lệ từ đơn cũ vào giỏ khi Mua lại. |
| P5 — Hậu mãi | Chỉ sau khi duyệt dữ liệu và chính sách. Thiết kế migration riêng trên DB thử, kết nối hai form báo chưa nhận và yêu cầu hoàn với hồ sơ, minh chứng, tiến độ phía khách và hàng đợi Admin, đối soát kho/tiền, kiểm thử xuyên suốt. |

**Chức năng bổ sung trước ngày báo cáo 08/01/2027.** Admin tạo đơn hàng thay khách chỉ được triển khai khi đã hoàn thiện các chức năng chính, nhóm thống nhất triển khai và còn đủ thời gian trước ngày báo cáo. Chức năng này không thuộc tiêu chí nghiệm thu bắt buộc của phần quản lý đơn.

### Chạy kiểm thử Backend bằng CMD trên Windows

Chạy từ thư mục gốc repository với Docker đang hoạt động. Lệnh dưới đây tạo khóa dùng riêng cho lần chạy này. MySQL và bộ kiểm thử dùng chung mạng nội bộ, dữ liệu tạm nằm trong bộ nhớ. Compose chỉ gắn mã nguồn, migration, bài kiểm thử và hai tệp mẫu catalog, home ở chế độ chỉ đọc. Bộ kiểm thử tự chạy Alembic đến head trên `badmilux_cart_test`.

```cmd
cd /d E:\126\CNM\Badmilux\DEV
set "CART_TEST_KEY=cart-test-local-%RANDOM%-%RANDOM%-%RANDOM%-%RANDOM%-%RANDOM%-%RANDOM%"
docker compose -f compose.cart-test.yml up --build --force-recreate --exit-code-from tests --attach tests
docker compose -f compose.cart-test.yml down
set "CART_TEST_KEY="
```

**Kết quả ngày 29/12/2026.** 55 bài kiểm thử Backend đạt, gồm 8 ca trong [test_cart.py](../backend/tests/test_cart.py). Các ca giỏ kiểm tra đăng nhập và quyền sở hữu, giá và ảnh theo SKU, thêm/cập nhật/xóa, khôi phục giao dịch bị từ chối, hàng ngừng bán, thay đổi tồn và phần đã giữ. Khi 4 yêu cầu cùng thêm 2 sản phẩm vào giỏ trống với tồn 5, 2 yêu cầu thành công, 2 nhận 409, giỏ có một dòng với số lượng 4.

### Chạy giao diện với API giỏ và MySQL riêng bằng CMD

Từ thư mục gốc repository, chạy các lệnh sau nếu chưa có bản thử. [compose.cart-local.yml](../compose.cart-local.yml) tạo các container riêng và nạp dữ liệu mẫu. Dữ liệu MySQL nằm trong bộ nhớ, mất khi dừng container MySQL. Giữ cửa sổ CMD để dùng lại biến `CART_TEST_KEY` khi tắt bản thử.

```cmd
cd /d E:\126\CNM\Badmilux\DEV
set "CART_TEST_KEY=cart-local-%RANDOM%-%RANDOM%-%RANDOM%-%RANDOM%-%RANDOM%-%RANDOM%"
docker compose -f compose.cart-local.yml up -d --build
```

Sau khi [Swagger](http://127.0.0.1:8011/docs) sẵn sàng, tạo một khách thử bằng lệnh dưới đây. Mỗi lần chạy sẽ tạo tài khoản mới và in thông tin đăng nhập trong CMD. Dùng lại cùng tài khoản để kiểm tra giỏ giữa các trình duyệt.

```cmd
docker exec badmilux-cart-local-api-1 python -m scripts.cart_local_customer
```

[Đăng nhập vào bản thử](http://127.0.0.1:5180/dang-nhap?next=/san-pham) rồi thử thêm hàng. Giữ tên máy `127.0.0.1` cho cả giao diện và API để cookie hoạt động. Khi có `VITE_API_BASE_URL`, giỏ dùng API và không tự chuyển sang giỏ demo khi lỗi. Giao diện tải giỏ khi đăng nhập, mở giỏ nhanh, vào trang giỏ hoặc checkout và khi cửa sổ được kích hoạt lại.

Bộ [Playwright tích hợp](../frontend/cart-integration/cart.spec.ts) cần Docker, Chrome, các gói Frontend và bản thử đang chạy. Bộ này dùng khách thử riêng, thay đổi tồn và trạng thái một SKU mẫu rồi khôi phục. Chạy từ thư mục gốc repository.

```cmd
cd frontend
npm run test:e2e -- --config playwright.cart.config.ts --reporter=list
cd ..
```

Khi không dùng nữa, chạy `docker compose -f compose.cart-local.yml down` từ thư mục gốc trong cửa sổ CMD đã đặt khóa, sau đó `set "CART_TEST_KEY="`.

### Kiểm thử chọn biến thể và chọn dòng thanh toán trên Frontend

Trước đây Xem nhanh chỉ gửi mã sản phẩm nên giỏ tự điền “Tiêu chuẩn”. Giỏ dùng nhãn làm khóa, khiến cùng một mặt hàng bị tách dòng. Trên nhánh này, dấu + và nút Thêm vào giỏ ở Xem nhanh mở chung [hộp chọn phiên bản](../frontend/src/components/CartVariant.tsx) nếu có nhiều biến thể, kể cả khi chỉ một biến thể còn hàng. Với một biến thể, hai nút thêm trực tiếp nếu còn hàng. Trang chi tiết dùng phiên bản và số lượng khách đã chọn. Backend gộp các lượt thêm cùng `variantId` của một khách thành một dòng.

**Giỏ demo cũ.** Giao diện không tự gửi các dòng cũ lên máy chủ. Khi chạy demo, với các dòng sản phẩm thường đã lưu trước bản sửa, giỏ giữ nguyên số lượng và yêu cầu khách **Chọn lại phiên bản** vì dữ liệu cũ chỉ có nhãn. Sau khi khách xác nhận, hai dòng cùng ID biến thể được gộp nếu tổng số lượng không vượt tồn. Khách cũng có thể điều chỉnh số lượng hoặc xóa dòng cũ. Dòng thiếu mã vẫn ở trong giỏ và không cản trở việc mua những dòng hợp lệ khác.

**Chọn sản phẩm thanh toán.** Dòng mới chưa được tích. Có thể chọn từng dòng hoặc tất cả dòng hợp lệ. Giỏ API chỉ lưu khóa lựa chọn `lineId:variantId` trong `sessionStorage` theo tài khoản và tab. Các dòng mất hiệu lực bị bỏ tích, vẫn giữ nguyên biến thể và số lượng. Khách chủ động giảm về mức khả dụng hoặc xóa. Tạm tính dùng `lineTotal` của các dòng đã chọn. Phí dự kiến 30.000 đồng nếu có lựa chọn dưới 2 triệu đồng, các trường hợp khác bằng 0. Checkout chỉ hiển thị phần đã chọn và chưa tạo đơn. Kiểm thử COD và thẻ mô phỏng chỉ áp dụng cho giỏ demo.

Các ca Playwright [chọn biến thể](../frontend/tests/cart-variants.spec.ts) và [chọn sản phẩm thanh toán](../frontend/tests/cart-selection.spec.ts) dùng phiên đăng nhập và dữ liệu giả lập. Chạy bằng CMD từ thư mục `frontend` đã cài các gói theo `package-lock.json`, có Chrome trên máy. Dùng cổng riêng để tách khỏi ứng dụng đang chạy.

```cmd
cmd /d /c "set VITE_API_BASE_URL=/api/v1&&set VITE_CART_MODE=demo&&set PLAYWRIGHT_PORT=5198&&set CI=true&&npm run test:e2e -- tests/cart-variants.spec.ts tests/cart-selection.spec.ts --reporter=list"
```

**Kết quả ngày 29/12/2026.** Đạt 7/7 kiểm thử tích hợp trên MySQL riêng và 12/12 kiểm thử giao diện với dữ liệu giả lập. Đã kiểm tra ba cách thêm cùng SKU, tách hai SKU cùng sản phẩm, giữ lựa chọn khi tải lại checkout, sửa và xóa giữa hai trình duyệt, đổi tài khoản, làm mới phiên, thay đổi tồn và ngừng bán. Khi mất phản hồi sau khi máy chủ đã ghi, giao diện tải lại giỏ và nhắc khách kiểm tra số lượng, không tự gửi lại yêu cầu thêm.

### Checklist nghiệp vụ và giao diện còn cần kiểm thử xuyên suốt

Tiếp tục mở rộng Playwright `frontend/tests/access.spec.ts` và `frontend/tests/storefront.spec.ts` cho các nghiệp vụ còn lại. Kiểm thử giỏ trên MySQL riêng chưa xác minh giao dịch thanh toán. Dùng môi trường thanh toán thử của Nam.

- [ ] Thử dấu +, Thêm vào giỏ và Mua ngay ở Xem nhanh với một biến thể và nhiều biến thể. Một biến thể thì thực hiện trực tiếp với số lượng 1. Nhiều biến thể thì chỉ thực hiện sau khi khách chọn, dùng đúng SKU kể cả khi SKU đó không rẻ nhất. Đóng hộp chọn thì không đổi giỏ hay mở checkout. Chi tiết chọn SKU khác và số lượng > 1. Sản phẩm chỉ có trên API, hai SKU cùng sản phẩm, SKU cùng nhãn khác sản phẩm đều đúng.
- [ ] Đã có 2, khả dụng 3, thêm 2 phải báo lỗi và giữ 2. Thử 0, âm, phân số, hết hàng, ngừng bán, lỗi mạng, hai tab cộng đồng thời. Không cắt số lượng âm thầm.
- [ ] Sau khi thêm hàng, cho sản phẩm hoặc SKU hết hàng. Mở lại giỏ hàng nhanh và trang /gio-hang. Cả hai hiện “Hết hàng” đúng dòng, giữ nguyên SKU và số lượng, cho xóa và chặn thanh toán dòng đó.
- [ ] Giỏ có 5, tồn khả dụng giảm còn 2. Cả hai giao diện vẫn hiện 5, báo còn 2 và yêu cầu điều chỉnh. Thử sửa thành 3 phải bị từ chối. Khách sửa thành 2 thì gỡ cảnh báo, cập nhật tổng tiền và badge ở cả hai nơi.
- [ ] Lần lượt cho sản phẩm và riêng biến thể ngừng bán, kể cả khi còn SKU khác bán được. GET /cart vẫn trả dòng gốc. Cả hai giao diện hiện “Sản phẩm không còn được bán”, cho xóa, không đổi SKU hay cho thanh toán dòng đó.
- [ ] Để một dòng lỗi cạnh một dòng hợp lệ. Thử sửa hoặc xóa từ từng giao diện, kiểm tra đồng bộ khi mở lại. Nếu SKU được bán lại và đủ tồn, tải lại giỏ phải gỡ cảnh báo và giữ số lượng đã lưu.
- [ ] Thay đổi tồn hoặc ngừng bán giữa lúc lấy giỏ và cập nhật, giữa cập nhật và báo giá, rồi giữa báo giá và xác nhận. Gọi trực tiếp API với dòng không hợp lệ để kiểm tra Backend từ chối, trả đúng dòng và tồn mới. Xác nhận thất bại phải giữ nguyên giỏ, không tạo đơn, giữ tồn hay khởi tạo thanh toán.
- [ ] Drawer, trang, badge trùng sau thêm/sửa/xóa/reload/đổi tài khoản. Kiểm tra ảnh, phí, ưu đãi giới hạn, tổng, hai liên kết và giỏ rỗng. Kiểm tra chọn tất cả với giỏ có cả dòng hợp lệ và dòng lỗi, rồi giỏ không có dòng hợp lệ. Chỉ cộng tiền các dòng hợp lệ đã chọn.
- [ ] Racket Studio vẫn hiển thị nút “Thêm thiết kế vào giỏ” ở trạng thái vô hiệu hóa. Kiểm tra bằng chuột và bàn phím, giỏ và badge giữ nguyên, không gọi API giỏ hoặc hàm thêm demo. Thử đổi vợt, dây, màu, mức căng và quấn cán, kiểm tra xem trước và tổng dự kiến. Đã cập nhật kỳ vọng về nút này trong `frontend/tests/storefront.spec.ts`.
- [ ] Chọn A và bỏ chọn B trên trang giỏ, mở giỏ nhanh và kiểm tra tổng tiền, sau đó quay lại trang giỏ và đổi lựa chọn. Chỉ tính tiền, ưu đãi, phí, tạo dòng đơn và giữ tồn cho phần đã tích. Thử bỏ chọn hết, dòng đang chọn chuyển sang hết hàng và bỏ chọn dòng lỗi để mua phần hợp lệ.
- [ ] Mua lại đơn có SKU đổi giá, hết hàng, ngừng bán và thiếu tồn do đã có sẵn trong giỏ. Chỉ thêm các dòng đủ điều kiện theo giá hiện tại, báo từng lỗi, giữ nguyên các dòng khác. Thử khi tất cả đều lỗi và khi gửi lại cùng requestKey. Khách được sửa và chọn lại trước khi đặt.
- [ ] Mua ngay từ Xem nhanh và chi tiết khi giỏ rỗng hoặc đã có cùng SKU. Tải lại checkout vẫn đúng sản phẩm, biến thể và số lượng. Thử giá hoặc tồn thay đổi trước khi tải lại. Quay lại, hủy, đặt COD và trả Stripe thành công đều giữ nguyên giỏ. Preview không ghi đơn/giữ tồn.
- [ ] Từ trang tài khoản, thêm, sửa, lấy danh sách và xóa địa chỉ thường. Kiểm tra mã địa bàn và địa chỉ chi tiết khi tải lại, khi chọn địa chỉ tại checkout và khi gặp địa chỉ cũ thiếu mã. Thử mã sai hoặc phường/xã không thuộc tỉnh đã chọn.
- [ ] Đặt A làm mặc định, thử xóa A từ giao diện và gọi thẳng API kể cả khi A là địa chỉ duy nhất. Phải giữ nguyên A và hướng dẫn đổi mặc định. Đặt B làm mặc định rồi xóa A thành công. Thử hai yêu cầu đặt mặc định đồng thời và trường hợp đổi mặc định cùng lúc với xóa. Kiểm tra tối đa một mặc định và chặn xóa địa chỉ đang mặc định tại thời điểm xử lý.
- [ ] Checkout điền đúng địa chỉ mặc định. Chọn địa chỉ khác hoặc nhập mới mà không chọn lưu thì sổ địa chỉ và mặc định giữ nguyên. Kiểm tra tên, điện thoại, ghi chú và checkbox xác nhận.
- [ ] Thử cả CART và BUY_NOW với người nhận khác chủ tài khoản. Checkout không có ô nhập email. Đơn và thông báo dùng email tài khoản đăng nhập kể cả khi gửi thêm email khác trực tiếp qua API. Sửa email hồ sơ, địa chỉ hoặc giá sau khi đặt không làm đổi đơn cũ.
- [ ] Sửa giá/userId trên request không có tác dụng. Giá hoặc khuyến mãi đổi giữa xem và gửi phải xác nhận lại. Nhấp đúp, timeout rồi retry, hai request đồng thời cùng khóa chỉ một đơn, một lần giữ. Cùng khóa khác nội dung bị chặn.
- [ ] Hai người tranh SKU cuối, rollback giữa giao dịch, giữ quá hạn, nhả/trừ lặp, hủy trước/sau trừ, webhook lặp hoặc đến muộn. So sánh tồn vật lý, khả dụng catalog, lịch sử kho và hạn mức.
- [ ] COD chưa thu vẫn thấy đơn. Stripe chờ, thành công, lỗi, hủy, hết hạn, URL quay lại giả. Không báo thành công trước xác minh. Không ghi đè giỏ mới sau khi chờ thanh toán.
- [ ] CART + COD chỉ trừ số lượng đã mua khi tạo đơn thành công. Thử lỗi giữa giao dịch và gửi lại cùng khóa. Kiểm tra phần dư, dòng chưa chọn và badge.
- [ ] CART + Stripe giữ nguyên giỏ khi chờ, thất bại, hủy hoặc hết hạn. Mua 3, thêm 2 cùng dòng khi đang chờ, sau thanh toán thành công còn 2. Thử đóng trình duyệt, webhook lặp, xóa rồi thêm lại cùng SKU và dòng chưa chọn. Kiểm tra chỉ trừ một lần trên dòng gốc.
- [ ] Khách chưa đăng nhập, tài khoản khóa, khách A dùng ID giỏ/địa chỉ/đơn/hồ sơ của B, token demo và gọi trực tiếp API Admin đều bị chặn theo quyền.
- [ ] Khi chưa đăng nhập, thử Mua ngay ở Xem nhanh và trang chi tiết, vào /thanh-toan từ giỏ và truy cập trực tiếp. Cả hai nguồn CART và BUY_NOW phải yêu cầu đăng nhập. Gọi trực tiếp API báo giá hoặc đặt hàng khi thiếu phiên hay phiên hết hạn phải trả 401, kể cả khi gửi kèm userId. Kiểm tra không phát sinh đơn hoặc giữ tồn.
- [ ] Đăng nhập rồi đặt đơn từ từng nguồn. Kiểm tra nguoi_dung_id trùng với tài khoản trong phiên, kể cả khi khách sửa userId trong yêu cầu.
- [ ] Với đơn DA_GIAO, thử cả “Đã nhận hàng” và “Chưa nhận hàng” trên các đơn riêng. Chỉ chủ đơn đã đăng nhập thao tác được tại trang chi tiết đơn trong tài khoản. Thử liên kết /nhan-hang/:token khi chưa đăng nhập, gọi API khi phiên hết hạn hoặc bằng tài khoản khác. Các lần bị từ chối phải giữ nguyên trạng thái và không tạo báo cáo.
- [ ] Lọc, tìm, phân trang và xem chi tiết đơn. Đối chiếu trạng thái đơn, thanh toán và quyền thao tác với Backend. Kiểm tra hủy kèm lý do và trường hợp thiếu lý do. Admin sửa trước bàn giao, đổi SKU, thiếu tồn, xung đột hai người sửa, đơn đã thu, hủy đúng/sai bước. Thử mở form trước khi bàn giao rồi lưu sau bàn giao. Cả giao diện lẫn API phải chặn sửa khi hết điều kiện. Không đảo đơn đã giao.
- [ ] Thử form báo chưa nhận với mô tả có và không có minh chứng. Thử form hoàn sản phẩm với lý do và tệp minh chứng. Đối chiếu đúng tệp, đúng đơn và quyền xem. Kiểm tra thao tác mở form, gửi, theo dõi trạng thái và kết quả sau khi Admin xử lý từng loại hồ sơ.
- [ ] Hai phiên khách/Admin độc lập thấy cùng DB sau hủy và nhận hàng. Đã nhận ẩn hai nút. Chưa nhận tạo đúng một hồ sơ, không đổi kho/tiền. Trả quá hạn, quá lượng, gửi lặp, từ chối, duyệt, nhận thực, kiểm định và đối soát. Không hoàn tiền/nhập kho khi chỉ gửi.
- [ ] Kiểm tra giao diện mobile/desktop, focus modal, thông báo lỗi, nhãn “Đăng xuất” thay cho “Thoát phiên” và hành vi đăng xuất như trước. Rà lại các bài Playwright demo cần chuyển sang API thử.

## 9. Các quyết định đã chốt và câu hỏi cần thống nhất với nhóm

**Cập nhật ngày 29/12/2026 theo DEV [`eeba29c`](https://github.com/bap-05/Badmilux/commit/eeba29c68ba4d2408b0338ebb783abc293328995).** Câu 1–4 đã chốt. Câu 5–9 còn mở. Câu 10 đã chốt một phần. Các phương án nêu trong câu hỏi vẫn đang chờ nhóm lựa chọn. Sau khi họp, ghi lại quyết định và người duyệt theo từng mã câu hỏi.

**Ưu tiên câu 6a và 7b trước khi nối COD.** Hiện tại, nếu khách xác nhận nhận hàng trước khi Admin ghi nhận đã thu tiền hoặc Admin sửa tổng đơn sau khi tạo thanh toán, bước xác nhận thu tiền có thể bị từ chối. [Kiểm tra trong service COD](../backend/app/services/cod.py)

### Câu 1–4. Quyết định đã thống nhất

1. **Đã chốt — Chọn biến thể.** Dấu + trên thẻ sản phẩm, Thêm vào giỏ và Mua ngay ở Xem nhanh phải mở hộp chọn khi sản phẩm có nhiều biến thể và chờ khách chọn trước khi thực hiện. Nếu chỉ có một biến thể, thực hiện trực tiếp. Trang chi tiết dùng biến thể và số lượng khách đã chọn. Không tự chọn SKU rẻ nhất hoặc SKU mặc định cho thao tác mua.
2. **Đã chốt — Đăng nhập, xác nhận nhận hàng và phạm vi Admin** (29/12/2026).
   - Khách phải đăng nhập trước khi đặt hàng hoặc dùng Mua ngay. Không hỗ trợ đặt hàng với tư cách khách vãng lai.
   - Chủ đơn chọn “Đã nhận hàng” hoặc “Chưa nhận hàng” tại trang chi tiết đơn hàng trong tài khoản của mình. Không hỗ trợ xác nhận qua liên kết khi chưa đăng nhập.
   - Admin tạo đơn thay khách là chức năng bổ sung. Chỉ triển khai sau khi hoàn thiện các chức năng chính, nếu nhóm thống nhất và còn đủ thời gian trước ngày báo cáo 08/01/2027.
3. **Đã chốt — Giỏ hàng, Mua lại và Mua ngay** (29/12/2026).
   - Khách tích chọn các dòng muốn thanh toán. Giữ nguyên các sản phẩm chưa chọn trong giỏ.
   - Mua lại kiểm tra giá, tồn kho và trạng thái kinh doanh hiện tại của từng biến thể. Đưa các sản phẩm hợp lệ vào giỏ để khách kiểm tra và điều chỉnh trước khi thanh toán. Thông báo rõ sản phẩm hết hàng, thiếu tồn hoặc ngừng bán.
   - Mua ngay giữ đúng sản phẩm, biến thể và số lượng đã chọn khi tải lại trang thanh toán. Giỏ hàng vẫn giữ nguyên.
   - Với đơn từ giỏ, COD trừ số lượng đã mua khi tạo đơn thành công. Stripe chỉ trừ sau khi thanh toán thành công. Giữ nguyên mọi số lượng chưa mua.
4. **Đã chốt — Sổ địa chỉ và thông tin giao hàng** (29/12/2026).
   - Nôm xây dựng API lấy danh sách, thêm, sửa, xóa và đặt địa chỉ mặc định, đồng thời kết nối Frontend. Nôm thống nhất cách xác thực với Anh Quân.
   - Lưu mã địa bàn cùng thông tin địa chỉ chi tiết.
   - Email nhận thông báo đơn hàng bắt buộc lấy từ tài khoản đang đăng nhập. Giữ nguyên giao diện checkout không có ô nhập email riêng. Khách không thể chọn email khác cho đơn hàng.
   - Không cho phép xóa địa chỉ đang là mặc định. Khách phải đặt địa chỉ khác làm mặc định trước khi xóa địa chỉ cũ.
   - Nôm bỏ nút “Thoát mọi thiết bị” khỏi menu tài khoản, đổi nhãn “Thoát phiên” thành “Đăng xuất” và giữ nguyên logic đăng xuất phiên hiện tại.

### Câu 5. Phí giao hàng và khuyến mãi

**Nhóm trưởng và Ngọc**

- **5a.** Bản demo tính phí 30.000 đ và miễn phí từ 2.000.000 đ. Nhóm giữ quy tắc này hay tính phí theo địa bàn? Nếu có ngưỡng miễn phí, xét tiền các dòng đã chọn trước hay sau giảm giá?
- **5b.** Khi cùng một SKU được hưởng ưu đãi theo biến thể, sản phẩm và toàn cửa hàng, áp dụng ưu đãi nào trước? Có cộng dồn không và làm tròn tiền giảm thế nào?
- **5c.** Hạn mức khuyến mãi được giữ hoặc trừ ở bước nào với COD và Stripe? Nếu chỉ còn đủ ưu đãi cho một phần số lượng, phần còn lại tính giá thường hay yêu cầu khách chọn lại? Khi sửa, hủy hoặc hết hạn đơn, trả lại hạn mức thế nào?

### Câu 6. Thu tiền COD, giữ tồn và thanh toán Stripe

**Nhóm trưởng và Nam**

- **6a.** Đơn COD đang `DA_GIAO`, thanh toán còn `DANG_CHO`. Nếu khách bấm “Đã nhận hàng” trước khi Admin xác nhận thu tiền, cho đơn sang `HOAN_THANH` và cho Admin ghi nhận thu tiền sau, hay lưu việc khách đã nhận rồi chờ xác nhận thu tiền mới hoàn thành đơn? Ai xử lý nếu hai bên ghi nhận khác nhau?
- **6b.** Nam và Nôm có thống nhất gọi `create_cod()` khi đơn vừa ở `CHO_XAC_NHAN`, trong cùng giao dịch tạo đơn, giữ tồn và trừ số lượng đã mua khỏi giỏ không? Nếu tạo thanh toán COD lỗi, có hoàn tác cả giao dịch không?
- **6c.** Khi Stripe xác nhận thành công, đơn đi qua `DA_THANH_TOAN` rồi tới `CHO_XAC_NHAN`, hay chỉ cập nhật thanh toán và đưa đơn thẳng đến `CHO_XAC_NHAN`? Nếu thanh toán lỗi hoặc khách thoát, được thử lại trên cùng đơn đến khi nào?

**Ngọc, Nam và Nôm**

- **6d.** Với từng phương thức COD và Stripe, bắt đầu giữ tồn khi nào, giữ bao lâu và ở bước nào chuyển từ `DANG_GIU` sang `DA_TRU`? Nếu hủy trước hoặc sau mốc trừ, ai chịu trách nhiệm nhả hoặc bù tồn đúng một lần?
- **6e.** Catalog đang trừ mọi dòng `DANG_GIU`, kể cả khi đã quá hạn. Ai chạy tác vụ chuyển sang `DA_NHA`, dùng múi giờ nào và quét bao lâu một lần? Nếu Stripe báo thành công sau khi đã nhả tồn, ai kiểm tra lại hàng và quyết định tiếp tục giao hàng hay hoàn tiền? [Truy vấn tồn đang giữ](../backend/app/repositories/catalog.py)

### Câu 7. Quyền sửa, hủy và chuyển trạng thái đơn

**Nhóm trưởng, Nam, Ngọc và Anh Quân**

- **7a.** Nhóm duyệt những chuyển đổi nào trong bảng ở mục 6? Ở từng bước Chờ xác nhận, Đã xác nhận và Đang chuẩn bị, khách được tự hủy kèm lý do hay phải gửi yêu cầu? Admin được sửa mặt hàng, số lượng và địa chỉ đến bước nào?
- **7b.** Khi Admin sửa đơn COD chưa thu làm thay đổi tổng tiền, cho phép cập nhật cả đơn và khoản COD `DANG_CHO` trong cùng giao dịch hay khóa thao tác làm đổi tiền? Khi hủy đơn, khoản COD đang chờ chuyển sang trạng thái nào? Hiện service kiểm tra số tiền phải khớp với đơn và bảng thanh toán chưa có trạng thái hủy riêng. [Service COD](../backend/app/services/cod.py) · [Model thanh toán](../backend/app/models/shop.py)
- **7c.** Với đơn có phiên Stripe đang mở, ai đóng phiên cũ trước khi sửa hoặc hủy? Nếu đã thu tiền, trường hợp nào được phép sửa và Nam sẽ xử lý khoản chênh lệch hoặc hoàn tiền thế nào?
- **7d.** Khi hàng đã bàn giao, ai tiếp nhận yêu cầu hủy và xác minh với bên vận chuyển? Nếu giao thất bại, khi nào giao lại, khi nào ghi nhận hàng quay về và ai xác nhận nhập kho?
- **7e.** Trong ba vai trò `ADMIN`, `QUAN_LY` và `ADMIN_TAM_THOI`, vai trò nào được xem đơn, sửa, hủy, đổi trạng thái, xác nhận thu COD và xử lý từng loại yêu cầu sau giao hàng?

### Câu 8. Xác nhận nhận hàng và báo chưa nhận

**Nhóm trưởng và người phụ trách vận hành đơn hàng**

- **8a.** Từ lúc chuyển sang `DA_GIAO`, khách có bao lâu để xác nhận? Hết hạn thì tự hoàn thành hay để Admin kiểm tra? Nếu tự hoàn thành, áp dụng thế nào khi COD chưa xác nhận thu tiền hoặc có báo cáo chưa nhận đang mở?
- **8b.** Ai tiếp nhận báo cáo, thời hạn phản hồi là bao lâu và khách theo dõi những trạng thái nào? Trong lúc kiểm tra, nếu khách đã tìm thấy hàng thì được bấm “Đã nhận hàng” để đóng báo cáo hay cần Admin xử lý trước?
- **8c.** Minh chứng cho báo chưa nhận là tùy chọn. Nhóm hỗ trợ loại tệp nào, bao nhiêu tệp và dung lượng tối đa bao nhiêu? Khi xác minh xong, ai được ghi kết luận và chuyển đơn sang bước tiếp theo?

### Câu 9. Trả sản phẩm, hoàn tiền và nhập kho

**Nhóm trưởng, Nam và Ngọc**

- **9a.** Trong phiên bản báo cáo ngày 08/01/2027, nhóm hỗ trợ trả toàn đơn hay từng sản phẩm và số lượng? Thời hạn tính từ `DA_GIAO` hay `HOAN_THANH`? Lý do nào được chấp nhận, khi nào bắt buộc có minh chứng và ai chịu phí vận chuyển?
- **9b.** Ai duyệt yêu cầu, nhận hàng, kiểm tra tình trạng và quyết định số lượng nhập lại kho? Khi nào đơn chuyển sang `HOAN_HANG`? Nếu chỉ trả một phần, trạng thái đơn gốc và từng dòng hiển thị thế nào?
- **9c.** Nam hoàn tiền COD và Stripe vào thời điểm nào và qua kênh nào? Nếu chỉ hoàn một phần hoặc trừ phí, tính số tiền sau ưu đãi ra sao? Ràng buộc `ck_thanh_toan_flow` hiện yêu cầu số tiền hoàn bằng toàn bộ số đã thu. Nếu cần hoàn một phần, nhóm có duyệt sửa ràng buộc này và lưu từng lần hoàn không? [Ràng buộc thanh toán](../backend/app/models/shop.py)
- **9d.** Nhóm có duyệt lưu hồ sơ báo chưa nhận, yêu cầu hoàn, minh chứng, lịch sử xử lý và các dòng trả như đề xuất ở mục 4 không? Ai phụ trách phần lưu tệp và phối hợp với Nôm khi thiết kế migration?

### Câu 10. Racket Studio và phối hợp giao diện

- **Đã chốt.** Tạm vô hiệu hóa nút “Thêm thiết kế vào giỏ” của Racket Studio. Giữ nguyên giao diện và các chức năng còn lại. Chỉ tích hợp API sau khi nhóm hoàn thiện và thống nhất database Studio.
- **Đã chốt.** Nôm chỉ tích hợp dữ liệu, API và nghiệp vụ thuộc phạm vi của mình tại checkout và trang kết quả đặt hàng. Người phụ trách UI đảm nhận thay đổi giao diện nếu cần hỗ trợ nguồn Mua ngay hoặc dữ liệu đơn hàng. Nôm trao đổi và phân công cùng người phụ trách UI theo 14 hạng mục ở mục 3 để tránh sửa trùng.

**Nhóm trưởng và người phụ trách UI**

- **10a.** Bản DEV mới đã bỏ cột “Sản phẩm” khỏi danh sách đơn Admin và bổ sung ảnh theo SKU ở chi tiết. Nhóm muốn giữ cách hiển thị này hay cần tóm tắt sản phẩm ngay trong danh sách? Tìm kiếm cần khớp mọi sản phẩm và SKU trong đơn hay chỉ sản phẩm đại diện như hiện tại? [AdminCommerce.tsx](../frontend/src/pages/AdminCommerce.tsx)
- **10b.** Với 14 hạng mục ở mục 3, phần nào đã có người làm, phần nào cần Nôm nối dữ liệu và ai phụ trách từng thay đổi giao diện còn thiếu? Ai nhận dữ liệu CART, BUY_NOW và trạng thái thanh toán từ Nôm cho checkout và trang kết quả?
- **10c.** Ảnh trên chi tiết đơn đang lấy từ catalog. Khi đổi ảnh hoặc ngừng bán SKU, nhóm muốn giữ ảnh lúc đặt hàng hay dùng ảnh hiện tại với ảnh thay thế nếu thiếu?

**Nhóm trưởng và người phụ trách Racket Studio khi được phân công**

- **10d.** Ai phụ trách thiết kế database Racket Studio?
- **10e.** Hai thiết kế dùng cùng SKU vợt nhưng khác dây, mức căng hoặc màu quấn cán được phân biệt thế nào trong giỏ và đơn? Khi nào được gộp số lượng?
- **10f.** Linh kiện nào cần quản lý tồn riêng, giữ và trừ ở bước nào? Ai xác định phụ phí từng lựa chọn và cách lưu mức phí tại thời điểm đặt?

### Phối hợp kỹ thuật với Anh Quân và Nam

Các câu dưới đây phục vụ việc tích hợp các quyết định đã chốt ở câu 2–4.

- **Anh Quân.** API giỏ đã dùng `current()`. Các API địa chỉ và đơn sẽ dùng `current()` và `require()` thế nào? Frontend sẽ dùng chung cơ chế gửi cookie và làm mới phiên nào khi API trả 401? [Xác thực Backend](../backend/app/api/v1/endpoints/auth.py) · [Xác thực Frontend](../frontend/src/services/auth.ts)
- **Anh Quân và Nam.** Hai API COD hiện trả 503 do `require_actor()` chưa nối xác thực. Ai sẽ thay `require_actor()` bằng cơ chế xác thực chung và kiểm tra quyền xác nhận thu tiền theo câu 7e? [Endpoint COD](../backend/app/api/v1/endpoints/cod.py)
- **Anh Quân và người phụ trách UI Admin.** Form sửa đơn đã tìm khách qua API nhưng vẫn tạo ID dạng `email:…`. Ai chuyển sang ID tài khoản thật và nối nguồn địa chỉ theo đúng quyền khi tích hợp đơn hàng? [OrderEditor.tsx](../frontend/src/pages/OrderEditor.tsx)
- **Nam.** Những thay đổi trạng thái nào cần gửi email? Nôm bàn giao dữ liệu cho `send_order_notification()` sau khi giao dịch thành công qua cơ chế nào để tránh gửi trùng khi xử lý lại? [Dịch vụ email](../backend/app/services/email.py)
