# Badmilux – Nghiệp vụ đơn hàng, thanh toán và kho

**Bản trao đổi ngày 29/12/2026 · Phạm vi câu 6–9 · Mốc báo cáo 08/01/2027**

Tài liệu dành cho nhóm phát triển và trợ lý lập trình. Mục **Đã chốt** ghi lại quyết định của nhóm trưởng. Các mục **Đề xuất** là phương án để nhóm rà soát, chưa phải yêu cầu đã duyệt hay mô tả tính năng đang chạy.

## Đã chốt

| Mục | Quyết định |
|---|---|
| Sửa đơn | Admin và quản lý được tạo đơn, xem chi tiết và cập nhật trạng thái hợp lệ. Không sửa nội dung đơn sau khi tạo. |
| Chờ xác nhận COD | Không tự hủy khi cửa hàng xử lý chậm. Chỉ cảnh báo người phụ trách. |
| Xác nhận nhận hàng | Không tự hoàn thành theo thời gian. Nếu khách chưa xác nhận, cửa hàng chủ động liên hệ. |
| Hủy đơn | Khách tự hủy được ở mọi bước trước khi bàn giao cho vận chuyển. Từ khi bắt đầu giao trở đi, khách không tự hủy được nữa. |
| Stripe | Cho phép thử lại trên cùng đơn trong 30 phút kể từ lúc tạo đơn. |
| Trả hàng | Cho phép trả toàn đơn hoặc từng sản phẩm, từng biến thể và số lượng cụ thể. |
| Đổi ý | Khách được trả hàng khi đổi ý và chịu phí vận chuyển trả hàng. |
| Hoàn tiền | Chỉ Admin chính được phê duyệt. COD hoàn bằng chuyển khoản thủ công, trao đổi riêng với khách và lưu minh chứng. |
| Database | Chưa cho phép thay đổi cấu trúc MySQL Aiven. Mọi thay đổi schema và migration cần trình nhóm trưởng duyệt trước. |

## 6. Thu COD, thanh toán Stripe và giữ tồn

### 6a. Khách xác nhận trước khi cửa hàng thu COD

**Đề xuất cho nhóm trưởng và Nam.** Lưu riêng hai sự kiện khách xác nhận đã nhận hàng và cửa hàng xác nhận đã thu COD. Cho phép hai sự kiện đến theo bất kỳ thứ tự nào. Khi có báo chưa nhận đang mở, tạm dừng hoàn thành để xác minh.

| Khách đã nhận | Đã thu COD | Trạng thái đơn | Nội dung hiển thị |
|---|---|---|---|
| Chưa | Chưa | `DA_GIAO` | Chờ khách xác nhận và chờ thu tiền |
| Có | Chưa | `DA_GIAO` | Chờ xác nhận thu tiền |
| Chưa | Có | `DA_GIAO` | Chờ khách xác nhận |
| Có | Có | `HOAN_THANH` | Hoàn thành |

Các nhãn chờ là thông tin bổ sung trên giao diện. Nếu hai bên ghi nhận khác nhau, Admin hoặc quản lý đối chiếu với khách và đơn vị vận chuyển. Không suy ra đã thu tiền chỉ vì khách bấm “Đã nhận hàng”.

### 6b. Tạo đơn COD

**Đề xuất cho Nam và Nôm.** Dùng cùng một giao dịch MySQL cho toàn bộ các bước sau.

1. Kiểm tra tồn khả dụng và tạo đơn `CHO_XAC_NHAN`.
2. Lưu chi tiết đơn theo SKU, số lượng, đơn giá và ưu đãi lúc mua.
3. Giữ tồn từng SKU ở trạng thái `DANG_GIU`.
4. Gọi `create_cod()` để tạo thanh toán `DANG_CHO` đúng tổng tiền đơn.
5. Trừ đúng số lượng đã mua khỏi giỏ, giữ lại các mặt hàng khác.
6. Commit một lần. Nếu bất kỳ bước nào lỗi, rollback toàn bộ, kể cả thay đổi giỏ và kho.

