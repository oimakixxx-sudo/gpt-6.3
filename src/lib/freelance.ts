import { useCallback, useEffect, useRef, useState } from 'react'
import { messageOf } from './model'
import { request } from './store'
import { spreadsheet } from './documents'

export const kindNames = { work: 'إيراد عمل', purchase: 'مشتريات' }
export interface Entry {
  id: string; revision: number; archived: boolean; sheet_row: number | null
  name: string; quantity: number; price: number; total: number; notes: string | null; kind: keyof typeof kindNames
}
export interface Source {
  title: string; sheet: string; filename: string
  audit: { workCount: number; revenue: number; purchaseCount: number; purchases: number; total: number; totalRow: number; notes: string[]; review: { row: number; text: string } }
}
interface Register { jobs: Entry[]; source: Source }
export type SaveEntry = (method: 'POST' | 'PUT' | 'DELETE', fields: object) => Promise<void>

export function useFreelance() {
  const [data, setData] = useState<Register | null>(null)
  const [error, setError] = useState('')
  const sequence = useRef(0)
  const refresh = useCallback(async () => {
    const current = ++sequence.current
    try {
      const next = await request<Register>('freelance')
      if (current === sequence.current) { setData(next); setError('') }
    } catch (e) { if (current === sequence.current) setError(messageOf(e)) }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(refresh, 0)
    const focus = () => { if (document.visibilityState === 'visible') void refresh() }
    document.addEventListener('visibilitychange', focus)
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', focus) }
  }, [refresh])
  const save: SaveEntry = async (method, fields) => {
    try { await request('freelance', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(fields) }) }
    finally { await refresh() }
  }
  return { data, error, save, retry: () => { setError(''); void refresh() } }
}

// Keep the source's positive purchase amounts. Only the balance subtracts them.
export function breakdown(rows: Entry[]) {
  let revenue = 0, purchases = 0, count = 0
  for (const row of rows) {
    const value = Math.round(row.total * 10000)
    if (row.kind === 'work') { revenue += value; count++ } else purchases += value
  }
  return { count, revenue: revenue / 10000, purchases: purchases / 10000, gross: (revenue + purchases) / 10000, net: (revenue - purchases) / 10000 }
}

export function exportDecor(rows: Entry[]) {
  const s = breakdown(rows)
  const title = rows[0]?.archived ? 'أرشيف أعمال الديكورات' : 'أعمال الديكورات'
  return spreadsheet({ title, sheets: [
    { name: title, labels: ['الاسم', 'الأمتار أو العدد', 'سعر الوحدة', 'المجموع', 'الملاحظات', 'نوع الحركة', 'صف المصدر'], widths: [64, 21, 18, 21, 38, 18, 15],
      values: rows.map(row => [row.name, row.quantity, row.price, row.total, row.notes ?? '', kindNames[row.kind], row.sheet_row ?? '']),
      totals: ['مجموع الحركات شامل المشتريات', '', '', s.gross, '', '', ''] },
    { name: 'ملخص الحركات', labels: ['البيان', 'عدد الحركات', 'المبلغ'], widths: [38, 18, 24],
      values: [['إيرادات الأعمال', s.count, s.revenue], ['المشتريات', rows.length - s.count, s.purchases], ['الصافي بعد خصم المشتريات', '', s.net]] },
  ] })
}
