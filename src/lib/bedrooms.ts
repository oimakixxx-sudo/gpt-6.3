import { useCallback, useEffect, useRef, useState } from 'react'
import { messageOf, num } from './model'
import { request } from './store'

export const parts = { wrapping: 'التغليف', upholstery: 'التنجيد', price: 'السعر' }
export type Part = keyof typeof parts
export const partKeys = Object.keys(parts) as Part[]
export type Amounts = Record<Part | 'transport', number | null>
export type Rates = Record<`${Part}_rate`, number | null>
export interface BedroomRate extends Rates { id: number; name: string; revision: number }
export interface BedroomJob extends BedroomRate, Amounts {
  reference: number | null; sheet_row: number | null; quantity: number | null; shop_id: number | null
  notes: string | null; photos: string[]; archived: boolean
}
export interface BedroomSource {
  title: string; sheet: string; filename: string
  audit: {
    records: number; priced: number; total: number; amounts: Amounts; counts: Amounts
    unnumbered: number[]; numbersOnly: number[]; sums: number[]; image: { row: number; file: string; cell: string }
    checks: { row: number; message: string }[]
  }
}
export type Change = (resource: 'bedrooms' | 'bedroom-rates', method: 'POST' | 'PUT' | 'DELETE', body: object) => Promise<void>
interface Data { jobs: BedroomJob[]; source: BedroomSource; rates: BedroomRate[] }

export function useBedrooms() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')
  const seq = useRef(0)
  const refresh = useCallback(async () => {
    const ticket = ++seq.current
    try {
      const [ledger, rates] = await Promise.all([request<Omit<Data, 'rates'>>('bedrooms'), request<BedroomRate[]>('bedroom-rates')])
      if (seq.current === ticket) {
        setData({ ...ledger, rates })
        setError('')
      }
    } catch (err) { if (seq.current === ticket) setError(messageOf(err)) }
  }, [])
  useEffect(() => {
    const initial = window.setTimeout(refresh, 0)
    const focus = () => { if (document.visibilityState === 'visible') void refresh() }
    document.addEventListener('visibilitychange', focus)
    return () => { clearTimeout(initial); document.removeEventListener('visibilitychange', focus) }
  }, [refresh])
  const change: Change = async (resource, method, body) => {
    try {
      await request(resource, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    } finally { await refresh() }
  }
  return { data, error, change, retry: () => { setError(''); void refresh() } }
}

export const display = (n: number | null) => n === null ? '—' : num(n)
const cents = (n: number | null) => n === null ? 0 : Math.round(n * 100)
export function amount(item: Amounts) {
  const values = [item.wrapping, item.upholstery, item.price, item.transport]
  return values.every(v => v === null) ? null : values.reduce<number>((s, v) => s + cents(v), 0) / 100
}
export function summarize(rows: BedroomJob[]) {
  const column = (field: keyof Amounts) => {
    const withValue = rows.filter(j => j[field] !== null)
    return { count: withValue.length, sum: withValue.reduce((n, j) => n + cents(j[field]), 0) / 100 }
  }
  const quantities = rows.filter(j => j.quantity !== null)
  return {
    wrapping: column('wrapping'), upholstery: column('upholstery'), price: column('price'), transport: column('transport'),
    count: rows.length, priced: rows.filter(j => amount(j) !== null).length,
    quantity: quantities.length ? quantities.reduce((n, j) => n + j.quantity!, 0) : null,
    total: rows.reduce((n, j) => n + cents(amount(j)), 0) / 100,
  }
}
export const photoUrl = (file: string) => `/api/bedroom-photos?file=${encodeURIComponent(file)}`
export const candidate = (job: BedroomJob, source: BedroomSource) => {
  const photo = source.audit.image
  return job.sheet_row === photo.row && !job.photos.includes(photo.file) ? photo.file : null
}
export function readImage(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('تعذّرت قراءة الصورة.'))
    reader.onload = () => resolve(String(reader.result))
    reader.readAsDataURL(file)
  })
}
export async function savePhoto(value: string) {
  if (!value.startsWith('data:')) return value
  const [prefix, fileBase64] = value.split(',')
  const result = await request<{ key: string }>('bedroom-photos', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contentType: prefix.slice(5).split(';')[0], fileBase64 }),
  })
  return result.key
}