### 6c. Thanh toán Stripe

**Đã chốt** thời hạn 30 phút cho cùng một đơn. Thử lại sau khi thanh toán lỗi hoặc thoát trang không làm mới thời hạn.

**Đề xuất cho Nam và Nôm**

- Tạo đơn ở `CHO_THANH_TOAN`. Khi webhook Stripe đã được xác thực và số tiền khớp, cập nhật thanh toán thành `THANH_CONG` và đơn thành `CHO_XAC_NHAN`. Bỏ qua bước trung gian `DA_THANH_TOAN`.
- Hết 30 phút, kiểm tra kết quả và đóng phiên còn mở trước khi kết luận chưa thu tiền. Đơn chưa thanh toán chuyển `HET_HAN` và nhả tồn.
- Không lấy việc khách quay về trang thành công làm bằng chứng đã thu tiền. Xử lý webhook lặp đúng một lần.
- Nếu thông báo thành công đến muộn sau khi đã nhả tồn, áp dụng mục 6e.

### 6d. Thời điểm giữ, trừ và bù tồn

**Đề xuất cho Ngọc, Nam và Nôm**

| Sự kiện | COD | Stripe |
|---|---|---|
| Tạo đơn | Giữ tồn ngay | Giữ tồn ngay |
| Chờ xử lý | Giữ đến khi xác nhận hoặc hủy | Giữ tối đa 30 phút khi chưa thanh toán. Đã trả tiền thì tiếp tục giữ đến khi xác nhận hoặc hủy |
| Cửa hàng xác nhận đơn | Chuyển `DANG_GIU` sang `DA_TRU`, trừ tồn thực tế | Tương tự COD, sau khi đã thanh toán |
| Hủy trước khi trừ | Chuyển `DANG_GIU` sang `DA_NHA` | Nhả tồn và xử lý khoản đã thu nếu có |
| Hủy sau khi trừ, trước bàn giao | Bù lại đúng số lượng đã trừ | Bù tồn và chuyển khoản đã thu sang quy trình hoàn tiền |
| Đã giao cho vận chuyển | Chỉ nhập lại sau khi nhận và kiểm tra hàng về | Tương tự COD |

**Tồn khả dụng = Tồn thực tế − Số lượng đang giữ hợp lệ.**

Ví dụ kho có 10 cây vợt, khách mua 3. Khi giữ hàng, tồn thực tế vẫn là 10 và còn bán được 7. Khi xác nhận đơn, tồn thực tế còn 7, lượng giữ về 0 và vẫn bán được 7. Nếu sau đó hủy trước bàn giao, kho trở lại 10.

Ngọc phụ trách nghiệp vụ kho. Nôm gọi nghiệp vụ kho khi chuyển trạng thái đơn. Nam đồng bộ kết quả thanh toán. Khóa và kiểm tra trạng thái trước khi ghi để tránh trừ, nhả hoặc bù tồn hai lần.

### 6e. Quét hết hạn và xử lý Stripe báo muộn

**Đề xuất** Ngọc phụ trách tác vụ kho chạy mỗi phút, Nam đối chiếu Stripe và Nôm đồng bộ trạng thái đơn. Lưu thời gian theo UTC, hiển thị theo giờ Việt Nam.

- Catalog và tác vụ quét phải dùng chung quy tắc tính lượt giữ hợp lệ. Không tiếp tục trừ những lượt giữ thực sự đã hết hạn khỏi tồn khả dụng.
- Chỉ tự nhả khi đơn Stripe hết hạn và chưa thanh toán. Không tự nhả COD hoặc Stripe đã thanh toán vì cửa hàng chưa xác nhận.
- Nếu Stripe báo đã thu sau khi nhả tồn, kiểm tra lại trạng thái đơn và tồn từng SKU trong giao dịch. Nếu đơn chưa bị hủy và còn đủ hàng, giữ lại toàn bộ rồi tiếp tục xử lý. Nếu thiếu hàng hoặc đơn đã bị hủy, báo Admin chính phê duyệt hoàn tiền. Không tự mở lại đơn khách đã hủy.

