# Thanh toán COD

## Quy tắc

- Chỉ chủ đơn hàng được tạo thanh toán COD khi đơn ở trạng thái `CHO_XAC_NHAN`. Số tiền và tiền tệ lấy từ đơn hàng, không nhận số tiền từ client.
- Thanh toán COD mới có trạng thái `DANG_CHO`. Lặp lại yêu cầu tạo trả về bản ghi đang hoạt động; không tạo thêm thanh toán.
- Nhân viên quản trị chỉ xác nhận thu tiền khi đơn hàng đã `DA_GIAO`. Khi đó thanh toán chuyển `THANH_CONG` và lưu `ngay_thanh_toan`. Xác nhận lại trả kết quả cũ.
- Từ chối khi có thanh toán đang hoạt động khác, số tiền/tiền tệ không khớp, đơn không đủ điều kiện hoặc người yêu cầu không sở hữu đơn.
- Service khóa hàng đơn hàng trước khi đọc/ghi thanh toán; các luồng Stripe, hủy đơn và chỉnh sửa số tiền phải cùng tuân thủ thứ tự khóa này. SQLite không hỗ trợ kiểm chứng khóa `FOR UPDATE`; cần kiểm thử đồng thời trên MySQL trước khi triển khai.

## API và tích hợp

- `POST /api/v1/payments/orders/{order_id}/cod`: chủ tài khoản tạo thanh toán COD.
- `POST /api/v1/payments/orders/{order_id}/cod/confirm`: quản trị xác nhận đã thu tiền.
- Các endpoint hiện trả HTTP 503 vì `require_actor` cố ý từ chối khi chưa tích hợp xác thực. Không đưa ID hay vai trò từ client vào dependency này. Thành viên làm xác thực cần thay bằng dependency xác minh phiên và vai trò trên server.
- API tạo COD yêu cầu đơn đã ở `CHO_XAC_NHAN`. Cần thống nhất với thành viên làm đơn hàng để tạo đơn và thanh toán trong cùng giao dịch nếu yêu cầu kinh doanh cần tính nguyên tử; không coi đơn đã giao là đã thu tiền cho tới khi xác nhận COD.
- Không gọi hai endpoint này từ frontend hoặc công bố là thanh toán hoạt động thật trước khi nối xác thực, đơn hàng và kiểm thử MySQL. Việc hủy, hoàn tiền, đối soát vận chuyển và email chưa thuộc triển khai này.

## Kiểm thử

Từ thư mục `backend`:

```powershell
.\.venv\Scripts\python.exe -m pytest tests\test_cod.py -q
```

Kiểm thử dùng SQLite và dữ liệu đơn hàng tạm thời; không ghi vào cơ sở dữ liệu của dự án.
