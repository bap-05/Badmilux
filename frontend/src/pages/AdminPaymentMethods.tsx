import { Banknote, CreditCard } from 'lucide-react'
import { useAdminData } from './adminData'
export const cardSetting = 'badmilux-payment-card-published'
export function PaymentMethods({ canManage }: { canManage: boolean }) {
  const [card, publish] = useAdminData(cardSetting, true)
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
            <button onClick={() => publish(!card)}>{card ? 'Tạm dừng' : 'Bật lại'}</button>
          )}
        </div>
      </section>
    </section>
  )
}
