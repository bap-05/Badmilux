import { useEffect, useState } from 'react'
import { addressApiEnabled, addressError, listAddresses } from '../services/addresses'
import type { Address } from '../types/shop'
import { useShop } from './shop'

type Result = { owner: string; items: Address[]; error: string }

export function useAddressBook() {
  const userId = useShop((s) => s.userId)
  const demo = useShop((s) => s.addresses)
  const [result, setResult] = useState<Result>()
  const [version, setVersion] = useState(0)
  const reload = () => {
    setResult(undefined)
    setVersion((n) => n + 1)
  }

  useEffect(() => {
    if (!addressApiEnabled || !userId) return
    const controller = new AbortController()
    listAddresses(controller.signal).then(
      (items) => {
        if (!controller.signal.aborted) setResult({ owner: userId, items, error: '' })
      },
      (err) => {
        if (!controller.signal.aborted)
          setResult({ owner: userId, items: [], error: addressError(err) })
      },
    )
    return () => controller.abort()
  }, [userId, version])

  const current = result?.owner === userId ? result : undefined
  return {
    addresses: addressApiEnabled ? (current?.items ?? []) : demo,
    loading: addressApiEnabled && !current,
    error: current?.error ?? '',
    reload,
  }
}
