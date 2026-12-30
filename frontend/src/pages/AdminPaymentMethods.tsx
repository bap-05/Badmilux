import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { Button, Input, Modal } from '../components/ui'
import { api } from '../services/api'
import { Banknote, CreditCard, Plus } from 'lucide-react'
import { usePaymentMethods, usePublishStripe } from '../services/paymentMethods'
export function PaymentMethods({ canManage }: { canManage: boolean }) {
  const [open, setOpen] = useState(false)
  const cache = useQueryClient()
  const path = '/admin/payment-methods/drafts'
  const config = { withCredentials: true }
  const drafts = useQuery({ queryKey: [path], queryFn: async ({ signal }) =>
    (await api.get<{ code: string; name: string }[]>(path, { ...config, signal })).data })
  const add = useMutation({
    mutationFn: (body: { name: string; code: string }) => api.post(path, body, config),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: [path] })
      setOpen(false)
    },
  })
  const methods = usePaymentMethods()
  const publish = usePublishStripe()
  const card = methods.data?.stripe
  return (
    <section className="pay-workspace">
      <section className="admin-panel pay-list">
        <header className="panel-heading">
          <h2>Phương thức thanh toán</h2>
          {canManage && <Button onClick={() => { add.reset(); setOpen(true) }}>
            <Plus size={16} /> Thêm phương thức
          </Button>}
        </header>
        <div>
          <strong>
            <Banknote />
            Thanh toán khi nhận hàng (COD)
          </strong>
          <span>Luôn bật</span>
        </div>
        <div>
          <strong>
            <CreditCard />
            Thẻ ngân hàng · Stripe
          </strong>
          <span data-muted={!card}>{methods.isError ? 'Chưa tải được' : card === undefined ? 'Đang tải…' : card ? 'Đã công bố' : 'Tạm dừng'}</span>
          {canManage && (
            <button disabled={methods.isError || card === undefined || publish.isPending} onClick={() => publish.mutate(!card)}>{card ? 'Tạm dừng' : 'Bật lại'}</button>
          )}
        </div>
        {drafts.data?.map(item => <div key={item.code}>
          <strong><CreditCard />{item.name} · {item.code}</strong><span data-muted>Chờ tích hợp</span>
        </div>)}
        {drafts.isError && <p role="alert">Không tải được phương thức chờ tích hợp. <button onClick={() => drafts.refetch()}>Thử lại</button></p>}
        {methods.isError && <p role="alert">Không tải được cấu hình thanh toán. <button onClick={() => methods.refetch()}>Thử lại</button></p>}
        {publish.isError && <p role="alert">Không thể cập nhật Stripe. Vui lòng kiểm tra quyền quản trị và thử lại.</p>}
      </section>
      <Modal open={open} title="Thêm phương thức thanh toán" onClose={() => { if (!add.isPending) setOpen(false) }}>
        <form className="stack-form" onSubmit={event => {
          event.preventDefault()
          if (add.isPending) return
          const data = new FormData(event.currentTarget)
          add.mutate({ name: String(data.get('name')).trim(), code: String(data.get('code')).trim().toUpperCase() })
        }}>
          <Input name="name" label="Tên phương thức" placeholder="Ví dụ: Ví MoMo" required maxLength={100} />
          <Input name="code" label="Mã phương thức" placeholder="MOMO" required pattern="[A-Za-z][A-Za-z0-9_]{1,19}" title="2–20 ký tự, bắt đầu bằng chữ cái, có thể dùng chữ, số và dấu gạch dưới." maxLength={20} />
          <p>Phương thức mới sẽ ở trạng thái chờ tích hợp cổng thanh toán.</p>
          {add.isError && <p role="alert">{isAxiosError(add.error) && add.error.response?.status === 409
            ? 'Mã phương thức đã tồn tại.' : 'Không thể thêm phương thức. Vui lòng kiểm tra dữ liệu và thử lại.'}</p>}
          <Button type="submit" disabled={add.isPending}>{add.isPending ? 'Đang lưu…' : 'Lưu phương thức'}</Button>
        </form>
      </Modal>
    </section>
  )
}
