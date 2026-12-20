import { CalendarDays, ChevronDown, Store } from 'lucide-react'
import { comparison, type Period, type ShopKey } from '../lib/scope'
import { num, type Job, type Shop } from '../lib/model'

export interface ScopeProps {
  shopKey: ShopKey
  setShop: (id: ShopKey) => void
  period: Period
  setPeriod: (period: Period) => void
  undated: number
}
export function ShopPicker({ shops, selected, change, pricing = false }: { shops: Shop[]; selected: ShopKey; change: (id: ShopKey) => void; pricing?: boolean }) {
  return <label className="scope-select"><Store/><select aria-label={pricing ? 'دليل الأسعار للمحل' : 'المحل أو الجهة'} value={selected ?? ''} onChange={e => change(e.target.value === '' ? null : Number(e.target.value))}>
    <option value="">{pricing ? 'الأسعار المشتركة' : 'جميع المحلات'}</option>
    {shops.map(shop => <option key={shop.id} value={shop.id}>{shop.name}{!shop.active && ' (متوقف)'}</option>)}
    {!pricing && <option value="0">غير محدد</option>}
  </select><ChevronDown/></label>
}
export function Filters({ shops, scope, profile = false }: { shops: Shop[]; scope: ScopeProps; profile?: boolean }) {
  return <div className="scope-pickers">
    {!profile && <ShopPicker shops={shops} selected={scope.shopKey} change={scope.setShop}/>}
    <label className="scope-select period-select"><CalendarDays/><select aria-label="الفترة" value={scope.period.kind} onChange={e => scope.setPeriod({ kind: e.target.value as Period['kind'], from: '', to: '' })}>
      <option value="all">كل الفترات</option><option value="today">اليوم</option><option value="month">هذا الشهر</option><option value="year">هذا العام</option><option value="custom">فترة مخصصة</option><option value="missing">دون تاريخ</option>
    </select><ChevronDown/></label>
  </div>
}
export function DateRange({ scope }: { scope: ScopeProps }) {
  const { period, setPeriod, undated } = scope
  if (period.kind === 'all' || period.kind === 'missing') return null
  return <div className="date-row">
    {period.kind === 'custom' && <><label>من<input className="field" type="date" value={period.from} max={period.to || '9999-12-31'} onChange={e => setPeriod({ ...period, from: e.target.value })}/></label>
      <label>إلى<input className="field" type="date" value={period.to} min={period.from} max="9999-12-31" onChange={e => setPeriod({ ...period, to: e.target.value })}/></label></>}
    {period.to && period.from > period.to ? <span className="destructive" role="alert">تاريخ النهاية يسبق البداية.</span> : undated > 0 && <span>استُبعدت الأعمال دون تاريخ ({num(undated)}).</span>}
    <button onClick={() => setPeriod({ kind: 'all', from: '', to: '' })}>كل الفترات</button>
  </div>
}
export function Comparison({ shops, rows, selected }: { shops: Shop[]; rows: Job[]; selected: ShopKey }) {
  const groups = comparison(shops, rows, selected)
  return <section className="panel breakdown comparison">
    <div className="subhead"><h2><Store/>{selected === null ? 'مقارنة المحلات' : 'ملخص الجهة'}</h2></div>
    <div className="table-scroll"><table><thead><tr><th>المحل أو الجهة</th><th>عدد الأعمال</th><th>الأمتار</th><th>قيمة التركيب</th><th>المواصلات</th><th>الإجمالي</th><th>الإضافي</th></tr></thead>
      <tbody>{groups.map(r => <tr key={r.id}><td>{r.id ? <a href={`#shops/${r.id}`}>{r.name}</a> : r.name}</td>
        <td data-label="عدد الأعمال">{num(r.count)}</td><td data-label="الأمتار">{num(r.meters)}</td><td data-label="قيمة التركيب">{num(r.work)}</td>
        <td data-label="المواصلات">{num(r.transport)}</td><td data-label="الإجمالي" className="total-col">{num(r.amount)}</td><td data-label="الإضافي">{num(r.extra)}</td>
      </tr>)}</tbody>
    </table></div>
  </section>
}
