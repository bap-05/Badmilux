# Kế hoạch của Nôm — Giỏ hàng và Đơn hàng Badmilux

> **Cập nhật 31/12/2026** · Xem [mục 10](#dot-4) để triển khai trả hàng trước báo cáo 08/01/2027. Các mốc P1–P4 bên dưới ghi lại quá trình phát triển trước đây. Giỏ hàng, sổ địa chỉ và tạo đơn đã có, không triển khai lại. Khi có khác biệt về hậu mãi, áp dụng mục 10 và xác nhận các điểm còn mở trước khi viết code.

## 1. Mốc bàn giao và cách dùng

- Nhánh triển khai **`feature/nom-cart`** tách ngày 29/12/2026 từ [DEV tại `eeba29c`](https://github.com/bap-05/Badmilux/commit/eeba29c68ba4d2408b0338ebb783abc293328995). Mốc rà soát ban đầu là [`f1aec00`](https://github.com/bap-05/Badmilux/commit/f1aec008d80445082e5ecf6d22413e057b832b90) ngày 28/12/2026. PR #7 giỏ hàng đã được gộp vào DEV tại `97bd902`. Nhánh `feature/nom-address` tách từ mốc này.
- **Tiến độ P1.** Đã nối bốn API giỏ theo SKU với dấu +, Xem nhanh, trang chi tiết, biểu tượng giỏ, giỏ nhanh và trang giỏ. Khách chọn dòng hợp lệ để xem lại ở checkout. API báo giá, tạo đơn và thanh toán còn chờ tích hợp. Cách thử trên MySQL độc lập ở mục 8.
- **Phân công hiện tại.** Nôm làm phía khách cho đơn thông thường. Riêng trả hàng, Nôm làm cả phía khách và Admin, gồm giao diện, API, dữ liệu và kiểm thử. Xem [nghiệp vụ nhóm](Badmilux-nghiep-vu-don-hang.md) và đối chiếu ở [mục 10](#dot-4).
- Tài liệu dùng chung gồm [README](../README.md), [Frontend](../frontend/README.md), [tài khoản và email](../backend/docs/email-account.md), [dịch vụ email](../backend/docs/email-service.md) và [COD](../backend/docs/cod.md).

### Kiến trúc đã xác minh

- [Compose của ứng dụng](../docker-compose.yml) chạy Vite cổng 5173 và FastAPI cổng 8000 với MySQL Aiven dùng chung. Dùng [Compose cho giao diện và API](../compose.cart-local.yml) hoặc [Compose kiểm thử Backend](../compose.cart-test.yml) ở mục 8 để thử ghi trên MySQL độc lập.
- Đường dẫn Backend dưới đây tính từ `backend/app/`. `main.py` gắn `api/v1/router.py` tại /api/v1. Nhánh này có health, products, brands, home, auth, payments, cart và addresses. [Giỏ hàng](../backend/app/api/v1/endpoints/cart.py) dùng `current()` và cùng SQLAlchemy Session với xác thực. Xem [schema](../backend/app/schemas/cart.py), [service](../backend/app/services/cart.py) và [repository](../backend/app/repositories/cart.py). Hai endpoint COD hiện trả 503 do còn chờ tích hợp xác thực.
- Frontend tính từ `frontend/src/`. React, TypeScript, Vite, React Router qua `routes/AppRoutes.tsx`. [services/cart.ts](../frontend/src/services/cart.ts) gửi cookie bằng Axios với `withCredentials: true`. [stores/cart.ts](../frontend/src/stores/cart.ts) đồng bộ giỏ từ API, làm mới phiên qua `services/auth.ts` khi gặp 401 và bỏ phản hồi cũ khi đổi tài khoản. `stores/shop.ts` giữ dữ liệu demo riêng.
- [README frontend](../frontend/README.md) mô tả bản demo cũ. Thực tế Axios `services/api.ts` đã được `services/catalog.ts`, `services/home.ts` dùng. GET /products và /products/{slug} có dữ liệu thật, id chuỗi là slug, productId là ID sản phẩm, variants[].id là ID biến thể, sku là mã hiển thị. Không suy SKU từ nhãn. Đơn demo đã chia sẻ một phần giữa khách và Admin qua `pages/orderFlow.ts`, useAdminData và sự kiện admin-data.

## 2. Phạm vi và phối hợp

| Người | Trách nhiệm và đầu vào cần thống nhất |
|---|---|
| Nôm | Đơn thường phía khách. Trả hàng cả phía khách và Admin, gồm đối chiếu lượng đã nhận, gửi, rút, xét duyệt, kiểm nhận, lưu lịch sử và hiển thị kết quả hoàn tiền. |
| Anh Quân | Thống nhất với Nôm cách xác thực phiên, xác định tài khoản đang đăng nhập, lấy email tài khoản và kiểm tra trạng thái tài khoản, quyền quản trị. |
| Ngọc | Phụ trách nghiệp vụ kho. Phối hợp với Nôm và Nam về SKU, tồn khả dụng, thời điểm giữ, trừ, nhả, bù và lịch sử kho. |
| Nam | Phương thức khả dụng, COD, Stripe, phiên thanh toán, giao dịch, webhook, hoàn tiền và gửi thông báo đơn hàng đến email Nôm đã lưu trong `don_hang.email_nhan`. Chốt hợp đồng sự kiện cập nhật đơn và tồn kho với Nôm. Kết quả Stripe thành công đã xác minh là căn cứ trừ số lượng đã mua khỏi giỏ đúng một lần. |
| Nhóm trưởng và người phụ trách UI | Phân công các thay đổi giao diện phía khách. Người phụ trách UI chỉnh sửa checkout và trang kết quả nếu cần. Nhóm trưởng duyệt chính sách còn mở và phương án thay đổi dữ liệu. |
| Người phụ trách giao diện đơn hàng Admin | Quản lý đơn thường. Nôm tách trang quản lý trả hàng riêng và thống nhất điểm điều hướng. |

## 3. Giao diện phía khách hàng và các điểm phối hợp

**Đã chốt ở câu 10 mục 9.** Nôm trao đổi với người phụ trách UI để thống nhất ai làm từng phần, đối chiếu các thay đổi đang thực hiện trên cùng file và tận dụng component đã có. Với phần giao diện đã hoàn thành, Nôm kết nối API, xử lý nghiệp vụ và kiểm thử theo phân công. Các đường dẫn Frontend dưới đây tính từ `frontend/src/`. Giữ số thứ tự của danh sách gốc để đối chiếu. Mục 12 và 13 đã chuyển sang phía Admin, ngoài phạm vi triển khai của Nôm.

| STT | Màn hình và file liên quan | Đã xác minh tại mốc rà soát | Nội dung cần phối hợp và nghiệm thu |
|---|---|---|---|
| 1 | **Thẻ sản phẩm** · `components/ProductCard.tsx`, `utils/catalogCards.ts` | Dấu + mở hộp chọn khi có nhiều biến thể. Với một biến thể, thêm trực tiếp qua API theo ID và số lượng 1. | Kiểm tra các sản phẩm chỉ có trong catalog API và trường hợp chỉ còn một trong nhiều biến thể có hàng. |
| 2 | **Xem nhanh** · `components/CartVariant.tsx` | Liên kết cuối hộp là **Xem chi tiết**. Nút Thêm vào giỏ mở hộp chọn khi có nhiều biến thể. | Đặt **Mua ngay** cạnh **Thêm vào giỏ**. Cả hai dùng chung hộp chọn khi có nhiều biến thể, số lượng 1. Yêu cầu đăng nhập khi khách bấm Mua ngay. |
| 3 | **Chi tiết sản phẩm** · `/san-pham/:id`, `pages/CatalogPages.tsx` | Thêm vào giỏ gửi đúng ID biến thể và số lượng khách chọn qua API, kể cả sản phẩm ngoài danh mục demo. | Đặt **Mua ngay** cạnh **Thêm vào giỏ**. Dùng selected.id và đúng quantity, kiểm tra đăng nhập khi Mua ngay. Đồng bộ trạng thái hết hàng và bố cục trên điện thoại. |
| 4 | **Giỏ hàng nhanh** · `layouts/StoreLayout.tsx` | Dùng số lượng, ảnh và giá từ API. Có chọn dòng, sửa số lượng, xóa, cảnh báo tồn kho, tổng dự kiến. | Hiển thị ngay tại từng dòng thông báo hết hàng, số lượng còn lại nếu thiếu tồn hoặc ngừng bán theo mục 5. Cho khách sửa số lượng hoặc xóa. Giữ liên kết Xem giỏ hàng và Tiến hành thanh toán. |
| 5 | **Trang giỏ hàng** · `/gio-hang`, `pages/CommercePages.tsx` | Đã nối lấy, sửa và xóa dòng, đồng bộ ô chọn và cảnh báo với giỏ nhanh. | Kiểm tra ô tích từng dòng và **Chọn tất cả sản phẩm hợp lệ**. Hiện cảnh báo tồn kho theo dòng, tính tiền hàng, ưu đãi và tổng theo các dòng đã chọn. |
| 6 | **Racket Studio** · `/ca-nhan-hoa`, `pages/ExperiencePages.tsx` | Đã vô hiệu hóa “Thêm thiết kế vào giỏ”. | Giữ nguyên giao diện, lựa chọn tùy chỉnh, xem trước, tính tổng dự kiến cùng mọi chức năng còn lại. Chờ nhóm hoàn thiện và thống nhất DB trước khi tích hợp API. |
| 7 | **Sổ địa chỉ** · `/tai-khoan/dia-chi`, `pages/AccountPages.tsx`, `components/AddressFields.tsx` | Đã nối lấy danh sách, thêm, sửa, xóa và đặt mặc định. Trên hồ sơ hiển thị số địa chỉ từ API. | Chỉ đặt mặc định khi khách chọn. Khóa xóa địa chỉ mặc định và hướng dẫn đặt địa chỉ khác trước. |
| 8 | **Đơn hàng của tôi** · `/tai-khoan/don-hang`, `pages/AccountPages.tsx`, `pages/OrderStatus.tsx` | Có bộ lọc trạng thái qua URL và thẻ đơn demo. | Hiển thị đầy đủ trạng thái đơn và thanh toán thực tế, lọc theo dữ liệu Backend và chỉ cho phép các thao tác hợp lệ với từng đơn. |
| 9 | **Chi tiết đơn hàng** · `/tai-khoan/don-hang/:id`, `pages/CommercePages.tsx` | Có tiến trình, một số đơn demo có nút hủy hoặc xác nhận nhận hàng. `/nhan-hang/:token` nằm ngoài RequireSession, tra local. | Hiển thị **Thử lại Stripe** trong thời hạn hợp lệ, **Mua lại**, **Hủy đơn** kèm lý do, **Đã nhận hàng**, **Chưa nhận hàng** và **Yêu cầu hoàn sản phẩm** theo điều kiện. Chỉ chủ đơn đăng nhập thao tác xác nhận tại đây. Token demo không cấp quyền xem hoặc xác nhận đơn. |
| 10 | **Báo chưa nhận hàng** | Đã có thao tác ở danh sách và chi tiết, gửi thông báo cho nhân viên. | Thuộc khiếu nại giao hàng. Phía trả chỉ đọc số lượng đã nhận theo dòng. |
| 11 | **Yêu cầu trả hàng và theo dõi** | Chưa có hồ sơ trả riêng. | Nôm làm form có ảnh bắt buộc, rút trước duyệt, theo dõi và trang Admin riêng theo mục 10. |
| 14 | **Menu tài khoản** · `pages/AccountPages.tsx` | Chỉ hiển thị nút **Đăng xuất** gọi `logout()` cho phiên hiện tại. | Kiểm tra trong `frontend/tests/access.spec.ts` rằng nút chỉ gọi `POST /api/v1/auth/logout`. |

**Dữ liệu chung cho hai giỏ.** API cung cấp ảnh, tên, SKU, nhãn, đơn giá, thành tiền, số lượng, tồn và trạng thái từng dòng. Biểu tượng giỏ đếm toàn bộ số lượng. Giỏ nhanh và trang giỏ đồng bộ lựa chọn, tạm tính, cảnh báo theo mục 5 và thao tác tải lại khi lỗi. Đơn thông thường chỉ tính tiền hàng sau ưu đãi. Đơn có thiết kế Racket Studio dùng quy tắc riêng của API Studio.

### Checkout và trang kết quả đặt hàng

**Phạm vi riêng của Nôm.** Tại hai trang trong `pages/CommercePages.tsx`, Nôm tích hợp dữ liệu, API và nghiệp vụ. Giữ thiết kế checkout hiện có. Nếu cần thêm hoặc sửa thành phần hiển thị cho Mua ngay, thông tin đơn hay trạng thái giao dịch, Nôm cung cấp dữ liệu và phối hợp với người phụ trách UI để họ điều chỉnh giao diện.

| Trang | Đã xác minh tại mốc rà soát | Phần Nôm tích hợp |
|---|---|---|
| Checkout `/thanh-toan` | Hiển thị đúng dòng đã chọn từ giỏ API, giữ lựa chọn khi tải lại. Khóa xác nhận đơn khi dùng giỏ API để tránh tạo đơn demo hoặc xóa sản phẩm. | Kiểm tra phiên, nhận đúng các dòng CART đã chọn hoặc SKU và số lượng BUY_NOW, kể cả giỏ rỗng và khi tải lại. Nối sổ địa chỉ, xử lý lựa chọn lưu, dùng email tài khoản mà không thêm ô nhập. Cấp SKU, chiết khấu, tổng và lỗi theo dòng từ báo giá. Kiểm tra xác nhận, chống gửi lặp và tạo đơn theo mục 5. |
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

- Khi dùng API, `AddressFields.tsx` lấy danh mục theo tỉnh/thành từ `GET /api/v1/addresses/areas`. Giữ `areaCode` là chuỗi có đủ số 0 ở đầu. Lưu mã vào `dia_chi.ma_dia_chi`, phần số nhà, đường và thông tin chi tiết vào `dia_chi.dia_chi_chi_tiet`. Với địa chỉ cũ thiếu mã, giữ nội dung để khách kiểm tra và chọn lại địa bàn trước khi sửa. Danh mục `pages/regions.json` vẫn phục vụ bản demo và các biểu mẫu cũ.
- Ràng buộc duy nhất trên `nguoi_dung_mac_dinh_id` giới hạn số địa chỉ mặc định. API phải kiểm tra riêng điều kiện cấm xóa địa chỉ đang mặc định.
- Khi đặt hàng, Backend lưu địa chỉ giao đầy đủ tại thời điểm mua vào `don_hang.dia_chi_giao_hang` và chép `nguoi_dung.email` của tài khoản đăng nhập vào `don_hang.email_nhan`. Cả hai cột email đều bắt buộc, tối đa 254 ký tự. Thay đổi hồ sơ hoặc sổ địa chỉ sau đó không làm đổi thông tin đã lưu trên đơn.

### Khoảng trống và đề xuất cần phê duyệt

- **Chưa thấy** bảng hoặc trường chuyên quản yêu cầu trả sản phẩm, chi tiết trả, báo chưa nhận, người xử lý hoặc vòng đời các yêu cầu này. HOAN_HANG và ly_do_hoan của giao dịch không đủ biểu diễn yêu cầu đang chờ. Không dùng lịch sử trạng thái thay hồ sơ.
- **Đợt 4.** Nhóm đồng ý mô hình bốn nhóm dữ liệu trả hàng. Tách xác minh giao nhận vì báo cáo có thể đến trước khi có hồ sơ trả. Chi tiết tại mục 10.4. Không thay đổi ràng buộc thanh toán để ghi hoàn một phần.
- **Racket Studio.** Mốc khảo sát trước 0013 dùng khóa theo SKU. Revision 0013 thay bằng khóa có cấu hình. Phân biệt các bộ cùng SKU bằng ID dòng đơn, xem mục 10.2.
- **Đề xuất lưu dữ liệu phục vụ cập nhật giỏ.** Backend cần nhận biết nguồn CART hoặc BUY_NOW, dòng giỏ gốc, biến thể, số lượng đã mua và việc đã trừ số lượng khỏi giỏ cho từng đơn. Dữ liệu phải đủ để xử lý cả khi webhook Stripe đến sau khi khách đóng trình duyệt. Chưa thấy trường chuyên biệt cho nguồn checkout và dòng giỏ gốc trên đơn. Cách lưu và cơ chế chống trừ lặp cần nhóm duyệt.
- **Chờ nhóm trưởng duyệt trước mọi thay đổi schema hoặc migration.** Chưa thay đổi MySQL Aiven. Cần phương án cho xác nhận nhận hàng độc lập với COD, kết thúc khoản COD chờ khi hủy, hạn giữ tồn bắt buộc, hồ sơ và minh chứng, chi tiết trả và hoàn từng phần. Rà soát thêm ảnh lịch sử và dấu vân tay yêu cầu. Không tạo bảng tạm để thay thế quyết định của nhóm.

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
3. **Thanh toán từ giỏ (CART).** Khách tích từng dòng hoặc dùng **Chọn tất cả sản phẩm hợp lệ** trên trang giỏ. Chỉ chọn các dòng được Backend cho phép thanh toán (`canCheckout`), giữ các dòng hết hàng, thiếu tồn hoặc ngừng bán trong giỏ cùng cảnh báo. Nếu dòng đã tích mất điều kiện, áp dụng quy tắc xử lý ở trên. Khi chưa chọn dòng nào, yêu cầu chọn ít nhất một dòng để tiếp tục. Chỉ gửi `lineId` và số lượng của từng dòng đã chọn khi lấy báo giá và xác nhận đơn. Backend kiểm tra quyền sở hữu, đối chiếu số lượng hiện tại và tính tiền hàng, ưu đãi và tổng đơn trên phần đã chọn. Chỉ các dòng này được đưa vào đơn và giữ tồn. Giữ nguyên các dòng chưa chọn.
4. **Mua ngay (BUY_NOW).** Xem nhanh dùng số lượng 1, trang chi tiết dùng số lượng đã chọn. Khi tải lại /thanh-toan phải khôi phục đúng sản phẩm, biến thể và số lượng. Đề xuất giữ nguồn, `variantId` và `quantity` trong tham số trên URL để Backend tra lại sản phẩm từ biến thể và báo giá lại theo phiên đăng nhập. Không đưa thông tin cá nhân lên URL. Nếu dữ liệu thiếu hoặc SKU không còn hợp lệ, báo rõ và yêu cầu chọn lại. Không tự chuyển sang CART. Mở hoặc tải lại checkout không tạo đơn hay giữ tồn. Mua ngay không thêm, sửa hoặc xóa dòng giỏ ở bất kỳ bước nào, kể cả khi giỏ có cùng SKU.
5. **Sổ địa chỉ.** Dùng chung API của Nôm cho trang tài khoản và checkout. Khi tải xong, điền địa chỉ mặc định nếu khách chưa nhập hoặc chọn địa chỉ khác. Cho phép chọn địa chỉ đã lưu thuộc tài khoản hoặc nhập mới. Chỉ lưu địa chỉ mới và đặt mặc định khi khách chọn rõ từng thao tác.
6. **Đổi mặc định và xóa.** Backend kiểm tra quyền sở hữu và khóa theo tài khoản trong cùng giao dịch cho cả hai thao tác. Khi đổi, bỏ cờ cũ và đặt cờ mới cùng lúc. Khi xóa, kiểm tra lại trạng thái mới nhất và từ chối nếu địa chỉ đang là mặc định. Khách phải đặt địa chỉ khác làm mặc định trước khi xóa địa chỉ cũ. Nếu chỉ có một địa chỉ và đó là mặc định, khách cần thêm địa chỉ khác rồi đặt làm mặc định. Thao tác sửa thông tin địa chỉ không được gỡ cờ mặc định.
7. **Thông tin giao hàng.** Kiểm tra ở cả Frontend và Backend tên, điện thoại, mã địa bàn, phường/xã đúng tỉnh/thành, địa chỉ chi tiết và độ dài theo DB. Ghi chú là tùy chọn. Với cả CART và BUY_NOW, email nhận thông báo bắt buộc là email của tài khoản đang đăng nhập. Checkout không thêm ô nhập email và không gửi email trong yêu cầu đặt hàng. Backend tự lấy email từ tài khoản đã xác thực, kể cả khi người nhận hàng là người khác.
8. **Báo giá.** Trả từng SKU, số lượng, đơn giá, giảm và thành tiền và tổng. Tính tiền nguyên VND, tiền hàng = tổng đơn giá × số lượng, giảm = tổng mức giảm mỗi SP × lượng được giảm. Xác nhận với Ngọc về cộng dồn, giới hạn và làm tròn. Đơn thông thường có tổng tiền bằng tiền hàng trừ mức giảm.

### Xác nhận → tạo đơn → thanh toán và kho

1. Chỉ gửi khi bấm **Xác nhận đơn hàng**, đã tích checkbox và có thông tin giao hàng hợp lệ. Giữ cùng khóa cho một ý định qua nhấp đúp, timeout và gửi lại. Khóa nút trong lúc chờ. Server xác thực lại phiên khi khách gửi yêu cầu, sau đó kiểm tra khóa theo tài khoản **trước khi kiểm tra lại các dòng giỏ có thể đã thay đổi**, trả đơn cũ nếu cùng nội dung, từ chối xung đột nếu khác. Đề xuất lưu dấu vân tay yêu cầu chuẩn hóa nếu nhóm duyệt. Khi đụng UQ đồng thời, rollback và đọc lại đơn thắng.
2. Một service chung cho CART và BUY_NOW. Trong giao dịch khóa dữ liệu nguồn, biến thể theo thứ tự ID ổn định và hạn mức ưu đãi liên quan. Kiểm tra lại số lượng, trạng thái bán, giá, ưu đãi, địa chỉ và khả dụng. Nếu sản phẩm hoặc biến thể ngừng bán, hết hàng hoặc thiếu số lượng, trả lỗi theo dòng kèm số lượng khả dụng. Dừng trước khi tạo đơn hoặc giữ tồn và giữ nguyên giỏ. Nếu các dòng vẫn hợp lệ nhưng giá hoặc ưu đãi thay đổi thì trả báo giá mới và yêu cầu xác nhận lại.
3. Sinh mã server, ghi đầu đơn, dòng chụp tại thời điểm mua, lịch sử đầu tiên, giữ tồn và dữ liệu bàn giao Nam theo hợp đồng. Ghi nhận nguồn checkout và các dòng gốc đã mua để cập nhật giỏ theo quy tắc bên dưới. Lỗi DB rollback toàn bộ. Gọi dịch vụ ngoài sau commit, có cơ chế thử lại theo mã đơn. Không dựng lịch sử từ giá catalog hoặc địa chỉ cá nhân mới.
4. [Repository catalog](../backend/app/repositories/catalog.py) cộng mọi DANG_GIU theo biến thể, **không lọc het_han_luc**. [Service](../backend/app/services/catalog.py) trả max(tồn vật lý − đang giữ, 0). Không trừ giữ lần nữa từ stock API. Đề xuất ghi DANG_GIU chưa giảm tồn vật lý. Theo đề xuất ở câu 6d, khi cửa hàng xác nhận đơn, cùng giao dịch chuyển DANG_GIU → DA_TRU và giảm vật lý đúng một lần, ghi lịch sử. Hủy trước trừ hoặc hết hạn chuyển DA_NHA, không cộng vật lý. Đã trừ thì chỉ bù một lần khi đủ điều kiện, có dấu vết chống lặp.
5. **Đã chốt** thử lại Stripe trên cùng đơn trong 30 phút từ khi tạo, không gia hạn khi khách thoát hoặc thanh toán lỗi. COD chậm xác nhận chỉ cảnh báo người phụ trách. **Đề xuất** đối chiếu với Nam trước khi đóng phiên và nhả tồn. Chỉ công nhận thanh toán từ kết quả đã xác minh. Xem câu 6 về tình huống báo muộn.

### Cập nhật giỏ theo nguồn và phương thức thanh toán

**Đã chốt ở câu 3 mục 9.** Chỉ trừ số lượng thực mua trên đúng dòng giỏ gốc. Xóa dòng khi số lượng còn lại bằng 0. Giữ nguyên phần dư và mọi dòng chưa mua.

| Nguồn | Thời điểm cập nhật giỏ |
|---|---|
| CART + COD | Trừ khi tạo đơn thành công. Đề xuất ghi đơn và cập nhật giỏ trong cùng giao dịch để cùng thành công hoặc cùng hoàn tác. |
| CART + Stripe | Chỉ trừ sau khi Backend nhận kết quả thanh toán thành công do Nam xác minh. Giữ nguyên giỏ khi mới tạo đơn, đang chờ, thanh toán lỗi, bị hủy hoặc hết hạn. URL quay lại từ Stripe không phải căn cứ trừ giỏ. |
| BUY_NOW + COD hoặc Stripe | Giữ nguyên giỏ kể cả sau khi đặt hàng hoặc thanh toán thành công. |

**Đề xuất chống trừ lặp.** Khóa và đối chiếu đơn, chủ giỏ, `lineId` gốc và `variantId` trước khi cập nhật. Ghi nhận đã xử lý giỏ theo đơn trong cùng giao dịch với thao tác trừ. Gửi lại yêu cầu tạo đơn hoặc nhận nhiều sự kiện thành công cho cùng đơn chỉ có hiệu lực một lần. Nếu khách thêm 2 vào dòng đang mua 3 trong lúc chờ Stripe, sau khi thanh toán giỏ còn 2. Nếu khách đã xóa dòng rồi thêm lại cùng SKU thành dòng mới, giữ nguyên dòng mới. Khi số lượng trên dòng gốc đã giảm, chỉ trừ tối đa phần còn trên dòng đó. Sau khi xử lý, tải lại giỏ và badge từ Backend.

### Theo dõi đơn, hủy, nhận và trả hàng trong tài khoản khách

- Danh sách và chi tiết lấy theo tài khoản từ DB. Hiển thị mã, ngày, tên/ảnh nếu có, biến thể, SKU, số lượng, giá, giảm, phí, tổng, thông tin nhận, phương thức, trạng thái thanh toán và tiến trình theo lịch sử. Lọc theo mã trạng thái DB, tách trạng thái giao dịch. Dùng `allowedActions` từ Backend để xác định thao tác theo đơn. Khi khách chọn **Hủy đơn**, yêu cầu nhập lý do và kiểm tra lại trạng thái trước khi ghi nhận. Khách tự hủy trước khi bàn giao, kể cả khi đã trả tiền hoặc đang đóng gói. Không sửa nội dung sau khi tạo. Nếu sai thông tin, khách hủy rồi đặt lại khi còn được phép.
- **Mua lại → giỏ hàng.** Backend kiểm tra chủ đơn và từng biến thể trong đơn cũ theo giá, tồn khả dụng và trạng thái kinh doanh hiện tại. Dùng chung nghiệp vụ thêm giỏ, tính cả lượng cùng SKU đã có. Thêm các dòng hợp lệ và mở giỏ để khách xem giá mới, điều chỉnh số lượng và tích chọn trước khi thanh toán. Báo rõ tên, SKU và lý do từng dòng không thêm được. Dùng thông báo “Hết hàng” hoặc “Sản phẩm không còn được bán” theo trạng thái thực tế. Nếu thiếu tồn cho số lượng mua lại, báo lượng còn có thể thêm, không tự giảm số lượng hay thay SKU. Nếu tất cả đều không hợp lệ, giữ nguyên giỏ. Thao tác Mua lại không tạo đơn mới.
- Ở `DA_GIAO`, chỉ chủ đơn đăng nhập thao tác tại **Tài khoản → Đơn hàng → Chi tiết đơn hàng**. Cho chọn **Đã nhận hàng** hoặc **Báo chưa nhận hàng**. Không tự hoàn thành theo thời gian. Sau khi xác nhận, tải lại trạng thái và quyền từ Backend. Không suy ra đã thu COD hay chuyển ngay sang hoàn thành chỉ từ thao tác này.
- Khi báo chưa nhận, khách nhập mô tả, gửi và theo dõi mã hồ sơ, tiến độ và kết luận. Chặn gửi trùng. Không tự chuyển giao thất bại, hoàn tiền hay chỉnh kho. Chính sách minh chứng và đóng báo cáo ở câu 8.
- Chủ đơn hoàn thành chỉ được trả hàng đã nhận trong hạn. Mỗi đơn có tối đa một yêu cầu hiệu lực. Được gửi lại sau khi chủ động rút trước duyệt. Trả một phần giữ trạng thái đơn gốc. Xem mục 10.
- Nôm xây dựng cả giao diện xử lý trả hàng Admin. Nam cung cấp kết quả hoàn tiền, Ngọc phối hợp kho. Không đưa thông tin ngân hàng hay ghi chú nội bộ vào lịch sử công khai cho khách.

## 6. Ma trận chuyển trạng thái

Cột đầu bao quát 12 mã trong `ck_don_hang_flow`. Đơn đã tạo không được sửa nội dung ở bất kỳ trạng thái nào. Khách tự hủy trước bàn giao, không cần chờ cửa hàng duyệt. Backend kiểm tra lại trạng thái khi ghi để xử lý trường hợp hủy cùng lúc với bàn giao. Các bước kỹ thuật dự kiến được ghi rõ bên dưới.

| Trạng thái | Quyền khách và dữ liệu cần hiển thị |
|---|---|
| CHO_THANH_TOAN | Được hủy. Thử lại Stripe trên cùng đơn trong 30 phút kể từ lúc tạo nếu còn chờ thanh toán. Đề xuất chuyển thẳng sang CHO_XAC_NHAN sau xác minh hoặc HET_HAN sau đối soát. |
| DA_THANH_TOAN | Nếu có bước này, cho tự hủy trước bàn giao. Không yêu cầu thanh toán lại. |
| CHO_XAC_NHAN | Được tự hủy. COD xử lý chậm chỉ cảnh báo người phụ trách, không tự hủy. |
| DA_XAC_NHAN | Được tự hủy trước bàn giao. Phân biệt hủy đơn với hoàn tiền. |
| DANG_DONG_GOI | Hiển thị Đang chuẩn bị. Vẫn được tự hủy đến trước lúc bàn giao. |
| DANG_GIAO | Đã bàn giao. Khóa tự hủy, hướng dẫn liên hệ cửa hàng. |
| GIAO_THAT_BAI | Không tự hủy. Liên hệ cửa hàng. Phương án giao lại chờ duyệt. |
| DA_GIAO | Khách xác nhận đã nhận hoặc báo chưa nhận. Không tự hủy, không tự hoàn thành. Đề xuất hoàn thành khi đã nhận, đã thanh toán và không còn báo chưa nhận đang mở. |
| HOAN_THANH | Không tự hủy. Trả hàng theo điều kiện được duyệt. Đề xuất giữ trạng thái đơn gốc khi chỉ trả một phần. |
| DA_HUY, HET_HAN, HOAN_HANG | Không tự hủy. Giữ lịch sử và hiển thị riêng tiến độ hoàn tiền nếu có. |

Mọi chuyển đổi phải kiểm tra vai trò, chủ sở hữu, trạng thái nguồn và phiên bản ở Backend, ghi lich_su_trang_thai cùng giao dịch. Không cho client PATCH trạng thái tùy ý. Tách quyền xử lý đơn, xác nhận của khách và quyền hoàn tiền.

## 7. Hợp đồng API và tiến độ tích hợp

Theo tiền tố **/api/v1**. Với mỗi tên mô-đun M bên dưới, dự kiến `backend/app/api/v1/endpoints/M.py`, `schemas/M.py`, `services/M.py`, `repositories/M.py` dưới backend/app, đăng ký ở router.py, frontend `src/services/M.ts` dùng api.ts. Phía khách và bên Admin cần thống nhất mã trạng thái và hợp đồng dữ liệu. Nôm phụ trách mô-đun `addresses` và tích hợp Frontend, dùng cơ chế xác thực thống nhất với Anh Quân. Dùng tên Python snake_case và JSON camelCase như catalog.

**K** là tài khoản đã xác thực, chỉ dữ liệu của mình. Kiểm tra trạng thái tài khoản và quyền còn hiệu lực kể cả vai trò tạm thời nếu được cấp. Không suy quyền từ route. Các ID trong đường dẫn phải kiểm tra quan hệ sở hữu. Danh sách và chi tiết đơn trả trạng thái thực tế và `allowedActions` theo quyền hiện tại. Chi tiết gồm ảnh chụp, lịch sử, thanh toán và hồ sơ.

### Bốn API giỏ đã triển khai trên feature/nom-cart

- Cần phiên đăng nhập hợp lệ. Khi ghi, gửi `Origin` được cấu hình cho ứng dụng. Backend lấy chủ giỏ từ phiên, chặn gửi thêm các trường như `userId`, giá hoặc ưu đãi. POST nhận ví dụ `{"variantId": 42, "quantity": 2}` để cộng thêm 2. PATCH nhận `{"quantity": 2}` để đặt số lượng cuối cùng bằng 2. ID và số lượng phải là số nguyên dương.
- Cả bốn thao tác trả giỏ dạng `{items, totalQuantity, subtotal}`. Mỗi dòng có `lineId`, `variantId`, `slug`, `sku`, `name`, `label`, `image`, `quantity`, `available`, `unitPrice`, `lineTotal`, `canCheckout` và `issueCode`. Giá bán lấy từ biến thể, ảnh ưu tiên đúng SKU rồi tới ảnh sản phẩm. Khi SKU ngừng bán, số lượng khả dụng trả về là 0.
- `totalQuantity` đếm mọi số lượng đang lưu cho badge. `subtotal` là tổng tiền hàng các dòng đủ điều kiện của toàn giỏ, trước khuyến mãi. Khi khách chọn một phần giỏ, chỉ cộng `lineTotal` của các dòng đã chọn và hợp lệ để hiển thị tạm tính. Báo giá cuối cùng của checkout sẽ do Backend tính lại cho đúng phần được chọn sau khi chốt câu 5.

| Mô-đun, quyền | Phương thức và đường dẫn | Đầu vào → kết quả và mục đích |
|---|---|---|
| cart K | GET /cart | Phiên → giỏ hiện tại hoặc rỗng cho cả ba nơi hiển thị. Trả cả dòng không hợp lệ với số lượng đã lưu và tồn khả dụng mới nhất |
| cart K | POST /cart/items | variantId, quantity tăng thêm → kiểm tra trạng thái bán và tổng lượng sau cộng, trả giỏ đã kiểm tra lại |
| cart K | PATCH /cart/items/{line_id} | Dùng `lineId` từ JSON, quantity đích > 0 → chỉ lưu nếu SKU còn bán và đủ tồn, trả giỏ đã kiểm tra lại |
| cart K | DELETE /cart/items/{line_id} | Dùng `lineId` từ JSON → cho xóa kể cả khi hết hàng hoặc ngừng bán, kiểm tra lại các dòng còn lại |

### Sổ địa chỉ trên feature/nom-address

[Backend sổ địa chỉ](../backend/app/api/v1/endpoints/addresses.py) dùng chung cookie đăng nhập, tài khoản và kiểm tra Origin với giỏ hàng. Các đường dẫn dưới đây có tiền tố `/api/v1`. Frontend dùng [dịch vụ địa chỉ](../frontend/src/services/addresses.ts) và [useAddressBook](../frontend/src/stores/addresses.ts) với cùng `VITE_API_BASE_URL` như đăng nhập và giỏ hàng. Trang tài khoản và checkout tải sổ theo phiên. Không tải địa chỉ demo lên máy chủ, không lưu bản sao sổ thật vào localStorage.

- `areaCode` là chuỗi 5 chữ số theo [Quyết định 19/2025/QĐ-TTg](https://datafiles.chinhphu.vn/cpp/files/vbpq/2025/7/19ttg.signed.pdf). [Danh mục dùng tại Backend](../backend/app/data/wards.json) lấy từ [Province Open API v2](https://provinces.open-api.vn/api/v2/?depth=2), đối chiếu 3.321 tên phường/xã theo 34 tỉnh/thành trong `frontend/src/pages/regions.json`. Khi xử lý yêu cầu, Backend tra cứu cục bộ và suy ra tỉnh/thành từ mã phường/xã.
- Ví dụ tạo địa chỉ với `{"name":"Nguyễn An","phone":"0901234567","areaCode":"00004","detail":"12 Đường A","isDefault":true}`. Nếu bỏ qua `isDefault`, địa chỉ mới không trở thành mặc định. Địa chỉ cũ thiếu mã vẫn được hiển thị với phần địa chỉ đã lưu.
- Ở checkout, dùng địa chỉ mặc định nếu khách chưa chọn hoặc nhập thông tin. Nếu chưa có mặc định thì hiển thị địa chỉ mới. Thay đổi trong biểu mẫu giao hàng không tự ghi vào sổ. Phần tạo đơn vẫn chờ tích hợp.
- Mọi thao tác ghi khóa theo tài khoản. Địa chỉ không tồn tại hoặc thuộc tài khoản khác trả 404. Dữ liệu sai, mã lạ, PATCH trống hoặc sửa cờ mặc định qua PATCH trả 422.

| Mô-đun, quyền | Phương thức và đường dẫn | Đầu vào → kết quả và mục đích |
|---|---|---|
| addresses K | GET /addresses/areas | Danh mục dùng chung cho sổ địa chỉ và checkout, theo tỉnh/thành → tên phường/xã → mã 5 chữ số. |
| addresses K | GET /addresses | Danh sách của tài khoản, mặc định đứng đầu, gồm id, name, phone, areaCode, province, ward, detail và isDefault |
| addresses K | POST /addresses | name, phone, areaCode, detail và isDefault nếu khách chủ động chọn → 201 cùng địa chỉ mới |
| addresses K | PATCH /addresses/{id} | Các trường cần sửa trong name, phone, areaCode, detail → địa chỉ đã cập nhật. Đổi mặc định qua thao tác riêng |
| addresses K | DELETE /addresses/{id} | ID thuộc tài khoản → 204 nếu xóa thành công. Trả 409 khi địa chỉ đang mặc định, kèm hướng dẫn đặt địa chỉ khác làm mặc định trước |
| addresses K | PUT /addresses/{id}/default | ID địa chỉ thuộc tài khoản → chuyển mặc định trong một giao dịch, trả danh sách với đúng một địa chỉ mặc định |

### API đơn hàng đã triển khai

Tiền tố `/api/v1`. Xem [router](../backend/app/api/v1/endpoints/orders.py) và [schema](../backend/app/schemas/orders.py). Danh sách hỗ trợ page, pageSize (1–100), status, q (mã đơn, người nhận, điện thoại), since và until (ngày Việt Nam, bao gồm hai đầu). Chi tiết và danh sách trả version và allowedActions. Dùng ID số của đơn. Sau khi đổi trạng thái hoặc gặp 409, đọc lại chi tiết để lấy phiên bản mới.

Quyền quản trị dùng ADMIN, QUAN_LY và ADMIN_TAM_THOI còn hiệu lực theo đề xuất mục 7. Không cho sửa nội dung hoặc xóa đơn. Xác nhận đơn trừ tồn đã giữ. Hủy trước khi bàn giao nhả giữ hoặc bù tồn trong cùng giao dịch. Khi giao thất bại có thể giao lại hoặc chuyển HOAN_HANG với reason và allReceivedAndResalable=true sau khi đã nhận đủ và kiểm tra toàn bộ. Chưa hỗ trợ trả một phần. Đơn Studio vẫn tạo qua API Studio.

Đơn thường khởi tạo CHO_XAC_NHAN, phí giao hàng bằng 0, chưa áp dụng khuyến mãi hay tạo khoản thanh toán. Hạn giữ ghi 24 giờ, chưa có tác vụ tự nhả. Nam phụ trách thanh toán và hoàn tiền. Khách chỉ hoàn tất đơn đã giao khi có bản ghi thu thành công đúng số tiền.

| Mô-đun, quyền | Phương thức và đường dẫn | Đầu vào → kết quả và mục đích |
|---|---|---|
| checkout K | POST /checkout/preview | source CART + items[{lineId,quantity}] hoặc BUY_NOW + items[{variantId,quantity}] → báo giá và quoteVersion |
| orders K | POST /orders | Cùng nguồn và danh sách mua đã báo giá, quoteVersion, confirmationKey, addressId thuộc tài khoản hoặc thông tin nhận đã nhập (name, phone, areaCode, detail), note, confirmed → Backend lấy email từ tài khoản đã xác thực, kiểm tra lại trạng thái bán và tồn trong giao dịch trước khi tạo đơn. Thành công trả mã/ID đơn, tổng tiền và trạng thái ban đầu |
| orders K | GET /orders, GET /orders/{id}, GET /orders/{id}/history | Danh sách, chi tiết và lịch sử của chủ đơn. Ẩn người xử lý và lý do nội bộ. |
| orders K | POST /orders/{id}/reorder | requestKey UUID → giỏ hiện tại, added gồm ID dòng đơn đã thêm, issues gồm lỗi từng dòng. Nếu đã thêm thành công một phần hoặc toàn bộ, cùng khóa trả replayed=true và không cộng lại. Khóa được ghi thành sự kiện giữ nguyên trạng thái, ẩn khỏi lịch sử hiển thị. |
| orders K | POST /orders/{id}/cancel | reason và version → hủy trước bàn giao |
| orders K | POST /orders/{id}/confirm-receipt | version → HOAN_THANH khi đủ điều kiện |
| Admin | POST /admin/orders/preview, POST /admin/orders | customerId và items[{variantId,quantity}]. Khi tạo cần thêm thông tin xác nhận và địa chỉ như POST /orders. |
| Admin | GET /admin/orders, GET /admin/orders/{id}, GET /admin/orders/{id}/history | Danh sách toàn hệ thống, chi tiết hoặc lịch sử gồm người xử lý và lý do |
| Admin | PATCH /admin/orders/{id}/status | version, status và reason (bắt buộc khi DA_HUY, GIAO_THAT_BAI, HOAN_HANG). Không cho Admin xác nhận nhận hàng thay khách. |

### Hậu mãi

Đã có `POST /orders/{id}/report-missing` cho chủ đơn ở `DA_GIAO`. Dùng `description` và `version`, trả 204 khi tiếp nhận. Phương án API trả hàng, rút, xét duyệt, kiểm nhận, ảnh và đối chiếu lượng đã nhận ở mục 10.5 thay thế đề xuất dùng chung `/requests`.

**Phối hợp với Nam.** Chi tiết đơn cần thời hạn Stripe tính từ lúc tạo, quyền thử lại và kết quả thanh toán. Nam và Nôm thống nhất cách mở lại thanh toán trên cùng đơn. Không tạo đơn mới để gia hạn.

**Minh chứng trả hàng.** Bắt buộc cho cả ba lý do theo mục 10.1. Phân biệt với minh chứng của báo cáo chưa nhận.

GET /cart trả 200 kể cả khi có dòng lỗi. Các mã `issueCode` gồm `NOT_FOR_SALE`, `OUT_OF_STOCK`, `INSUFFICIENT_STOCK` hoặc null. Khi thêm/sửa vượt tồn hoặc ngừng bán, HTTP 409 trả `detail` gồm `message`, `variantId`, `lineId` (có thể null), `issueCode` và `available`. Đề xuất dùng cùng cách báo lỗi cho báo giá và đặt hàng.

401 thiếu phiên, 403 thiếu quyền, 404 không tìm thấy hoặc không thuộc chủ đơn, 409 xóa địa chỉ mặc định/hết tồn/ngừng bán/giá đổi/xung đột phiên bản/khóa, 422 dữ liệu sai. Không tự gửi lại POST cộng số lượng khi chưa biết kết quả, tải lại giỏ trước. Không hỗ trợ đặt hàng vãng lai hay xác nhận nhận hàng bằng token thay cho phiên đăng nhập. Nam phụ trách API Stripe.

## 8. Thứ tự triển khai và nghiệm thu

**Mốc lịch sử P0–P4.** Dùng các dòng bên dưới để tra cứu tích hợp và kiểm thử hồi quy. Kế hoạch tiếp theo là P5, tức đợt 4 ở mục 10.

| Giai đoạn | Phụ thuộc và kết quả cần đạt |
|---|---|
| P0 — Chốt phạm vi | Rà DEV và phân công các hạng mục UI phía khách ở mục 3. Xác định dữ liệu người phụ trách UI cần cho checkout và trang kết quả. Chốt các câu hỏi liên quan đến từng giai đoạn ở mục 9. Thống nhất xác thực phiên, quyền và cách lấy email tài khoản với Anh Quân, kho/giá với Ngọc, thanh toán với Nam. Chuẩn bị MySQL thử nghiệm độc lập, kiểm tra đúng đích trước mọi thao tác ghi. |
| P1 — Giỏ thật | Sau xác thực và định danh SKU. Kiểm tra model với migration trên DB thử, API giỏ và kiểm thử đồng thời trước, sau đó nối ba nút, drawer, badge và trang giỏ. Đồng bộ lựa chọn theo dòng và hỗ trợ chọn tất cả dòng hợp lệ trên trang giỏ. Kiểm tra cảnh báo, thao tác sửa/xóa và chặn dòng không hợp lệ trên cả hai giao diện. Tạm vô hiệu hóa nút thêm thiết kế Studio vào giỏ, giữ các chức năng còn lại. |
| P2 — Sổ địa chỉ và báo giá | Đã nối năm thao tác sổ địa chỉ và danh mục mã địa bàn vào trang tài khoản và checkout. Hoàn thiện kiểm tra thông tin giao hàng, ưu đãi và tổng tiền trước khi đặt. Khôi phục lựa chọn Mua ngay khi tải lại. Với CART, chỉ báo giá các dòng đã tích. Nghiệm thu chưa có đơn khi chỉ xem. |
| P3 — Tạo đơn | Kiểm tra tài khoản, địa chỉ, giá và tồn. Trong một giao dịch, tạo đơn, lưu chi tiết, ghi lịch sử ban đầu và giữ tồn. Chống tạo trùng khi gửi lại. Trả mã đơn, tổng tiền và trạng thái ban đầu cho Nam. |
| P4 — Đơn hàng của khách | Sau P3. Danh sách, bộ lọc, chi tiết, lịch sử, quyền thao tác, thử lại Stripe, hủy trước bàn giao, xác nhận nhận hàng và Mua lại. |
| P5 — Trả hàng | Nôm phụ trách phía khách và Admin. Xem các quyết định, lộ trình và tiêu chí nghiệm thu tại [mục 10](#dot-4). |

**Bàn giao trước ngày báo cáo 08/01/2027.** Ưu tiên hoàn tất luồng trả hàng trên DB riêng. Giữ nguyên trang quản lý đơn hàng thông thường của bên Admin.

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

**Chọn sản phẩm thanh toán.** Dòng mới chưa được tích. Có thể chọn từng dòng hoặc tất cả dòng hợp lệ. Giỏ API chỉ lưu khóa lựa chọn `lineId:variantId` trong `sessionStorage` theo tài khoản và tab. Các dòng mất hiệu lực bị bỏ tích, vẫn giữ nguyên biến thể và số lượng. Khách chủ động giảm về mức khả dụng hoặc xóa. Tạm tính dùng `lineTotal` của các dòng đã chọn. Khách đặt hàng trên website được miễn phí giao hàng, kể cả khi chọn thiết kế Studio. Checkout chỉ hiển thị phần đã chọn và chưa tạo đơn. Kiểm thử COD và thẻ mô phỏng chỉ áp dụng cho giỏ demo.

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
- [ ] Drawer, trang, badge trùng sau thêm/sửa/xóa/reload/đổi tài khoản. Kiểm tra ảnh, ưu đãi giới hạn, tổng, hai liên kết và giỏ rỗng. Kiểm tra chọn tất cả với giỏ có cả dòng hợp lệ và dòng lỗi, rồi giỏ không có dòng hợp lệ. Chỉ cộng tiền các dòng hợp lệ đã chọn.
- [ ] Racket Studio vẫn hiển thị nút “Thêm thiết kế vào giỏ” ở trạng thái vô hiệu hóa. Kiểm tra bằng chuột và bàn phím, giỏ và badge giữ nguyên, không gọi API giỏ hoặc hàm thêm demo. Thử đổi vợt, dây, màu, mức căng và quấn cán, kiểm tra xem trước và tổng dự kiến. Đã cập nhật kỳ vọng về nút này trong `frontend/tests/storefront.spec.ts`.
- [ ] Chọn A và bỏ chọn B trên trang giỏ, mở giỏ nhanh và kiểm tra tổng tiền, sau đó quay lại trang giỏ và đổi lựa chọn. Chỉ tính tiền, ưu đãi, tạo dòng đơn và giữ tồn cho phần đã tích. Thử bỏ chọn hết, dòng đang chọn chuyển sang hết hàng và bỏ chọn dòng lỗi để mua phần hợp lệ.
- [ ] Mua lại đơn có SKU đổi giá, hết hàng, ngừng bán và thiếu tồn do đã có sẵn trong giỏ. Chỉ thêm các dòng đủ điều kiện theo giá hiện tại, báo từng lỗi, giữ nguyên các dòng khác. Thử khi tất cả đều lỗi và khi gửi lại cùng requestKey. Khách được sửa và chọn lại trước khi đặt.
- [ ] Mua ngay từ Xem nhanh và chi tiết khi giỏ rỗng hoặc đã có cùng SKU. Tải lại checkout vẫn đúng sản phẩm, biến thể và số lượng. Thử giá hoặc tồn thay đổi trước khi tải lại. Quay lại, hủy, đặt COD và trả Stripe thành công đều giữ nguyên giỏ. Preview không ghi đơn/giữ tồn.
- [ ] Từ trang tài khoản, thêm, sửa, lấy danh sách và xóa địa chỉ thường. Kiểm tra mã địa bàn và địa chỉ chi tiết khi tải lại, khi chọn địa chỉ tại checkout và khi gặp địa chỉ cũ thiếu mã. Thử mã sai hoặc phường/xã không thuộc tỉnh đã chọn.
- [ ] Đặt A làm mặc định, thử xóa A từ giao diện và gọi thẳng API kể cả khi A là địa chỉ duy nhất. Phải giữ nguyên A và hướng dẫn đổi mặc định. Đặt B làm mặc định rồi xóa A thành công. Thử hai yêu cầu đặt mặc định đồng thời và trường hợp đổi mặc định cùng lúc với xóa. Kiểm tra tối đa một mặc định và chặn xóa địa chỉ đang mặc định tại thời điểm xử lý.
- [ ] Checkout điền đúng địa chỉ mặc định. Chọn địa chỉ khác hoặc nhập mới mà không chọn lưu thì sổ địa chỉ và mặc định giữ nguyên. Kiểm tra tên, điện thoại, ghi chú và checkbox xác nhận.
- [ ] Thử cả CART và BUY_NOW với người nhận khác chủ tài khoản. Checkout không có ô nhập email. Đơn và thông báo dùng email tài khoản đăng nhập kể cả khi gửi thêm email khác trực tiếp qua API. Sửa email hồ sơ, địa chỉ hoặc giá sau khi đặt không làm đổi đơn cũ.
- [ ] Sửa giá/userId trên request không có tác dụng. Giá hoặc khuyến mãi đổi giữa xem và gửi phải xác nhận lại. Nhấp đúp, timeout rồi retry, hai request đồng thời cùng khóa chỉ một đơn, một lần giữ. Cùng khóa khác nội dung bị chặn.
- [ ] Hai người tranh SKU cuối, rollback giữa giao dịch, giữ quá hạn, nhả/trừ lặp, hủy trước/sau trừ, webhook lặp hoặc đến muộn. So sánh tồn vật lý, khả dụng catalog, lịch sử kho và hạn mức.
- [ ] COD chưa thu vẫn thấy đơn. Stripe chờ, thành công, lỗi, hủy, hết hạn, URL quay lại giả. Không báo thành công trước xác minh. Không ghi đè giỏ mới sau khi chờ thanh toán. Thử lại ở phút 29 và khi đã hết 30 phút tính từ lúc tạo. Thoát trang và thử lại không gia hạn. COD chờ lâu không tự hủy.
- [ ] CART + COD chỉ trừ số lượng đã mua khi tạo đơn thành công. Thử lỗi giữa giao dịch và gửi lại cùng khóa. Kiểm tra phần dư, dòng chưa chọn và badge.
- [ ] CART + Stripe giữ nguyên giỏ khi chờ, thất bại, hủy hoặc hết hạn. Mua 3, thêm 2 cùng dòng khi đang chờ, sau thanh toán thành công còn 2. Thử đóng trình duyệt, webhook lặp, xóa rồi thêm lại cùng SKU và dòng chưa chọn. Kiểm tra chỉ trừ một lần trên dòng gốc.
- [ ] Khách chưa đăng nhập, tài khoản khóa, khách A dùng ID giỏ/địa chỉ/đơn/hồ sơ của B, token demo và gọi trực tiếp API Admin đều bị chặn theo quyền.
- [ ] Khi chưa đăng nhập, thử Mua ngay ở Xem nhanh và trang chi tiết, vào /thanh-toan từ giỏ và truy cập trực tiếp. Cả hai nguồn CART và BUY_NOW phải yêu cầu đăng nhập. Gọi trực tiếp API báo giá hoặc đặt hàng khi thiếu phiên hay phiên hết hạn phải trả 401, kể cả khi gửi kèm userId. Kiểm tra không phát sinh đơn hoặc giữ tồn.
- [ ] Đăng nhập rồi đặt đơn từ từng nguồn. Kiểm tra nguoi_dung_id trùng với tài khoản trong phiên, kể cả khi khách sửa userId trong yêu cầu.
- [ ] Với đơn DA_GIAO, thử cả “Đã nhận hàng” và “Chưa nhận hàng” trên các đơn riêng. Chỉ chủ đơn đã đăng nhập thao tác được tại trang chi tiết đơn trong tài khoản. Thử liên kết /nhan-hang/:token khi chưa đăng nhập, gọi API khi phiên hết hạn hoặc bằng tài khoản khác. Các lần bị từ chối phải giữ nguyên trạng thái và không tạo báo cáo.
- [ ] Lọc và xem chi tiết đúng chủ đơn. Không cho sửa nội dung đã đặt. Thử tự hủy từng trạng thái trước bàn giao, kể cả Stripe đã thu và đơn đang đóng gói. Chặn từ DANG_GIAO trở đi, kể cả giao thất bại. Khi bàn giao và hủy đồng thời, kiểm tra kết quả cuối cùng và lịch sử, không ghi trùng.
- [ ] Thử form báo chưa nhận với mô tả có và không có minh chứng. Thử form hoàn sản phẩm với lý do và tệp minh chứng. Đối chiếu đúng tệp, đúng đơn và quyền xem. Kiểm tra thao tác mở form, gửi, theo dõi trạng thái và kết quả sau khi Admin xử lý từng loại hồ sơ.
- [ ] Kiểm tra trang khách sau khi cửa hàng phản hồi. Không tự hoàn thành khi khách chưa xác nhận. Theo đề xuất COD, thử cả hai thứ tự ghi nhận nhận hàng và thu tiền, kể cả khi còn hồ sơ chưa nhận.
- [ ] Trả toàn đơn, một phần, nhiều SKU và số lượng cụ thể. Thử trả quá số đã mua, lặp yêu cầu, đổi ý chịu phí, trả một phần không đổi trạng thái cả đơn. Kiểm tra khách nhìn thấy riêng số đã trả, đang xử lý và còn được trả theo phương án được duyệt. Không tự hoàn tiền hoặc nhập kho khi gửi yêu cầu.
- [ ] Kiểm tra giao diện mobile/desktop, focus modal, thông báo lỗi, nhãn “Đăng xuất” thay cho “Thoát phiên” và hành vi đăng xuất như trước. Rà lại các bài Playwright demo cần chuyển sang API thử.

## 9. Các quyết định đã chốt và câu hỏi cần thống nhất với nhóm

**Cập nhật theo bản trao đổi ngày 29/12/2026.** Câu 1–4 đã chốt, phạm vi Admin cập nhật theo phân công mới. Câu 5 còn mở. Câu 6–9 đã có trả lời, gồm quyết định và đề xuất cần duyệt. Câu 10 đã chốt một phần.

**Ưu tiên trước khi nối COD.** Chốt điều kiện hoàn thành và cách ghi nhận riêng việc khách nhận hàng với việc cửa hàng thu COD. [Service COD hiện tại](../backend/app/services/cod.py)

### Câu 1–4. Quyết định đã thống nhất

1. **Đã chốt — Chọn biến thể.** Dấu + trên thẻ sản phẩm, Thêm vào giỏ và Mua ngay ở Xem nhanh phải mở hộp chọn khi sản phẩm có nhiều biến thể và chờ khách chọn trước khi thực hiện. Nếu chỉ có một biến thể, thực hiện trực tiếp. Trang chi tiết dùng biến thể và số lượng khách đã chọn. Không tự chọn SKU rẻ nhất hoặc SKU mặc định cho thao tác mua.
2. **Đã chốt — Đăng nhập, xác nhận nhận hàng và phạm vi Admin** (29/12/2026).
   - Khách phải đăng nhập trước khi đặt hàng hoặc dùng Mua ngay. Không hỗ trợ đặt hàng với tư cách khách vãng lai.
   - Chủ đơn chọn “Đã nhận hàng” hoặc “Chưa nhận hàng” tại trang chi tiết đơn hàng trong tài khoản của mình. Không hỗ trợ xác nhận qua liên kết khi chưa đăng nhập.
   - Admin và quản lý có quyền tạo, xem chi tiết và cập nhật trạng thái hợp lệ. Phần quản trị do bên Admin phụ trách. Không ai được sửa nội dung đơn đã tạo.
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

- **5a.** Đơn thông thường dùng `phi_van_chuyen = 0` và không hiển thị dòng phí giao hàng. Tổng đơn bằng tiền hàng sau ưu đãi.
- **5b.** Khi cùng một SKU được hưởng ưu đãi theo biến thể, sản phẩm và toàn cửa hàng, áp dụng ưu đãi nào trước? Có cộng dồn không và làm tròn tiền giảm thế nào?
- **5c.** Hạn mức khuyến mãi được giữ hoặc trừ ở bước nào với COD và Stripe? Nếu chỉ còn đủ ưu đãi cho một phần số lượng, phần còn lại tính giá thường hay yêu cầu khách chọn lại? Khi hủy hoặc hết hạn đơn, trả lại hạn mức thế nào?

### Câu 6. COD, Stripe và tồn kho

**Đã chốt.** COD chờ xác nhận lâu chỉ cảnh báo người phụ trách, không tự hủy. Với Stripe, sau khi lỗi hoặc thoát trang, khách được thử lại trên cùng đơn trong 30 phút tính từ lúc tạo. Mỗi lần thử lại vẫn dùng hạn ban đầu.

**Đề xuất 6a–6b, cần thống nhất với Nam và nhóm trưởng.** Hai sự kiện nhận hàng và thu COD độc lập, có thể đến theo bất kỳ thứ tự nào. Nếu đang có báo chưa nhận thì tạm dừng hoàn thành để xác minh.

| Khách xác nhận nhận hàng | Cửa hàng xác nhận thu COD | Trạng thái và nhãn đề xuất khi không có báo cáo mở |
|---|---|---|
| Chưa | Chưa | DA_GIAO · Chờ khách xác nhận và chờ thu tiền |
| Có | Chưa | DA_GIAO · Chờ xác nhận thu tiền |
| Chưa | Có | DA_GIAO · Chờ khách xác nhận |
| Có | Có | HOAN_THANH · Hoàn thành |

Khi tạo COD, đề xuất kiểm tra tồn, lưu đơn `CHO_XAC_NHAN` và chi tiết giá theo SKU, giữ tồn, gọi `create_cod()` với đúng tổng tiền để tạo thanh toán `DANG_CHO`, rồi trừ phần giỏ đã mua nếu nguồn là CART. Commit một lần, lỗi ở bất kỳ bước nào thì rollback toàn bộ.

**Đề xuất 6c–6e, cần thống nhất với Nam và Ngọc.**

- Stripe bắt đầu ở `CHO_THANH_TOAN`. Nam xác minh webhook và số tiền trước khi ghi `THANH_CONG` rồi chuyển thẳng sang `CHO_XAC_NHAN`. Không dựa vào URL quay lại. Xử lý sự kiện lặp đúng một lần. Đến hạn, đối soát và đóng phiên mở trước khi chuyển đơn chưa thu sang `HET_HAN` và nhả tồn.
- Cả hai phương thức giữ tồn ngay khi tạo. Khi cửa hàng xác nhận, chuyển `DANG_GIU` thành `DA_TRU` và trừ tồn thực tế. Hủy trước khi trừ thì nhả giữ, sau khi trừ và trước bàn giao thì bù đúng lượng đã trừ. Sau bàn giao, chỉ nhập lại hàng đã nhận và kiểm tra đủ điều kiện bán.
- Chỉ tự nhả Stripe quá hạn chưa thanh toán. COD và Stripe đã thu tiếp tục giữ đến khi xác nhận hoặc hủy. Ngọc dự kiến quét mỗi phút, dùng cùng cách tính giữ hợp lệ với catalog. Nam đối soát, Nôm phối hợp cập nhật trạng thái khách thấy. Lưu UTC, hiển thị giờ Việt Nam.
- Nếu Stripe báo đã thu sau khi nhả tồn, khóa và kiểm tra lại đơn cùng tất cả SKU. Nếu chưa hủy và còn đủ hàng, giữ lại toàn bộ rồi tiếp tục. Nếu thiếu hàng hoặc đã hủy, chuyển Admin chính xét hoàn tiền. Không tự mở lại đơn đã hủy.

### Câu 7. Quyền hủy và trạng thái đơn

**Đã chốt.** Không sửa sản phẩm, SKU, số lượng, giá, ưu đãi, người nhận, địa chỉ hay phương thức thanh toán sau khi tạo. Khách tự hủy ở mọi bước trước bàn giao, kể cả đã thanh toán, đã xác nhận hoặc đang đóng gói. Từ khi giao cho vận chuyển, khách không tự hủy được nữa. Xem bảng tại mục 6. Admin và quản lý được tạo, xem chi tiết và cập nhật trạng thái hợp lệ. Phần này do bên Admin thực hiện.

**Phối hợp 7a–7d.** Ghi nhận lý do, người hủy và thời điểm theo phương án đề xuất. Với COD chưa thu, không hoàn tiền và cần duyệt cách kết thúc giao dịch đang chờ. Với Stripe chưa thu, Nam đóng phiên, kiểm tra có phát sinh thu tiền khi hủy hay không. Nếu đã thu, chuyển yêu cầu hoàn tiền sang Admin chính. Khách thấy riêng trạng thái hủy và kết quả hoàn tiền. Khi giao thất bại, đề xuất cửa hàng liên hệ để giao lại hoặc kiểm tra hàng quay về trước khi xác nhận hoàn hàng.

**Còn mở ở 7e.** Nhóm trưởng duyệt ma trận quyền xử lý trạng thái, thu COD, xác minh, nhận trả và nhập kho, nhất là quyền của Admin tạm thời trong thời hạn bổ nhiệm. Quyền phê duyệt hoàn tiền chỉ thuộc Admin chính.

### Câu 8. Xác nhận nhận hàng và báo chưa nhận

**Đã chốt.** Tại `DA_GIAO`, chủ đơn đã đăng nhập chọn **Đã nhận hàng** hoặc **Báo chưa nhận hàng** trên trang chi tiết trong tài khoản. Nếu khách chưa xác nhận, cửa hàng chủ động liên hệ. Hệ thống có thể nhắc việc và không tự hoàn thành theo thời gian.

**Đề xuất 8a–8c.** Chỉ hoàn thành khi khách đã nhận, thanh toán thành công và không còn báo chưa nhận đang mở. Khách theo dõi **Chờ tiếp nhận → Đang xác minh → Đã giải quyết / Từ chối** và kết luận. Đề xuất phản hồi trong 24 giờ. Nếu khách tìm thấy hàng, cho xác nhận để đóng báo cáo và kiểm tra lại điều kiện hoàn thành. Minh chứng tùy chọn, tối đa 4 ảnh JPG, JPEG, PNG hoặc WebP, mỗi ảnh tối đa 5 MB. Chờ duyệt cách lưu trên Cloudinary và giới hạn quyền truy cập.

### Câu 9. Trả sản phẩm, hoàn tiền và nhập kho

Xem [mục 10](#dot-4) cho bảy quyết định mới, các khác biệt với đề xuất ngày 29/12 và quy tắc kiểm nhận, tính tiền, cập nhật đơn gốc. Giữ quy tắc chỉ Admin chính phê duyệt hoàn tiền. Với COD, Admin chính đối chiếu thông tin ngân hàng riêng với khách, chuyển khoản thủ công và lưu minh chứng. Nam phụ trách nghiệp vụ này.

### Câu 10. Racket Studio và phối hợp giao diện

- **Đã chốt.** Tạm vô hiệu hóa nút “Thêm thiết kế vào giỏ” của Racket Studio. Giữ nguyên giao diện và các chức năng còn lại. Chỉ tích hợp API sau khi nhóm hoàn thiện và thống nhất database Studio.
- **Đã chốt.** Nôm chỉ tích hợp dữ liệu, API và nghiệp vụ thuộc phạm vi của mình tại checkout và trang kết quả đặt hàng. Người phụ trách UI đảm nhận thay đổi giao diện nếu cần hỗ trợ nguồn Mua ngay hoặc dữ liệu đơn hàng. Nôm trao đổi và phân công cùng người phụ trách UI theo các hạng mục phía khách ở mục 3 để tránh sửa trùng.

**Nhóm trưởng và người phụ trách UI**

- **10b.** Với các màn hình khách hàng ở mục 3, phần nào đã có người làm, phần nào cần Nôm nối dữ liệu và ai phụ trách từng thay đổi giao diện còn thiếu? Ai nhận dữ liệu CART, BUY_NOW và trạng thái thanh toán từ Nôm cho checkout và trang kết quả?
- **10c.** Ảnh trên chi tiết đơn đang lấy từ catalog. Khi đổi ảnh hoặc ngừng bán SKU, nhóm muốn giữ ảnh lúc đặt hàng hay dùng ảnh hiện tại với ảnh thay thế nếu thiếu?

**Nhóm trưởng và người phụ trách Racket Studio khi được phân công**

- **10d.** Ai phụ trách thiết kế database Racket Studio?
- **10e.** Hai thiết kế dùng cùng SKU vợt nhưng khác dây, mức căng hoặc màu quấn cán được phân biệt thế nào trong giỏ và đơn? Khi nào được gộp số lượng?
- **10f.** Linh kiện nào cần quản lý tồn riêng, giữ và trừ ở bước nào? Ai xác định phụ phí từng lựa chọn và cách lưu mức phí tại thời điểm đặt?

### Phối hợp kỹ thuật với Anh Quân và Nam

Các câu dưới đây phục vụ việc tích hợp các quyết định đã chốt ở câu 2–4.

- **Anh Quân.** API giỏ và sổ địa chỉ đã dùng `current()`. Các API đơn hàng sẽ dùng `current()` và `require()` thế nào? Frontend sẽ dùng chung cơ chế gửi cookie và làm mới phiên nào khi API trả 401? [Xác thực Backend](../backend/app/api/v1/endpoints/auth.py) · [Xác thực Frontend](../frontend/src/services/auth.ts)
- **Anh Quân và Nam.** Hai API COD hiện trả 503 do `require_actor()` chưa nối xác thực. Ai sẽ thay `require_actor()` bằng cơ chế xác thực chung và kiểm tra quyền xác nhận thu tiền theo câu 7e? [Endpoint COD](../backend/app/api/v1/endpoints/cod.py)
- **Bên xử lý giao hàng.** Thống nhất nguồn dữ liệu về số lượng khách thực nhận theo dòng. Khiếu nại giao thiếu hoặc chưa nhận xử lý độc lập với trả hàng.
- **Nam.** Những thay đổi trạng thái nào cần gửi email? Nôm bàn giao dữ liệu cho `send_order_notification()` sau khi giao dịch thành công qua cơ chế nào để tránh gửi trùng khi xử lý lại? [Dịch vụ email](../backend/app/services/email.py)

<a id="dot-4"></a>

## 10. Đợt 4 · Trả hàng của khách và xử lý tại Admin

**Triển khai trên `feature/nom-order`** · Đã tích hợp `DEV` tại `a9fefef`, kiểm thử trên MySQL riêng và áp dụng `0019_order_returns` lên Aiven ngày 31/12/2026. Xem [checklist, cách thử và các phần còn chờ tích hợp](KE_HOACH_DOT_4_TRA_HANG.md#4-bản-thử-và-kết-quả-kiểm-tra). Các nhận xét ở mục 10.2 mô tả hiện trạng trước khi triển khai tại `DEV` (`efbd8c3`).

**Mục tiêu trước 08/01/2027** · Khách gửi một hồ sơ có ảnh riêng tư, Admin xét từng dòng và kiểm nhận, khách theo dõi kết luận và kết quả hoàn tiền. Demo trên MySQL riêng. Chỉ công bố phần đã kiểm thử thực tế.

### 10.1. Phạm vi và bảy quyết định mới

Nôm chỉ phụ trách phía khách của đơn hàng thông thường. Giữ nguyên trang quản lý đơn Admin và các API quản trị đơn đã có. Riêng **trả hàng**, Nôm phụ trách cả hai giao diện, API, dữ liệu, migration, đối chiếu lượng đã nhận, lịch sử và kiểm thử. Nam sở hữu giao dịch và API kết quả hoàn tiền. Ngọc phối hợp nhập kho. Người phụ trách Studio xác nhận giá bộ vợt.

| Câu | Quyết định áp dụng cho đợt 4 |
|---|---|
| 1 · Điều kiện | Chỉ gửi ở `HOAN_THANH`. Hạn bằng thời điểm giao thành công gần nhất cộng đúng 168 giờ liên tục. Hoàn thành sau khi hết hạn thì không được trả. Không tính từ lúc hoàn thành hoặc cuối ngày. Không bổ sung xử lý đơn cũ thiếu mốc giao. |
| 2 · Phạm vi | Chỉ trả sản phẩm khách thực sự đã nhận. Giao thiếu hoặc chưa nhận thuộc khiếu nại giao hàng. Admin có quyền ghi kết quả xác minh vào DB của luồng giao hàng. Phía trả chỉ đối chiếu số lượng thực nhận, không gia hạn do xác minh. |
| 3 · Ảnh và phí | Hàng lỗi, giao sai sản phẩm đã nhận và không hài lòng đều bắt buộc có ảnh. Mỗi yêu cầu có 1–4 ảnh JPG, PNG hoặc WebP, tối đa 5 MB mỗi ảnh. Chỉ chủ hồ sơ và Admin có quyền xem. Khách tự chịu phí gửi trả. Không tính, thu hay khấu trừ phí gửi trả trên hệ thống. |
| 4 · Racket Studio | Chỉ nhận nguyên bộ tùy chỉnh, không tách vợt, dây, quấn cán. Loại phí dịch vụ và vật tư đã sử dụng khỏi tiền hoàn. Chốt cách nhận diện bộ và giá trị có thể hoàn với người phụ trách Studio. |
| 5 · Vòng đời | Mỗi đơn có tối đa một yêu cầu hiệu lực tại một thời điểm. Khách chủ động rút trước duyệt được gửi lại nếu vẫn đủ điều kiện. Admin từ chối thì không được gửi lại. Admin được duyệt, duyệt một phần hàng thường, từ chối và kiểm nhận. Lưu người xử lý, thời gian, chuyển trạng thái và kết quả từng lần. |
| 6 · Tiền | Tính trên giá trị thực trả tại thời điểm mua sau khuyến mãi và giảm giá của số lượng thực tế được chấp nhận sau kiểm nhận, áp dụng ngoại lệ Studio. Đề xuất Nam lưu giao dịch hoàn riêng liên kết đơn, thanh toán và yêu cầu trả, gồm tiền, phương thức, thời điểm, trạng thái. Nôm đọc API để hiển thị **Chờ hoàn tiền**, **Đã hoàn tiền**, **Hoàn tiền thất bại**. Chỉ xác nhận đã hoàn khi Nam xác nhận giao dịch thành công. |
| 7 · Dữ liệu | Đã đồng ý mô hình hồ sơ, dòng trả, lịch sử, ảnh. Nôm viết migration phần của mình ở giai đoạn triển khai. Kiểm thử đầy đủ trên DB riêng trước. Chỉ áp dụng Aiven khi ổn định, nhóm thống nhất và có người được giao thực hiện. |

### 10.2. Căn cứ và khác biệt phải trao đổi

Đọc cùng [README](../README.md) và [nghiệp vụ nhóm](Badmilux-nghiep-vu-don-hang.md). Phân biệt các **đề xuất** cũ với quyết định đã chốt. Không sửa tài liệu chung hoặc hành vi đơn thường trong đợt này.

| Nguồn | Đã có hoặc khác yêu cầu | Hệ quả |
|---|---|---|
| [Router](../backend/app/api/v1/router.py), [API đơn](../backend/app/api/v1/endpoints/orders.py), [schema](../backend/app/schemas/orders.py) | Đã có giỏ, địa chỉ, báo giá, tạo đơn, lịch sử, hủy, báo chưa nhận, xác nhận nhận và mua lại. Chưa thấy API hồ sơ trả. | Dùng lại dữ liệu đơn, phiên và `allowedActions`. Giữ nguyên P1–P4, chỉ kiểm thử hồi quy. |
| Mục 9a–9c của nhóm | Đề xuất cũ cho gửi ngay khi `DA_GIAO`, ảnh khi cần, cửa hàng chịu phí nếu lỗi/sai được xác minh, công thức có thể trừ phí. | Mục 9a còn liệt kê giao thiếu trong bảng lý do trả. Áp dụng câu 1–3 mới, tách giao thiếu sang khiếu nại. Mục 8c về ảnh **báo chưa nhận** là luồng khác. Các trường hợp trả hàng đều phải có ảnh. |
| [Quản lý đơn](../backend/app/services/order_management.py) · `actions`, `report_missing`, `reported_links` | Khách xác nhận hoàn thành khi `DA_GIAO` và có khoản `THANH_CONG` đúng tổng. Báo chưa nhận chỉ gửi `DELIVERY_MISSING` kèm liên kết, chống lặp ở `DA_GIAO`. Không có kết luận, dòng bị ảnh hưởng hoặc kiểm tra báo cáo mở trong `actions` như đề xuất 8a. | Lưu xác minh độc lập, không dùng trạng thái đọc thông báo. Thống nhất với bên đơn hàng nếu cần thay đổi điều kiện hoàn thành. Không tự chuyển giao thất bại. |
| Mục 7e và [xác thực](../backend/app/api/v1/endpoints/auth.py) | `staff` gồm `ADMIN`, `ADMIN_TAM_THOI` và `QUAN_LY`. Mục 7e đề xuất cả ba xử lý trả hàng. Đã xác nhận quyền xử lý trả hàng cho `ADMIN`. | Chờ nhóm xác nhận `QUAN_LY` và `ADMIN_TAM_THOI` trước khi cấp quyền, kể cả xem ảnh. Duyệt trả khác phê duyệt hoàn tiền. Mục 9c vẫn dành quyền duyệt tiền cho Admin chính. |
| Mục 9b, [chuyển trạng thái](../backend/app/services/order_management.py), [kho](../backend/app/services/order_stock.py), [luồng UI cũ](../frontend/src/pages/orderFlow.ts) | Đã chốt trả đủ chuyển `HOAN_HANG`. UI cũ có đường từ Đã giao/Hoàn thành, nhưng backend chỉ nhận từ `GIAO_THAT_BAI` khi đủ hàng bán lại được và xử lý toàn bộ thành phần. | Tách trạng thái hồ sơ. Trả một phần giữ đơn gốc. Khi kiểm nhận thành công toàn bộ đơn, dịch vụ trả hàng ghi `HOAN_THANH → HOAN_HANG`. Không mở thao tác chuyển tay trong quản lý đơn thông thường hoặc gọi `adjust_stock` để nhập cả đơn. |
| [Model](../backend/app/models/shop.py), [0011](../backend/alembic/versions/0011_admin_workflows.py), [0017](../backend/alembic/versions/0017_merge_chat_and_payments.py) | Chưa thấy bốn bảng trả hay hồ sơ xác minh. `0017_merge_chat_and_payments` gộp `0016_chat_inbox` với [payment_method_drafts](../backend/alembic/versions/payment_method_drafts.py) chỉ thêm phương thức dự kiến ở nhánh thanh toán. `ck_thanh_toan_flow` buộc `so_tien_hoan = so_tien` khi `DA_HOAN_TIEN`, các trạng thái khác để trống số tiền hoàn. | Không ghi hoàn một phần lên khoản thu hoặc bỏ CHECK. [Stripe](../backend/app/services/stripe_orders.py) có xử lý thanh toán, chưa thấy hợp đồng hoàn theo hồ sơ. Chốt với Nam. Mục 9d và README vẫn giới hạn triển khai DB chung. |
| [Tạo đơn thường](../backend/app/services/orders.py), [chi tiết đơn](../backend/app/services/order_management.py) | Đơn thường ghi `tien_giam=0`, `phi_van_chuyen=0`. `purchased_item` dùng `so_luong_duoc_giam or so_luong` khi tính giảm. Schema có thể biểu diễn chỉ một phần số lượng được giảm. | Không lấy tổng hiển thị làm quy tắc chia ưu đãi. Đối soát số thực thu, nhất là khi số được giảm bằng 0 mà mức giảm khác 0. |
| [0013](../backend/alembic/versions/0013_racket_options.py), [0014](../backend/alembic/versions/0014_studio_fees.py), [API Studio](../backend/app/api/v1/endpoints/studio.py), [phí](../backend/app/services/studio.py) | 0013 thay khóa SKU bằng cấu hình. `don_gia` đã gồm vật tư và công. Đơn Studio mới miễn phí giao hàng ở mọi mức giá. | Dùng ID dòng đơn và cấu hình lúc mua. Giữ nguyên dữ liệu đơn cũ. Không cộng phí giao đi vào giá sản phẩm hoặc trừ vật tư hai lần. |
| [Kiểm thử đơn](../backend/tests/test_orders.py), [Playwright](../frontend/tests/order-history.spec.ts) | Đã có ca báo chưa nhận đồng thời, xác nhận sau thu tiền, giao thất bại và nhập kho, lọc, hủy và mua lại. Chưa thấy kiểm thử vòng đời trả hàng riêng. | Giữ các ca cũ, bổ sung mục 10.7. Chưa chạy kiểm thử ứng dụng khi lập kế hoạch. |

### 10.3. Điều kiện, kiểm nhận và tính tiền hoàn

1. **Hạn cố định.** Giao thành công lần cuối lúc 10 giờ ngày 01/01 thì hết hạn lúc 10 giờ ngày 08/01. Hoàn thành lúc 11 giờ ngày 08/01 không được trả. Đề xuất kiểm tra `now < deliveredAt + 168h`, tức chỉ nhận trước mốc hết hạn. Không tự hoàn thành đơn để kịp hạn.
2. **Khiếu nại giao hàng độc lập.** Mua 3, khách chỉ nhận 2 thì tối đa 2 được chọn nếu đủ điều kiện. Phần thiếu đi theo luồng khiếu nại, không tạo hồ sơ trả, nhập kho hay đề nghị hoàn qua luồng trả. Kết luận ở giờ 175 không mở lại hạn. Kết luận trước hạn cũng không tự chứng minh khách đã nhận sản phẩm.
3. **Rút và gửi lại.** Khách rút khi còn `CHO_DUYET` có thể gửi yêu cầu mới trong hạn gốc. Giữ lịch sử và ảnh của lần rút. Từ chối của Admin là kết thúc, kể cả khi khách đổi lý do. Không tạo hai yêu cầu song song.
4. **Giá lúc mua.** Dùng số thực trả trên đơn sau ưu đãi, tuyệt đối không dùng giá bán hiện tại. Áp dụng ngoại lệ Studio. Nếu xác định được giá thực trả của từng sản phẩm trả thì dùng trực tiếp.

#### Đã chốt · Bình quân trong cùng dòng khi không xác định được món hưởng ưu đãi

[Chi tiết đơn](../backend/app/models/shop.py) lưu `don_gia`, `so_luong`, `so_luong_duoc_giam` và `giam_gia_moi_sp`. Các trường này cho biết tổng giảm của dòng nhưng không chỉ ra đơn vị cụ thể nào được giảm khi các sản phẩm giống nhau. Chỉ dùng bình quân khi không nhận diện được đơn vị hưởng ưu đãi và đã đối chiếu đủ dữ liệu. Không chia chung giữa các dòng, SKU hay cấu hình Studio.

- Gọi `Q` là số lượng mua, `q` là lượng thực tế được chấp nhận sau kiểm nhận. Khi chỉ có ưu đãi theo dòng, giá trị thực trả của dòng là `T = don_gia × Q − giam_gia_moi_sp × so_luong_duoc_giam`. Nếu có ưu đãi cấp đơn, phải xác nhận phần phân bổ cho dòng trước khi chốt `T`. Không trừ lại ưu đãi đã tính.
- Tính `T × q / Q` cho hàng thường khi cần bình quân. Đề xuất làm tròn một lần đến đồng gần nhất, từ nửa đồng làm tròn lên. Khi hoàn đủ dòng, tổng phải đúng `T`. Với Studio, loại phí dịch vụ và vật tư đã dùng theo mục 10.1.
- **Ví dụ** · Mua 3 món giá 100.000 đồng/món, chỉ 1 món giảm 30.000 đồng. Dòng thực trả 270.000 đồng. Nếu không biết món nào được giảm, hoàn 90.000 đồng cho 1 món, 180.000 đồng cho 2 món hoặc 270.000 đồng cho cả 3.
- **Giới hạn tiền hoàn** · Tổng đã hoàn thành công, khoản đang chờ xử lý và khoản đề nghị mới không được vượt số thực trả. Đối chiếu theo dòng và theo đơn, không tính trùng cùng mã giao dịch khi thử lại. Nôm kiểm tra trước khi bàn giao. Phối hợp với Nam để kiểm tra lại trong giao dịch khi ghi nhận khoản hoàn, tránh hai yêu cầu đồng thời vượt trần.
- Nếu thiếu dữ liệu giá, số tiền không khớp hoặc chưa rõ phân bổ ưu đãi cấp đơn, dừng bàn giao tiền và đối soát với Ngọc, Nam. Không tự gán giá.

#### Kiểm nhận và trạng thái đơn gốc

Khi chốt kiểm nhận, bắt buộc ghi lý do cho phần không được chấp nhận ở từng dòng, kể cả hàng gửi về thiếu. Ví dụ duyệt 3, nhận 2 và chỉ chấp nhận 1 thì chỉ tính hoàn cho 1. Ghi lý do cho cả 1 món thiếu và 1 món bị loại. Số có thể nhập kho bán lại được ghi riêng.

| Kết quả trả hàng | Trạng thái đơn gốc |
|---|---|
| Đã kiểm nhận và chấp nhận đủ số lượng của mọi dòng trên đơn gốc | `HOAN_HANG` |
| Chỉ chấp nhận một phần đơn, kể cả khi đã nhận đủ mọi món trong yêu cầu trả một phần | `HOAN_THANH` |
| Admin từ chối hoặc không chấp nhận món nào | `HOAN_THANH` |
| Khách rút trước duyệt | `HOAN_THANH` |

Khi chuyển sang `HOAN_HANG`, ghi lịch sử đơn đúng một lần trong cùng giao dịch với kết quả kiểm nhận. Trạng thái hoàn tiền do Nam cung cấp độc lập. Khoản hoàn đang chờ hoặc thất bại không đảo trạng thái trả hàng, không nhập kho lại.

**Các điểm phối hợp khác** · Chốt với nhóm nguồn số lượng khách đã nhận, điều kiện nhận lại hàng và minh chứng khi nhiều lý do chung bốn ảnh. Chờ nhóm xác nhận quyền xử lý trả hàng của `QUAN_LY` và `ADMIN_TAM_THOI`. Phối hợp với Anh Quân về phân quyền, với Ngọc lịch sử kho, với Studio dấu hiệu vật tư đã dùng, với Nam thời điểm bàn giao và kết quả hoàn.

### 10.4. Database và sơ đồ trạng thái đề xuất

Bốn nhóm dữ liệu đã được đồng ý. Tên bảng, cột, khóa và trạng thái dưới đây là thiết kế dự kiến. Dùng PK `id`, FK cùng kiểu với bảng đích, thời gian UTC, tiền nguyên VND. Hiển thị giờ Việt Nam. Kiểm tra lại Alembic head trước khi viết revision mới, không sửa revision của thành viên khác.

| Bảng | Quan hệ, dữ liệu và ràng buộc |
|---|---|
| `yeu_cau_tra_hang` | FK `don_hang_id → don_hang.id` không duy nhất toàn bảng, FK người gửi → `nguoi_dung.id`, mã hồ sơ duy nhất, trạng thái, thời điểm giao và hạn tại lúc gửi, ngày gửi/cập nhật, `version`, khóa gửi duy nhất theo đơn và dấu vết nội dung. Index trạng thái/ngày gửi. Mỗi lần gửi mới sau rút có ID riêng, liên kết lần trước. Giữ nguyên hồ sơ cũ. |
| `chi_tiet_tra_hang` | FK hồ sơ và `chi_tiet_don_hang.id`, duy nhất theo cặp. Lý do, mô tả, lượng yêu cầu/duyệt/thực nhận/chấp nhận/nhập lại, kết luận, lý do bắt buộc cho phần không chấp nhận, cơ sở giá, ưu đãi, khoản loại trừ, tiền đề nghị. Lượng yêu cầu dương, số khác không âm khi đã ghi. Kiểm tra dòng thuộc cùng đơn. |
| `lich_su_tra_hang` | FK hồ sơ, dòng nếu có và người thao tác. Trước/sau, hành động, UTC, kết quả theo dòng, lý do công khai, ghi chú nội bộ riêng, khóa thao tác duy nhất trong hồ sơ. Chỉ ghi thêm. |
| `minh_chung_tra_hang` | FK hồ sơ, người tải, liên kết dòng nếu cần. Mã đối tượng riêng tư duy nhất, MIME đã kiểm tra, kích thước, thời điểm. Không lưu URL công khai. |

**Một yêu cầu hiệu lực** · Đề xuất cột sinh trả về `don_hang_id` khi hồ sơ đang chờ duyệt, đã duyệt toàn bộ/một phần, chờ nhận hoặc đang kiểm nhận, còn lại trả `NULL`. Đặt UNIQUE trên cột này. Khóa đơn và kiểm tra lịch sử ở backend. Chỉ mở gửi lại sau `DA_RUT`, không suy quyền từ việc không còn hồ sơ hoạt động.

**Nguồn giao hàng độc lập** · Phía giao hàng lưu khiếu nại và kết quả xác minh. Module trả chỉ đọc lượng khách thực nhận và phần còn tranh chấp theo ID dòng. Phân biệt với số lượng cửa hàng nhận lại khi kiểm hàng. Không thêm bảng khiếu nại vào migration trả hàng.

```text
HOAN_THANH + còn hạn + đã nhận hàng + đủ điều kiện gửi
  → CHO_DUYET ── khách rút trước duyệt → DA_RUT
       │                                  └─ kiểm tra lại điều kiện → CHO_DUYET (hồ sơ mới)
       ├── Admin từ chối toàn bộ → TU_CHOI (không gửi lại)
       └── DUYET_TOAN_BO hoặc DUYET_MOT_PHAN
             → CHO_NHAN_HANG → DANG_KIEM_NHAN → DA_KIEM_NHAN
                   ├─ Chấp nhận đủ toàn bộ đơn gốc → đơn chuyển HOAN_HANG
                   └─ Các trường hợp khác → đơn giữ HOAN_THANH

Tiền do Nam cấp   Chờ hoàn tiền → Đã hoàn tiền hoặc Hoàn tiền thất bại
```

- **Tại mỗi lần gửi, kể cả sau rút**, backend lấy lần chuyển thực sự sang `DA_GIAO` gần nhất từ `lich_su_trang_thai.ngay_thay_doi`, bỏ sự kiện cùng trạng thái. Kiểm tra chủ đơn, trạng thái, thời gian máy chủ, hồ sơ hiệu lực, lịch sử rút/từ chối, ảnh và số lượng khách thực nhận. Không dùng thời gian mở form để giữ hạn.
- **Kiểm tra hàng đã nhận** theo dòng tại backend. Không vượt lượng đã mua và đã nhận đủ căn cứ, loại phần đang tranh chấp mà không trừ hai lần. Từ chối lý do giao thiếu/chưa nhận kể cả khi gọi thẳng API. Không suy ra đã nhận đủ chỉ từ `HOAN_THANH` hoặc thông báo đã đọc.
- **Chống ghi lặp** khóa đơn, hồ sơ và dòng liên quan theo thứ tự thống nhất. Kiểm tra `version` trước thao tác mới. Cùng khóa và nội dung đã thành công trả lại kết quả cũ kể cả khi mất phản hồi. Khác nội dung hoặc phiên bản cũ trả 409. Gửi mới sau rút dùng khóa mới. Phát lại khóa cũ chỉ trả hồ sơ cũ. Rút và duyệt đồng thời chỉ một bên thắng.
- **Kiểm nhận hàng vật lý** phân biệt lượng duyệt ≤ yêu cầu ≤ lượng đủ điều kiện, lượng nhập lại ≤ chấp nhận ≤ cả thực nhận và lượng duyệt. Bắt buộc ghi lý do cho từng phần không chấp nhận. Nếu không chấp nhận dòng nào, lưu kết luận và không đề nghị hoàn. Duyệt một phần không tách bộ Studio. Không cộng hàng hỏng hoặc vật tư đã dùng vào kho bán được.
- **Kho và tiền** ghi kiểm nhận, lịch sử và biến động kho theo SKU bán lại được đúng một lần trong giao dịch với Ngọc. Dùng khóa theo hồ sơ/dòng/thành phần. Sau commit bàn giao cho Nam mã hồ sơ, mã đơn, giao dịch thu, số lượng thực tế được chấp nhận theo dòng và tiền đề nghị đã đối chiếu. Tổng hoàn không vượt thực thu. Không lấy giá catalog hiện tại, không gửi lặp khi thử lại và không nhập kho lần hai. Nếu chưa có kết quả từ Nam, ghi rõ chưa có dữ liệu.

### 10.5. Backend, phân quyền và ảnh

Đề xuất module `returns` dưới `backend/app/{api/v1/endpoints,schemas,services,repositories}`, đăng ký trong [router](../backend/app/api/v1/router.py). Dùng cookie phiên, kiểm tra Origin khi ghi, JSON camelCase, tiền tố `/api/v1`. Dùng lại [repository đơn](../backend/app/repositories/orders.py). Tên API sau cần thống nhất trước triển khai.

| Quyền | API đề xuất | Xử lý chính |
|---|---|---|
| Chủ đơn | `GET /orders/{id}/return-eligibility` | Trả `expiresAt`, `allowedActions`, `version`, `returnId` nếu có, từng `orderItemId`, số khách đã nhận, số được chọn, quyền gửi lại sau rút và lý do. Đề xuất đưa tóm tắt vào danh sách đơn để tránh gọi từng thẻ. |
| Chủ đơn | `POST /orders/{id}/returns` | JSON gồm `received: true`, `requestKey`, `version`, `items[{orderItemId,quantity,reason,note}]` và `images` chứa ảnh Base64. Dùng cho cả lần đầu và gửi mới sau rút. Kiểm tra lại toàn bộ điều kiện, không nhận giá hay người duyệt từ client. Trả mã hồ sơ và lịch sử ban đầu. |
| Chủ hồ sơ | `GET /returns/{id}`, `POST /returns/{id}/withdraw` | Trả dòng, lịch sử công khai, kết luận, quyền rút và tiến độ hoàn tiền. Chỉ rút khi chờ duyệt. Sau rút tải lại điều kiện và giữ quyền xem hồ sơ cũ. |
| Admin được phép | `GET /admin/returns`, `GET /admin/returns/{id}` | Phân trang, lọc mã đơn/hồ sơ, trạng thái, ngày, xem dòng, ảnh, lịch sử nội bộ và kết quả từ Nam. |
| Admin được phép | `POST /admin/returns/{id}/decision`, `POST /admin/returns/{id}/inspection` | Gửi phiên bản, khóa thao tác, lượng và lý do từng dòng. Server suy ra kết quả chung, từ chối bước sai, kiểm tra số lượng và tính nguyên bộ. Trả 422 nếu thiếu lý do cho phần bị từ chối hoặc nhận thiếu. Khi chốt kiểm nhận, đối chiếu toàn bộ dòng của đơn gốc trước khi cập nhật trạng thái. |
| Chủ hồ sơ hoặc Admin được phép | `GET /returns/{id}/evidence/{imageId}` | Kiểm tra quan hệ tệp–hồ sơ–người xem mỗi lần đọc. Chặn truy cập chéo. |
| Nam cung cấp, Nôm đọc | Đề xuất `GET /returns/{id}/refund-status` hoặc dữ liệu tương đương qua API của Nam | Thống nhất mã giao dịch, liên kết, tiền, phương thức, thời gian, trạng thái và quyền đọc. Không cung cấp thao tác chuyển tiền ở màn hình trả hàng. |

**Ảnh riêng tư** · Chọn và xem trước → backend kiểm tra phiên, hạn, số tệp, dung lượng khi đọc, định dạng thực và khả năng giải mã → bỏ metadata nhạy cảm → lưu vùng riêng tư bằng tên ngẫu nhiên → kiểm tra lại điều kiện khi ghi và gắn tham chiếu cùng hồ sơ. Dọn tệp tạm khi lỗi hoặc trùng. Phục vụ qua API có kiểm tra quyền và cấm cache dùng chung. [Upload catalog](../backend/app/services/catalog_images.py) trả `secure_url`, chưa đủ để bảo vệ ảnh. Không đưa URL vào thông báo hoặc log.

**Lỗi và quyền** · 401 thiếu phiên, 403 thiếu quyền, 404 tài nguyên không tồn tại hoặc của khách khác, 409 xung đột trạng thái/hạn/số lượng, 413 quá dung lượng, 422 dữ liệu sai. Chưa cấp quyền xử lý trả hàng cho `QUAN_LY` và `ADMIN_TAM_THOI` khi chưa có xác nhận. Không dùng toàn bộ nhóm `staff` làm điều kiện duy nhất. Kiểm tra quyền còn hiệu lực ở mọi API kể cả tải ảnh. Khi 409, tải lại điều kiện và yêu cầu người dùng kiểm tra. Ẩn ghi chú nội bộ và dữ liệu ngân hàng khỏi phản hồi khách.

### 10.6. Frontend cần chỉnh và bổ sung

| Khu vực | Giao diện và tiêu chí |
|---|---|
| Sửa danh sách và chi tiết đơn khách | [CustomerOrders](../frontend/src/pages/CustomerOrders.tsx), [OrderActions](../frontend/src/pages/OrderActions.tsx), [CSS](../frontend/src/pages/CustomerOrders.css) và [dịch vụ đơn](../frontend/src/services/orders.ts). Hiện **Yêu cầu trả hàng** khi đủ điều kiện, hạn và lý do bị chặn, **Theo dõi trả hàng** khi có hồ sơ và **Gửi lại yêu cầu** sau khi rút nếu còn đủ điều kiện. Giữ Mua lại, xác nhận nhận hàng và báo chưa nhận. |
| Thêm form khách | `/tai-khoan/don-hang/:id/tra-hang`. Chọn toàn bộ phần hợp lệ hoặc từng dòng, số lượng, lý do, ghi chú và ảnh. Chỉ cho chọn lượng đã nhận và ba lý do tại mục 10.1. Hiện giới hạn số lượng, bộ Studio, khoản loại trừ, phí khách tự trả và cảnh báo chỉ một yêu cầu đang hiệu lực. Cho xem lại, xóa ảnh trước khi gửi và giữ dữ liệu khi lỗi. |
| Thêm theo dõi khách | `/tai-khoan/tra-hang/:id`. Tiến trình, ảnh, kết luận từng dòng, lý do từ chối, rút trước duyệt có xác nhận, trạng thái tiền riêng. Xem lại từng lần rút và gửi mới. Chỉ dẫn báo thiếu/chưa nhận ở luồng giao hàng riêng. |
| Thêm trang Admin riêng | `/admin/tra-hang` có tìm kiếm, bộ lọc, phân trang và danh sách yêu cầu trả. `/admin/tra-hang/:id` hiển thị sản phẩm, ảnh riêng tư, lịch sử, xét duyệt theo dòng, từ chối có lý do, kiểm nhận bắt buộc giải thích phần không chấp nhận, lượng nhập kho và trạng thái tiền chỉ đọc. Không xử lý khiếu nại giao hàng tại đây. |
| Điều hướng và tích hợp | Đăng ký route riêng trong [AppRoutes](../frontend/src/routes/AppRoutes.tsx), thêm mục có phân quyền ở [AdminLayout](../frontend/src/layouts/AdminLayout.tsx), tách `services/returns.ts`. Giữ nguyên `/admin/don-hang` và [AdminCommerce](../frontend/src/pages/AdminCommerce.tsx). Cả hai phía có trạng thái tải, rỗng, lỗi, hết phiên và chống nhấn lặp. |

### 10.7. Lịch ưu tiên và kiểm thử nghiệm thu

Lịch đề xuất để hoàn tất luồng thiết yếu trên DB riêng vào **07/01/2027**. Ưu tiên xác nhận hai vai trò còn mở và hợp đồng tích hợp. Ghi rõ phần bị chặn nếu chưa đủ quyết định. Không dùng áp lực báo cáo để tự áp dụng migration lên Aiven.

| Thời gian | Công việc của Nôm | Điều kiện qua bước |
|---|---|---|
| 01–02/01 · Database | Chốt nguồn số lượng thực nhận và khóa duy nhất cho hồ sơ hiệu lực, thiết kế bốn bảng, migration và dữ liệu thử riêng cho đơn thường, Studio, ưu đãi. | Kiểm tra nâng cấp DB trống và DB mẫu có đơn cũ, ràng buộc và phương án khôi phục trên MySQL riêng. |
| 03–04/01 · Backend | Điều kiện, đối chiếu lượng đã nhận, upload riêng tư, gửi/rút/gửi lại/theo dõi, duyệt từng dòng, kiểm nhận, phối hợp kho và đọc API Nam. | Chạy được luồng gửi → duyệt một phần → kiểm nhận → xem kết quả. Gọi thẳng API không vượt quyền hay ghi trùng. |
| 05–06/01 · Frontend | Nối danh sách, chi tiết, form và tiến trình khách. Nối danh sách, xét duyệt, kiểm nhận Admin. | Hai tài khoản thấy cùng kết quả sau tải lại, đúng quyền. Nếu API Nam chưa sẵn sàng, chỉ giả lập trong kiểm thử và ghi rõ giới hạn khi báo cáo. |
| 07/01 · Kiểm thử | Chạy pytest trên [Compose kiểm thử](../compose.cart-test.yml), Playwright trên [môi trường riêng](../compose.cart-local.yml), build frontend, sửa lỗi chặn demo. | Ghi phiên bản, ca đạt/chưa đạt, phần giả lập và vấn đề tồn. Ưu tiên luồng chính, quyền và tính đúng tiền/kho trước cải tiến bộ lọc hay thông báo phụ. |

| Nhóm ca cần bổ sung | Kết quả mong đợi |
|---|---|
| Thời gian | Chặn `DA_GIAO` dù mới giao. Thử nhiều mốc giao, 167 giờ 59 phút 59 giây, đúng 168 giờ và sau 1 giây, hoàn thành muộn, mở form trước hạn nhưng gửi sau hạn. Chặn yêu cầu trả của đơn hoàn thành muộn và gửi lại quá hạn. Kiểm tra đúng mốc theo quy ước biên ở 10.3. |
| Khiếu nại độc lập | Mua 3 nhận 2 chỉ được chọn tối đa 2. Chưa nhận cả đơn, khai giao thiếu hoặc gửi vượt lượng thực nhận qua API đều bị chặn. Xác minh trước/sau hạn không kéo dài hạn, không tự tạo hồ sơ, tăng kho hoặc đề nghị hoàn. |
| Lượt gửi và lịch sử | Hai tab gửi hai khóa chỉ có một yêu cầu hiệu lực. Rút rồi gửi mới trong hạn thành công, còn nguyên lịch sử cũ. Phát lại khóa cũ không tạo mới. Thử rút đồng thời với duyệt, hai Admin cùng xử lý, gửi sau từ chối và đổi lý do để gửi lại. Chặn thao tác sai và lưu đủ người, thời điểm, kết quả. |
| Quyền và ảnh | Khác chủ, phiên hết hạn, vai trò bị thu hồi, đổi ID ảnh, URL trực tiếp. Với từng lý do thử 0/1/4/5 ảnh, đúng 5 MB và vượt 1 byte, sai loại, tệp giả hoặc hỏng, lỗi lưu giữa chừng. Không rò ảnh hay để hồ sơ dở dang. |
| Dòng và kho | Chặn dòng khác đơn, trùng ID, số âm, 0, phân số, vượt mua/duyệt. Thử duyệt đủ, một phần, từ chối, nhận thiếu, hàng hỏng. Nhận và chấp nhận 2 nhưng chỉ 1 bán được thì kho tăng 1. Thử lại hoặc rollback không tăng trùng. |
| Studio và tiền | Hai bộ cùng SKU khác cấu hình, đơn hỗn hợp, tách dây, trừ công/vật tư đúng một lần. Đổi giá catalog không thay đổi giá hoàn. Thử nhận diện đúng món được giảm, bình quân 90.000 đồng theo ví dụ mục 10.3, số lẻ, tổng giảm không khớp và vượt thực thu. Chờ, thất bại, thành công, API Nam mất kết nối hoặc trả lặp không làm sai kho hay báo thành công sớm. |
| Kiểm nhận và trạng thái | Duyệt 3, nhận 2, chấp nhận 1 thì chỉ đề nghị hoàn 1. Thiếu lý do cho phần còn lại phải bị chặn. Trả đủ một dòng trong đơn nhiều dòng vẫn giữ `HOAN_THANH`. Trả đủ cả đơn chuyển `HOAN_HANG` đúng một lần kể cả khi tiền còn chờ hoặc hoàn thất bại. Từ chối hoặc rút giữ `HOAN_THANH`. |
| Quyền và giới hạn tiền | Kiểm tra hai vai trò chưa được cấp quyền bằng API trực tiếp. Chỉ `ADMIN` chính phê duyệt tiền. Thử khoản hoàn sát trần, vượt 1 đồng, hai thao tác đồng thời và phát lại giao dịch. Không vượt tiền thực trả. |
| Giao diện và hồi quy | Khách và Admin trên điện thoại/máy tính, tải lại, điều hướng trực tiếp, lỗi mạng. Kiểm tra giỏ, sổ địa chỉ, tạo đơn, hủy, mua lại, báo chưa nhận, xác nhận, giao thất bại và trang quản lý đơn cũ. |

**Kịch bản báo cáo** · Khách gửi trả hai dòng có ảnh → Admin duyệt một phần và ghi lý do → kiểm nhận, đối chiếu số nhập lại → khách xem lịch sử và trạng thái tiền từ Nam. Dùng hồ sơ thử khác để trình bày rút rồi gửi lại, từ chối và giới hạn theo số lượng khách đã nhận. Không tạo giao dịch thật để trình diễn.
