# Badmilux — Elevate Your Game

Giao diện thương mại điện tử cầu lông bằng React, TypeScript, Vite, Tailwind CSS, React Router, Lucide React, Framer Motion và Zustand. Dự án phát triển tiếp từ frontend hiện có; không cần backend để chạy bản trình diễn.

## Chạy trên Windows

```powershell
Set-Location frontend
npm ci
npm run dev
```

Chạy các lệnh trên từ thư mục gốc dự án. Mở địa chỉ Vite hiển thị, mặc định `http://localhost:5173`. Trang quản trị tại `http://localhost:5173/admin`. Phân quyền hiện chỉ mô phỏng trên trình duyệt, chưa có xác thực bảo mật từ máy chủ.

```powershell
npm run build
npm run preview
npm run lint
npm run test:e2e
```

Kiểm thử Playwright sử dụng Google Chrome đã cài trên máy qua `channel: 'chrome'`. Nếu dùng Chromium do Playwright quản lý, bỏ cấu hình `channel` và chạy `npx playwright install chromium`. `npm run test:e2e` tự khởi động Vite nếu chưa có server tại cổng 5173.

## Những gì có thể trình diễn

- Trang chủ: hero chiến dịch, mega menu, tìm kiếm, danh mục Bento, sản phẩm nổi bật, bộ sưu tập lối chơi, tư vấn chọn vợt, Racket Studio và thương hiệu.
- Danh mục: lọc danh mục, thương hiệu, ngân sách, lối chơi; tìm kiếm không phân biệt dấu; sắp xếp; phân trang; trạng thái không có kết quả.
- Sản phẩm: xem nhanh, chi tiết, biến thể, số lượng, yêu thích, thêm giỏ hàng và so sánh tối đa 3 sản phẩm bằng bảng/radar mẫu.
- Giỏ hàng: thay số lượng, xóa sản phẩm, khôi phục sau reload; mã mẫu `COURT10` giảm 10%, tối đa 300.000 ₫.
- Checkout: biểu mẫu địa chỉ, lựa chọn phương thức thanh toán mẫu, xác nhận demo, màn hình thành công và lịch sử/chi tiết đơn trên thiết bị.
- Tài khoản: đăng nhập/đăng ký mô phỏng, kiểm tra biểu mẫu, OTP cố định `123456`, quên mật khẩu demo, sửa hồ sơ và thêm/sửa/xóa địa chỉ.
- Tư vấn: 5 bước về trình độ, lối chơi, cổ tay, hình thức thi đấu, ngân sách. Lọc theo ngân sách rồi chấm điểm sản phẩm mẫu theo những câu trả lời còn lại.
- Racket Studio: chọn vợt, dây, màu dây, mức căng, màu cán; SVG xem trước và tổng tiền cập nhật theo lựa chọn; đưa cấu hình vào giỏ.
- Liên hệ: chính sách mẫu, biểu mẫu và xác nhận mô phỏng. Trợ lý chat trả lời theo kịch bản cục bộ.
- Admin: dashboard và biểu đồ với 2 khoảng thời gian mẫu, đơn hàng, khách hàng, sản phẩm bán chạy và cảnh báo tồn kho. Các mục người dùng, danh mục, thương hiệu, sản phẩm, biến thể, đơn hàng, thanh toán, khuyến mãi có thêm/sửa/xóa, tìm kiếm, phân trang. Hội thoại có trả lời và đổi trạng thái cục bộ.

## Ranh giới mô phỏng

Không gọi API, không xác thực, không gửi OTP/email, không tạo đơn thật và không thu tiền. Không nhập dữ liệu cá nhân hoặc mật khẩu thật trong bản demo. Mật khẩu biểu mẫu không được lưu. Các con số doanh thu, thông số, giá và lượt bán đều là mẫu và được ghi nhãn trên giao diện.

Dữ liệu cửa hàng lưu trong `badmilux-demo-v1` của LocalStorage. Dữ liệu quản trị có khóa riêng `badmilux-admin-*`; các bảng quản trị độc lập với danh mục trình diễn phía khách hàng. Xóa dữ liệu website của localhost trong trình duyệt để đặt lại demo. Khi lưu trữ quản trị bị chặn, dữ liệu tiếp tục hoạt động trong bộ nhớ của phiên.