## 7. Quyền sửa, hủy và chuyển trạng thái

### 7a. Quyền của khách và cửa hàng

**Đã chốt.** Không cho sửa sản phẩm, biến thể, số lượng, giá, ưu đãi, thông tin người nhận, địa chỉ hay phương thức thanh toán sau khi tạo đơn. Nếu sai thông tin, hủy và đặt lại khi còn đủ điều kiện. Backend cũng phải kiểm tra quyền và trạng thái.

| Trạng thái đơn | Khách tự hủy |
|---|---|
| `CHO_THANH_TOAN`, `CHO_XAC_NHAN`, `DA_THANH_TOAN` nếu có | Được |
| `DA_XAC_NHAN`, `DANG_DONG_GOI` | Được, không cần chờ cửa hàng duyệt |
| `DANG_GIAO`, `GIAO_THAT_BAI` | Không, liên hệ cửa hàng |
| `DA_GIAO`, `HOAN_THANH` | Không, dùng quy trình báo chưa nhận hoặc trả hàng |
| `DA_HUY`, `HET_HAN`, `HOAN_HANG` | Không |

**Đề xuất** ghi lý do, người thực hiện và thời điểm hủy. Kiểm tra lại trạng thái ngay khi ghi để tránh khách hủy đồng thời với lúc cửa hàng bàn giao.

Luồng giao hàng thông thường sau khi đơn đủ điều kiện xử lý:

```text
CHO_XAC_NHAN → DA_XAC_NHAN → DANG_DONG_GOI → DANG_GIAO → DA_GIAO → HOAN_THANH
```

### 7b–7c. Hủy đơn có thanh toán

- **COD chưa thu tiền** — Kết thúc khoản `DANG_CHO`, không hoàn tiền. Trạng thái thanh toán tương ứng còn cần nhóm duyệt vì schema hiện tại chưa có `DA_HUY` cho khoản thanh toán.
- **Stripe chưa thu tiền** — Nam đóng phiên cũ, đối chiếu kết quả và xử lý nếu tiền vừa được thu trong lúc hủy.
- **Stripe đã thu tiền** — Khách vẫn được hủy trước bàn giao. Tạo yêu cầu hoàn tiền để Admin chính phê duyệt. Nam thực hiện hoàn qua Stripe và đối chiếu kết quả.
- **Cả hai phương thức** — Xử lý tồn theo mục 6d. Tách việc hủy đơn khỏi việc xác nhận đã hoàn tiền.

### 7d. Giao thất bại

**Đề xuất** Admin hoặc quản lý liên hệ khách và bên vận chuyển. Nếu thống nhất giao lại, chuyển từ `GIAO_THAT_BAI` về `DANG_GIAO`. Nếu hàng quay về cửa hàng, kiểm tra thực tế trước khi ghi nhận `HOAN_HANG` và nhập lại số lượng đủ điều kiện bán.

### 7e. Phân quyền đề xuất

Quyền sửa nội dung và phê duyệt hoàn tiền đã chốt. Các quyền vận hành còn lại cần nhóm xác nhận. Admin tạm thời chỉ có quyền trong thời hạn được bổ nhiệm.

| Thao tác | ADMIN | ADMIN_TAM_THOI | QUAN_LY |
|---|:---:|:---:|:---:|
| Xem, tạo đơn | Có | Có | Có |
| Sửa nội dung đơn | Không | Không | Không |
| Chuyển trạng thái hợp lệ, hủy trước bàn giao | Có | Có | Có |
| Xác nhận đã thu COD | Có | Có | Có |
| Xác minh báo chưa nhận | Có | Có | Có |
| Tiếp nhận, duyệt trả hàng, kiểm tra và nhập kho | Có | Có | Có |
| Phê duyệt hoàn tiền | Có | Không | Không |
| Xác nhận đã chuyển khoản hoàn COD | Có | Không | Không |