// A separate workbook prevents bedroom amounts being processed as curtain metres.
export async function bedroomWorkbook(rows: BedroomJob[], shopName: (id: number | null) => string) {
  const { default: Excel } = await import('exceljs')
  const book = new Excel.Workbook()
  book.creator = 'بن همام'
  const sheet = book.addWorksheet('تشطيب غرف النوم', { views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }] })
  sheet.addRow(['الرقم', 'الاسم أو الوصف', 'التغليف', 'التنجيد', 'السعر', 'المواصلات', 'الملاحظات', 'الصور', 'العدد', 'معدل التغليف', 'معدل التنجيد', 'سعر الوحدة', 'الإجمالي', 'المحل أو الجهة', 'صف المصدر'])
  const photoCount = Math.max(1, ...rows.map(j => j.photos.length))
  sheet.columns.forEach((col, i) => { col.width = i === 1 ? 46 : i === 6 ? 30 : i === 7 ? photoCount * 16 : 18 })
  for (const j of rows) {
    const row = sheet.addRow([j.reference, j.name, j.wrapping, j.upholstery, j.price, j.transport, j.notes, null, j.quantity, j.wrapping_rate, j.upholstery_rate, j.price_rate, amount(j), shopName(j.shop_id) || null, j.sheet_row])
    row.height = Math.min(400, Math.max(j.photos.length ? 74 : 38, Math.ceil(j.name.length / 36) * 19, Math.ceil((j.notes?.length || 0) / 24) * 19))
    for (const [i, key] of j.photos.entries()) {
      const response = await fetch(photoUrl(key))
      if (!response.ok) throw new Error('تعذّر تحميل صورة للتصدير. أعد المحاولة.')
      const img = new Image()
      img.src = await readImage(await response.blob())
      await img.decode()
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, 600 / Math.max(img.width, img.height))
      canvas.width = Math.max(1, img.width * scale); canvas.height = Math.max(1, img.height * scale)
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      const image = book.addImage({ base64: canvas.toDataURL('image/png'), extension: 'png' })
      const ratio = Math.min(86 / img.width, 78 / img.height)
      const width = img.width * ratio, height = img.height * ratio
      const x = i * 100 + (100 - width) / 2, y = (98 - height) / 2
      // Use two anchors inside column H. ExcelJS's single-anchor editAs
      // attribute is invalid in OOXML; native offsets use 9,525 EMU per pixel.
      const anchor = (left: number, top: number) => ({
        nativeCol: 7, nativeRow: row.number - 1,
        nativeColOff: Math.round(left * 9525), nativeRowOff: Math.round(top * 9525),
      } as import('exceljs').Anchor)
      sheet.addImage(image, { tl: anchor(x, y), br: anchor(x + width, y + height), editAs: 'oneCell' })
    }
  }
  const s = summarize(rows)
  sheet.addRow([null, 'المجموع', s.wrapping.sum, s.upholstery.sum, s.price.sum, s.transport.sum, null, null, s.quantity, null, null, null, s.total])
  sheet.eachRow((row, i) => {
    const header = i === 1, total = i === sheet.rowCount
    if (header || total) row.height = 33
    row.eachCell(cell => {
      cell.font = { name: 'Arial', size: 12, bold: header || total, color: { argb: header ? 'FFFFFFFF' : 'FF1B3C37' } }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: header ? 'FF076C5B' : total ? 'FFD2F3E9' : i % 2 ? 'FFF3F8F7' : 'FFFFFFFF' } }
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
      if (typeof cell.value === 'number') cell.numFmt = Number.isInteger(cell.value) ? '#,##0' : '#,##0.00'
    })
  })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  link.download = `تشطيب غرف النوم - ${new Date().toISOString().slice(0, 10)}.xlsx`
  document.body.append(link); link.click(); link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}