File Axios `src/services/api.ts` còn lại từ giai đoạn khởi tạo không được import trong giao diện Badmilux; không có yêu cầu kết nối backend.

## Tổ chức source

| Thư mục/file | Vai trò |
| --- | --- |
| `src/styles/tokens.css` | Bảng màu Athletic Luxury và font tokens |
| `src/styles.css` | Design system, bố cục, responsive và reduced motion |
| `src/components/ui.tsx` | Button, Input, Select, Badge, Modal, Drawer, Tabs, Breadcrumb, Pagination, DataTable, Skeleton, EmptyState, Toast, Dropdown, Reveal |
| `src/components/ProductArt.tsx` | Minh họa SVG vợt, giày, áo, dây, túi, quấn cán và quả cầu |
| `src/components/ProductCard.tsx`, `CategoryCard.tsx` | Thẻ sản phẩm và danh mục tái sử dụng |
| `src/layouts/` | Header/footer cửa hàng, drawer/modal và bố cục quản trị |
| `src/pages/` | Các màn hình khách hàng, trải nghiệm và quản trị |
| `src/mocks/` | Catalog, khảo sát, số liệu admin, hội thoại mẫu |
| `src/stores/shop.ts` | State cửa hàng và LocalStorage |
| `src/hooks/useLocalData.ts` | State quản trị lưu cục bộ |
| `src/routes/AppRoutes.tsx` | Định tuyến và tải riêng giao diện admin |
| `src/utils/format.ts` | Định dạng VND và ngày tháng |
| `tests/storefront.spec.ts` | Kiểm thử luồng trình duyệt và responsive |

## Tài nguyên hình ảnh

Banner sử dụng năm ảnh nhân vật tạo bằng công cụ tạo ảnh tích hợp: `src/assets/athlete-green-cutout.png`, `athlete-cream.png`, `athlete-sage.png`, `athlete-olive.png` và `athlete-ivory.png`. Prompt: “Một vận động viên cầu lông toàn thân nhìn về máy ảnh góc cao, trang phục thể thao xanh rừng, xanh olive hoặc kem, cầm vợt, phong cách ảnh biên tập cao cấp, nền trong suốt, không chữ và không logo.” Vòng xoay mô phỏng chiều sâu bằng ảnh 2D; có thể kéo, vuốt, chọn nhân vật hoặc dùng nút mũi tên. Logo và các hình dụng cụ là SVG tự tạo cho bản trình diễn. Tên hãng chỉ xuất hiện dưới dạng chữ. Minh họa không thể hiện chính xác thiết kế thương mại của từng model. Trước khi đưa cửa hàng vào hoạt động cần bổ sung ảnh sản phẩm đã được cấp phép, thông số đã xác minh, nội dung chính sách và thông tin liên hệ chính thức.

Ảnh chiến dịch `src/assets/racket-editorial.png` được tạo bằng công cụ tạo ảnh tích hợp. Prompt: “Hai cây vợt cầu lông không thương hiệu, màu xanh rừng và olive, đặt chéo cùng quả cầu trên nền sân xanh tối; ánh sáng studio, ảnh sản phẩm biên tập cao cấp, không chữ hoặc logo.” Ảnh chỉ minh họa không đại diện một mẫu sản phẩm cụ thể; hình thẻ sản phẩm vẫn là SVG mô phỏng.

Font Be Vietnam Pro và Inter được tải từ Google Fonts; nếu không có mạng, giao diện dùng sans-serif của hệ thống. Không có ảnh sản phẩm phụ thuộc URL bên ngoài.

## Quyền truy cập và đối chiếu yêu cầu đồ án

Giao diện đăng nhập/đăng ký ở `src/pages/AuthPage.tsx`; hợp đồng tích hợp nằm tại `src/services/auth.ts` (`AuthService`). Khi có Backend, thay adapter này bằng các lời gọi xác thực theo hợp đồng máy chủ, xử lý phiên và phân quyền thực tế. Adapter trong `src/mocks/auth.ts` chỉ dùng khi chạy Vite ở chế độ phát triển; bản build hiện trả lỗi dịch vụ chưa sẵn sàng và không giả lập đăng nhập thành công. Trong môi trường phát triển, tài khoản kiểm thử là `minhanh` hoặc `admin` với mật khẩu `Badmilux123`, mã OTP `123456`; dữ liệu này không phải xác thực thật. Giao diện và dữ liệu còn lại vẫn sử dụng trạng thái cục bộ và cần kết nối dịch vụ tương ứng trước khi vận hành.