## 8. Xác nhận nhận hàng và báo chưa nhận

### 8a. Không tự hoàn thành

**Đã chốt.** Khi đơn ở `DA_GIAO`, khách có thể bấm **Đã nhận hàng** hoặc **Báo chưa nhận hàng**. Nếu khách chưa xác nhận, Admin hoặc quản lý chủ động liên hệ. Hệ thống có thể nhắc việc nhưng không tự hoàn thành sau một số ngày.

**Đề xuất** chỉ hoàn thành khi khách đã xác nhận, khoản thanh toán thành công và không còn báo chưa nhận đang mở. COD áp dụng mục 6a.

### 8b. Tiếp nhận và xử lý báo cáo

**Đề xuất** Admin hoặc quản lý phản hồi trong 24 giờ. Khách theo dõi các bước **Chờ tiếp nhận → Đang xác minh → Đã giải quyết / Từ chối**. Cửa hàng ghi kết luận và lưu lịch sử. Nếu khách đã tìm thấy hàng, cho phép khách xác nhận nhận hàng để đóng báo cáo và kiểm tra lại điều kiện hoàn thành.

### 8c. Minh chứng

**Đề xuất** minh chứng báo chưa nhận là tùy chọn. Hỗ trợ tối đa 4 ảnh JPG, JPEG, PNG hoặc WebP, mỗi ảnh tối đa 5 MB. Lưu ảnh trên Cloudinary, giới hạn quyền truy cập và lưu tham chiếu khi có cấu trúc phù hợp.

## 9. Trả sản phẩm, hoàn tiền và nhập kho

### 9a. Phạm vi và phí vận chuyển

**Đã chốt.** Khách được trả toàn đơn hoặc một phần theo SKU và số lượng. Khách đổi ý được trả hàng và tự chịu phí vận chuyển trả hàng.

**Đề xuất** thời hạn 7 ngày kể từ `DA_GIAO`, kể cả khi đơn chưa chuyển `HOAN_THANH`. Nhóm cần duyệt thời hạn, điều kiện hàng còn nguyên vẹn và cách xử lý khi khách báo chưa nhận.

| Lý do | Phương án xử lý đề xuất |
|---|---|
| Sai sản phẩm, sai biến thể, hàng lỗi hoặc hư hỏng | Yêu cầu minh chứng, cửa hàng chịu phí nếu xác minh đúng |
| Giao thiếu | Đối chiếu số lượng, xử lý phần thiếu, không nhập kho phần chưa giao |
| Đổi ý, không còn nhu cầu | Khách chịu phí trả hàng, cửa hàng kiểm tra tình trạng khi nhận |

### 9b. Trả từng phần và nhập kho

**Đề xuất**

1. Khách chọn dòng sản phẩm, SKU, số lượng, lý do và minh chứng nếu cần.
2. Admin hoặc quản lý duyệt hoặc từ chối có lý do.
3. Cửa hàng nhận hàng, kiểm tra và ghi riêng số lượng chấp nhận trả và số lượng có thể bán lại.
4. Chỉ nhập kho số lượng đủ điều kiện bán. Ghi lịch sử kho cho từng lần nhập.
5. Chuyển yêu cầu hoàn tiền cho Admin chính phê duyệt.

Nếu trả toàn bộ, chuyển đơn sang `HOAN_HANG` khi cửa hàng xác nhận nhận lại hàng. Nếu trả một phần, giữ trạng thái đơn gốc và hiển thị số lượng đã trả, đang xử lý, còn được trả trên từng dòng. Không cho tổng số đã trả và đang yêu cầu vượt quá số đã mua.

