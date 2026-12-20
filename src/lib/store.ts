import { useCallback, useEffect, useRef, useState } from 'react'
import { enrich, messageOf, type Catalog, type Ledger, type RecordRow, type ShopData } from './model'

class ApiError extends Error {
  status: number
  constructor(message: string, status: number) { super(message); this.status = status }
}
export async function request<T>(path: string, options?: RequestInit): Promise<T> {
  try {
    const response = await fetch('/api/' + path, { cache: 'no-store', ...options })
    const result = await response.json()
    if (!response.ok) throw new ApiError(result.error || 'تعذّر تنفيذ العملية.', response.status)
    return result as T
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new Error('تعذّر الاتصال بالخادم. تحقق من الاتصال بالإنترنت وأعد المحاولة.')
  }
}
async function records() {
  const rows: RecordRow[] = []
  for (;;) {
    const next = await request<RecordRow[]>('installations?offset=' + rows.length)
    rows.push(...next)
    if (next.length < 500) return rows
  }
}
export function useLedger() {
  const [ledger, setLedger] = useState<Ledger | null>(null)
  const [error, setError] = useState('')
  const sequence = useRef(0)
  const refresh = useCallback(async () => {
    const current = ++sequence.current
    try {
      const [catalog, rows, shops] = await Promise.all([request<Catalog>('pricing'), records(), request<ShopData>('shops')])
      if (sequence.current === current) {
        setLedger(enrich(rows, { ...catalog, ...shops }))
        setError('')
      }
    } catch (e) {
      if (sequence.current === current) {
        setError(messageOf(e))
        setLedger(old => old && { ...old, refreshError: true })
      }
    }
  }, [])
  useEffect(() => {
    const initial = window.setTimeout(refresh, 0)
    const onFocus = () => { if (document.visibilityState === 'visible') void refresh() }
    document.addEventListener('visibilitychange', onFocus)
    return () => { window.clearTimeout(initial); document.removeEventListener('visibilitychange', onFocus) }
  }, [refresh])
  const change = async (resource: 'installations' | 'pricing' | 'shops' | 'settings' | 'archives', method: 'POST' | 'PUT' | 'DELETE', values: object) => {
    try {
      const result = await request<{ id?: string }>(resource, { method, body: JSON.stringify(values), headers: { 'Content-Type': 'application/json' } })
      await refresh()
      return result
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) await refresh()
      throw e
    }
  }
  const retry = () => { setError(''); return refresh() }
  return { ledger, error, refresh: retry, change }
}
