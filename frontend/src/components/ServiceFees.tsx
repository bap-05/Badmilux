import { useEffect, useState } from 'react'
import { api } from '../services/api'
import { money } from '../utils/format'

export type Rates = { fee: number; gripFee: number }
export function useRates(revision = 0) {
  const [rates, setRates] = useState<Rates | null>()
  useEffect(() => {
    const ctl = new AbortController()
    api
      .get<Rates>('/studio/defaults', { signal: ctl.signal })
      .then((r) => {
        if (!ctl.signal.aborted) setRates(r.data)
      })
      .catch(() => {
        if (!ctl.signal.aborted) setRates(null)
      })
    return () => ctl.abort()
  }, [revision])
  return { rates, setRates }
}
export function Fee({ amount }: { amount: number }) {
  return amount === 0 ? (
    <strong style={{ color: '#138256' }}>Miễn phí</strong>
  ) : (
    <span>{money(amount)}</span>
  )
}
export function ServiceFees({ fee, gripFee }: { fee?: number | null; gripFee?: number | null }) {
  return (
    <small style={{ display: 'block' }}>
      {fee != null && (
        <>
          Công căng dây <Fee amount={fee} />
        </>
      )}
      {fee != null && gripFee != null && ' · '}
      {gripFee != null && (
        <>
          Công quấn cán <Fee amount={gripFee} />
        </>
      )}
    </small>
  )
}