Ví dụ khách mua 3 cây Astrox 100 ZZ, 2 cây Thruster Ryuga II và 5 bộ dây Exbolt 65. Khách có thể trả 1 cây Astrox và 2 bộ dây, giữ nguyên các mặt hàng còn lại.

### 9c. Hoàn tiền

**Đã chốt.** Chỉ Admin chính phê duyệt hoàn tiền. Với COD, Admin chính liên hệ riêng với khách để đối chiếu thông tin ngân hàng, chuyển khoản thủ công, lưu minh chứng và xác nhận đã hoàn. Không công khai thông tin ngân hàng trong ghi chú chung.

**Đề xuất cho Nam** hoàn Stripe về phương thức thanh toán ban đầu qua API Stripe. Chỉ ghi nhận thành công sau khi đối chiếu kết quả. Mỗi lần hoàn có mã tham chiếu riêng để tránh hoàn trùng.

**Cách tính đề xuất**

```text
Tiền hoàn = Tổng [(Đơn giá lúc mua − Ưu đãi trên mỗi sản phẩm) × Số lượng được duyệt trả]
            − Phí khách phải chịu chưa thanh toán riêng
```

Dùng giá và ưu đãi tại thời điểm mua. Không trừ phí vận chuyển hai lần nếu khách đã tự trả cho đơn vị vận chuyển. Tổng các lần hoàn không vượt quá số tiền thực thu.

Ví dụ vợt giá 4.000.000 đồng, giảm 20%, khách mua 3 cây và trả 1 cây. Số tiền hoàn trước phí là **3.200.000 đồng**.

### 9d. Những điểm phải rà soát trước khi sửa database

**Đã chốt. Chưa thay đổi schema hoặc chạy migration trên Aiven.** Nhóm cần trình phương án lưu trữ và được duyệt trước khi triển khai các phần còn thiếu.

| Hạng mục | Việc cần làm rõ |
|---|---|
| Khách xác nhận nhận hàng | Cách lưu thời điểm xác nhận độc lập với việc thu COD |
| COD bị hủy | Cách kết thúc thanh toán đang chờ khi chưa có trạng thái hủy riêng |
| Giữ tồn | Cách biểu diễn thời hạn với COD và Stripe đã trả tiền vì `het_han_luc` đang bắt buộc có giá trị |
| Báo chưa nhận và trả hàng | Hồ sơ yêu cầu, minh chứng, lịch sử xử lý và người kết luận |
| Trả một phần | Lưu từng dòng, SKU, số lượng trả, số lượng nhập lại và tình trạng hàng |
| Hoàn một phần | `ck_thanh_toan_flow` hiện yêu cầu số tiền hoàn bằng toàn bộ số đã thu. Cần đề xuất cách lưu từng lần hoàn và kiểm soát tổng tiền |

**Điểm cần đặc biệt lưu ý khi lập trình.** Yêu cầu trả và hoàn tiền một phần đã được chốt về nghiệp vụ, nhưng ràng buộc hiện tại chưa hỗ trợ đầy đủ. Không ghi hoàn một phần thành hoàn toàn bộ, không tự bỏ ràng buộc và không tự tạo bảng để xử lý tạm.

## Danh sách cần nhóm xác nhận tiếp

- Nam và Nôm xác nhận phạm vi transaction tạo COD, cách đóng phiên Stripe và xử lý webhook muộn.
- Ngọc, Nam và Nôm thống nhất người chạy tác vụ quét, thời hạn giữ tồn và cách tránh cộng hoặc trừ kho lặp.
- Nhóm trưởng duyệt ma trận quyền vận hành, quy tắc hoàn thành COD, thời hạn trả hàng, thời hạn phản hồi, giới hạn minh chứng và cách tính phí.
- Nôm phối hợp với người phụ trách lưu tệp để đề xuất thay đổi dữ liệu. Chờ duyệt trước khi thực thi.
