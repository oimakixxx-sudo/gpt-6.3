import { sum, type Job, type Ledger, type Rate, type RateKind, type Shop } from './model'

export type ShopKey = number | null
export type Period = { kind: 'all' | 'month' | 'year' | 'today' | 'missing' | 'custom'; from: string; to: string }
export const allTime: Period = { kind: 'all', from: '', to: '' }
export function localDate() {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}
export function inPeriod(job: Job, period: Period) {
  if (period.kind === 'all') return true
  if (period.kind === 'missing') return !job.work_date
  if (!job.work_date) return false
  if (period.kind === 'custom') return (!period.from || job.work_date >= period.from) && (!period.to || job.work_date <= period.to)
  const length = period.kind === 'month' ? 7 : period.kind === 'year' ? 4 : 10
  return job.work_date.startsWith(localDate().slice(0, length))
}
export function periodLabel(period: Period) {
  if (period.kind === 'custom') return `من ${period.from || 'البداية'} إلى ${period.to || 'النهاية'}`
  if (period.kind === 'missing') return 'دون تاريخ'
  if (period.kind === 'today') return localDate()
  if (period.kind === 'month') return localDate().slice(0, 7)
  if (period.kind === 'year') return localDate().slice(0, 4)
  return 'كل الفترات'
}
export function forShop(ledger: Ledger, id: ShopKey): Ledger {
  if (!id) return ledger
  const custom = ledger.overrides.filter(o => o.shop_id === id)
  function price(rate: Rate, group: RateKind): Rate {
    const chosen = custom.find(o => (group === 'types' ? o.type_id : o.area_id) === rate.id)
    return { ...rate, price: chosen?.price ?? rate.price, common: rate.price, override_revision: chosen?.revision ?? 0 }
  }
  return { ...ledger, types: ledger.types.map(t => price(t, 'types')), areas: ledger.areas.map(a => price(a, 'areas')) }
}
export function comparison(shops: Shop[], jobs: Job[], selected: ShopKey) {
  const groups = new Map<number, Job[]>()
  for (const r of jobs) {
    const id = r.shop_id ?? 0
    if (!groups.has(id)) groups.set(id, [])
    groups.get(id)!.push(r)
  }
  const list = shops.filter(s => selected === null || s.id === selected).map(s => ({ id: s.id, name: s.name, ...sum(groups.get(s.id) || []) }))
  if (selected === 0 || (selected === null && groups.has(0))) list.push({ id: 0, name: 'غير محدد', ...sum(groups.get(0) || []) })
  return list
}
