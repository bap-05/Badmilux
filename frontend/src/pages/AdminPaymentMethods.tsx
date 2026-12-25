import { Banknote, CreditCard, Wallet, Plus } from 'lucide-react'
import { useState } from 'react'
import { useAdminData } from './adminData'
export const cardSetting = 'badmilux-payment-card-published'
export function PaymentMethods({ canManage }: { canManage: boolean }) {
  const [card, publish] = useAdminData(cardSetting, true)
  const [stored, save] = useAdminData<(string | { name: string; confirmed: boolean })[]>(
    'badmilux-payment-requests',
    [],
  )
  const requests = stored.map((item) =>
    typeof item === 'string' ? { name: item, confirmed: false } : item,
  )
  const [name, setName] = useState(''),
    [message, setMessage] = useState('')
  return (
    <section className="pay-workspace">
      <section className="admin-panel pay-list">
        <h2>Phương thức thanh toán</h2>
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
          <span data-muted={!card}>{card ? 'Đã công bố' : 'Tạm dừng'}</span>
          {canManage && (
            <button onClick={() => publish(!card)}>{card ? 'Tạm dừng' : 'Công bố lại'}</button>
          )}
        </div>
      </section>
      {canManage && (
        <form
          className="admin-panel pay-propose"
          onSubmit={(e) => {
            e.preventDefault()
            const value = name.trim()
            if (
              !value ||
              [
                'cod',
                'stripe',
                'card',
                'thanh toán khi nhận hàng',
                'thẻ ngân hàng',
                ...requests.map((item) => item.name),
              ].some((n) => n.toLowerCase() === value.toLowerCase())
            )
              return setMessage('Nhập tên phương thức mới, chưa có trong danh sách.')
            if (save([...requests, value])) {
              setName('')
              setMessage('Đã lưu bản nháp.')
            }
          }}
        >
          <h2>Đề xuất phương thức mới</h2>
          <label>
            {' '}
            Tên phương thức
            <input
              required
              maxLength={80}
              placeholder="Ví dụ: MoMo"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <button>
            <Plus size={16} />
            Lưu bản nháp
          </button>
          {message && <p role="status">{message}</p>}
        </form>
      )}
      <section className="admin-panel pay-drafts">
        <h2>
          Đề xuất phương thức <small>({requests.length})</small>
        </h2>
        {requests.length === 0 && <p>Chưa có đề xuất.</p>}
        {requests.map((item) => (
          <div className="proposal-row" key={item.name}>
            <strong>
              <Wallet size={18} />
              {item.name}
            </strong>
            <span>{item.confirmed ? 'Đã xác nhận · Chờ dev tích hợp' : 'Bản nháp'}</span>
            {canManage && !item.confirmed && (
              <div>
                <button onClick={() => save(requests.filter((r) => r.name !== item.name))}>
                  Xóa nháp
                </button>
                <button
                  className="confirm-proposal"
                  onClick={() =>
                    save(
                      requests.map((r) => (r.name === item.name ? { ...r, confirmed: true } : r)),
                    )
                  }
                >
                  Xác nhận đề xuất
                </button>
              </div>
            )}
          </div>
        ))}
      </section>
    </section>
  )
}