Frontend mô phỏng; không có Backend, API, database, OAuth, Mailtrap hoặc Stripe thật. Phân quyền trên trình duyệt chỉ phục vụ trình diễn, không phải cơ chế bảo mật máy chủ. Đăng nhập demo bằng `minhanh` (khách hàng) hoặc `admin` (quản trị), mật khẩu công khai `Badmilux123`. Tài khoản đăng ký mới dùng email đã đăng ký và cùng mật khẩu demo này; mật khẩu người dùng nhập khi đăng ký không được lưu. Google/Facebook tạo phiên khách hàng mẫu riêng, không kết nối nhà cung cấp.

| Chức năng | Khách vãng lai | Khách hàng đăng nhập | Quản trị |
| --- | --- | --- | --- |
| Xem, tìm kiếm, lọc, so sánh, tư vấn, thử phối vợt | Có | Có | Có |
| Yêu thích trên thiết bị | Có; chỉ là tiện ích local, không có bảng trong ERD | Có | Có |
| Giỏ hàng, thanh toán, thông tin cá nhân, địa chỉ, đơn hàng | Chuyển đến đăng nhập | Dữ liệu của tài khoản đang dùng | Dữ liệu của tài khoản đang dùng |
| Gửi tin nhắn trợ lý mẫu | Yêu cầu đăng nhập | Có | Có |
| Các trang quản trị và CRUD mẫu | Chuyển đến đăng nhập | Không có quyền | Có |

Ràng buộc dựa trên ERD: `gio_hang.nguoi_dung_id`, `dia_chi.nguoi_dung_id`, `don_hang.nguoi_dung_id`, `hoi_thoai.khach_hang_id` và `tin_nhan.nguoi_gui_id` gắn với người dùng; khách vãng lai không tạo các dữ liệu đó. Vai trò được mô phỏng theo `nguoi_dung.vai_tro_id`. Giỏ hàng, địa chỉ, hồ sơ và đơn hàng được tách theo mã tài khoản; đăng xuất xóa dữ liệu khỏi phiên đang hiển thị, đăng nhập lại khôi phục dữ liệu tài khoản trên thiết bị. Lịch sử chat hiện chỉ tồn tại trong phiên giao diện, chưa ánh xạ lưu trữ đầy đủ các bảng hội thoại/tin nhắn. Dữ liệu quản trị là bộ mock riêng, chưa đồng bộ nghiệp vụ với đơn hàng khách hàng.

OTP demo cần được tạo từ đăng ký/quên mật khẩu, hết hạn sau 5 phút, tối đa 5 lần thử, bị xóa sau khi dùng. Có xem trước email mẫu và gửi lại mã; không gửi email thật. Khôi phục mật khẩu chỉ là mô phỏng với mật khẩu demo chung. Stripe demo có thành công/từ chối/hủy; chỉ trường hợp thành công mới tạo đơn mẫu và làm trống giỏ. Không nhập hay lưu thông tin thẻ.

Phiên bản dữ liệu local được nâng lên 2: dữ liệu demo phiên bản cũ được đặt lại để không gán hồ sơ/đơn hàng không có chủ sở hữu cho khách. Khi triển khai Backend cần kiểm tra vai trò, chủ sở hữu, trạng thái tài khoản, biến thể/tồn kho, tổng tiền và trạng thái giao dịch tại máy chủ; cần tích hợp OAuth, email và webhook thanh toán thật theo yêu cầu đồ án. ERD không bị thay đổi.

## Kiểm tra responsive

Các mốc kiểm tra: 375, 768, 1024, 1440 và 1920 px. Menu/bộ lọc mobile dùng drawer; bảng quản trị cuộn trong vùng bảng. Modal có giữ focus, Escape để đóng và khôi phục focus. Các nút icon có nhãn, biểu mẫu có label, trạng thái thông báo dùng live region. `prefers-reduced-motion` tắt chuyển động trang trí và hiển thị nội dung Reveal ngay.

Ảnh kiểm tra nằm trong `qa/` sau khi chạy kiểm thử; báo cáo HTML trong `playwright-report/`. Các thư mục này đã được bỏ qua trong Git.
