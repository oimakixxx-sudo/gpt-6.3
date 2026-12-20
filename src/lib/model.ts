export type Section = 'dashboard' | 'jobs' | 'bedrooms' | 'decor' | 'prices' | 'reports' | 'shops' | 'profile' | 'settings' | 'release'
export type RateKind = 'types' | 'areas'
export interface Shop { id: number; name: string; active: boolean; revision: number }
export interface Settings { currency: string; business: string; page_size: number; revision: number }
export interface ShopData {
  shops: Shop[]
  settings: Settings
  overrides: { shop_id: number; type_id: number | null; area_id: number | null; price: number; revision: number }[]
}
export interface Rate {
  id: number
  name: string
  price: number
  common?: number
  override_revision?: number
  tone?: string
  revision: number
}
export interface Fields {
  shop_id: number | null
  work_date: string | null
  name: string
  meters: number
  type_id: number
  meter_price: number
  area_id: number | null
  transport: number
  notes: string
  extra: number
  extra_notes: string
}
export type Estimate = Pick<Fields, 'type_id' | 'area_id' | 'meter_price' | 'meters' | 'transport'>
export interface RecordRow extends Fields { id: number; created_at: string; revision: number; link_revision: number; archived: boolean }
export interface Job extends RecordRow { type: Rate; area?: Rate; shop?: Shop; total: number }
export interface Catalog { types: Rate[]; areas: Rate[] }
export interface Ledger extends Catalog, ShopData { jobs: Job[]; refreshError?: boolean }

const numbers = new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 })
export const num = (value: number) => numbers.format(value)
export const today = () => new Intl.DateTimeFormat('ar-EG-u-ca-gregory-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())

// Each operand has at most two decimal places. Calculate in scaled integers,
// keeping all four possible places in the product and keeping extras separate.
export function total(meters: number, price: number, transport: number) {
  return (Math.round(meters * 100) * Math.round(price * 100) + Math.round(transport * 100) * 100) / 10000
}
export function enrich(rows: RecordRow[], catalog: Catalog & ShopData): Ledger {
  const types = new Map(catalog.types.map(t => [t.id, t]))
  const areas = new Map(catalog.areas.map(a => [a.id, a]))
  const shops = new Map(catalog.shops.map(s => [s.id, s]))
  const jobs = rows.filter(row => !row.archived).map(row => {
    const shop = row.shop_id ? shops.get(row.shop_id) : undefined
    if (row.shop_id && !shop) throw new Error('بيانات المحلات غير متزامنة. حدّث السجل.')
    const type = types.get(row.type_id)
    const area = row.area_id ? areas.get(row.area_id) : undefined
    if (!type || (row.area_id && !area)) throw new Error('دليل الأسعار غير متزامن مع السجل، أعد المحاولة.')
    return { ...row, shop, type, area, total: total(row.meters, row.meter_price, row.transport) }
  })
  return { ...catalog, jobs }
}
export function sum(jobs: Pick<Job, 'meters' | 'transport' | 'total' | 'extra'>[]) {
  let meters = 0, transport = 0, amount = 0, extra = 0
  for (const job of jobs) {
    meters += Math.round(job.meters * 100)
    transport += Math.round(job.transport * 100)
    extra += Math.round(job.extra * 100)
    amount += Math.round(job.total * 10000)
  }
  return { count: jobs.length, meters: meters / 100, transport: transport / 100, amount: amount / 10000, extra: extra / 100, work: (amount - transport * 100) / 10000 }
}
export function groupBy(jobs: Job[], field: 'type' | 'area') {
  const groups = new Map<number, Job[]>()
  for (const job of jobs) {
    const id = job[field]?.id ?? 0
    if (!groups.has(id)) groups.set(id, [])
    groups.get(id)!.push(job)
  }
  return Array.from(groups, ([id, rows]) => ({ id, name: rows[0][field]?.name ?? 'دون منطقة', tone: rows[0][field]?.tone ?? 'mint', ...sum(rows) }))
    .sort((a, b) => field === 'area' ? b.transport - a.transport : b.count - a.count)
}
export function digits(str: string) {
  return str.replace(/[٠-٩۰-۹]/g, x => String(x.charCodeAt(0) & 15)).replace(/٬/g, '').replace(/[٫،]/g, '.')
}
export function decimal(str: string) {
  const s = digits(str).trim()
  return /^\d{1,3}(,\d{3})+(\.\d{0,2})?$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.')
}
export function checkNumber(raw: string, nonzero = false, max = 9999999.99) {
  const n = decimal(raw)
  if (!n) return 'هذا الحقل مطلوب'
  if (!/^(?:\d+\.?\d{0,2}|\.\d{1,2})$/.test(n)) return 'أدخل رقمًا موجبًا بمنزلتين عشريتين كحد أقصى'
  if (nonzero && Number(n) === 0) return 'يجب أن تكون القيمة أكبر من صفر'
  if (Number(n) > max) return `الحد الأقصى ${num(max)}`
  return ''
}
export function searchText(s: string) {
  return digits(s).toLowerCase().normalize('NFKD').replace(/[\u064B-\u065F\u0670ـ]/g, '').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim()
}
export function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'تعذّر تنفيذ العملية. يرجى المحاولة مجددًا.'
}
