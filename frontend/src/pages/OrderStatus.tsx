import { labelStatus } from './orderFlow'
import './OrderStatus.css'

export function OrderStatus({ status }: { status: string }) {
  return (
    <span className="badge order-status" data-order-status={status}>
      {labelStatus(status)}
    </span>
  )
}
