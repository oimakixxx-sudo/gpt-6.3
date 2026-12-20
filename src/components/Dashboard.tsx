import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ClipboardList, Copy, Ellipsis, Eye, LayoutGrid, List, Pencil, Plus, Printer, Search, SlidersHorizontal, StickyNote, Trash2, X } from 'lucide-react'
import { num, searchText, sum, today, type Job, type Ledger } from '../lib/model'
import { Metrics, Popup, Select, SortGlyph, TypeChip } from './Primitives'
import { ExportButton, type Documents } from './Documents'
import { CalendarDays, ChartColumn, ChevronRight as BackIcon, Columns3, Store, Tags } from 'lucide-react'
import { TypeDistribution } from './Sections'
import { Comparison, DateRange, Filters as ScopeFilters, type ScopeProps } from './Scope'

type OpenJob = (action: 'view' | 'edit' | 'copy' | 'delete', job: Job) => void
type Filters = { type: string; area: string; extra: boolean }
const unfiltered: Filters = { type: '', area: '', extra: false }
type SortKey = 'name' | 'meters' | 'meter_price' | 'transport' | 'total' | 'extra' | 'type' | 'area'
type Sort = { key: SortKey; desc: boolean } | null
const collator = new Intl.Collator('ar', { numeric: true })

function FilterForm({ filters, ledger, apply, close }: { filters: Filters; ledger: Ledger; apply: (v: Filters) => void; close: () => void }) {
  const [draft, setDraft] = useState(filters)
  return <form className="filter-box" onSubmit={e => { e.preventDefault(); apply(draft); close() }}>
    <div className="flex items-center justify-between"><h3>تصفية الأعمال</h3><button className="icon-btn" type="button" aria-label="إغلاق" onClick={close}><X/></button></div>
    <label className="control"><span>نوع الستارة</span><Select label="نوع الستارة" value={draft.type} onChange={type => setDraft({ ...draft, type })}><option value="">جميع الأنواع</option>{ledger.types.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></label>
    <label className="control"><span>المنطقة</span><Select label="المنطقة" value={draft.area} onChange={area => setDraft({ ...draft, area })}><option value="">جميع المناطق</option><option value="none">دون منطقة</option>{ledger.areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></label>
    <label className="check-line"><input type="checkbox" checked={draft.extra} onChange={e => setDraft({ ...draft, extra: e.target.checked })}/>أعمال بمبالغ إضافية فقط</label>
    <div className="flex items-center gap-2"><button className="btn primary grow">تطبيق</button><button type="button" className="btn secondary grow" onClick={() => { apply(unfiltered); close() }}>إعادة تعيين</button></div>
  </form>
}
function JobMenu({ job, open, docs }: { job: Job; open: OpenJob; docs: Documents }) {
  return <Popup className="icon-btn more" aria-label={'خيارات العمل: ' + job.name} trigger={<Ellipsis/>}>{close => <>
    <button onClick={() => { close(); open('view', job) }}><Eye/>عرض التفاصيل</button>
    <button onClick={() => { close(); open('edit', job) }}><Pencil/>تعديل العمل</button>
    <button onClick={() => { close(); open('copy', job) }}><Copy/>تكرار العمل</button>
    <button onClick={() => { close(); docs.print('jobs', [job], true) }}><Printer/>طباعة العمل</button>
    <hr/><button className="destructive" onClick={() => { close(); open('delete', job) }}><Trash2/>حذف العمل</button>
  </>}</Popup>
}
function Pager({ count, page, setPage, size, setSize }: { count: number; page: number; setPage: (page: number) => void; size: number; setSize: (size: number) => void }) {
  const pages = Math.ceil(count / size)
  const from = Math.max(1, Math.min(page - 1, pages - 2))
  const go = (p: number) => {
    setPage(p)
    const panel = document.getElementById('journal')!
    if (panel.getBoundingClientRect().top < 0) panel.scrollIntoView({ block: 'start' })
  }
  return <div className="pager">
    <div>عرض <bdi dir="ltr">{(page - 1) * size + 1}–{Math.min(page * size, count)}</bdi> من <bdi>{num(count)}</bdi></div>
    <div className="flex items-center gap-1.5">
      <button disabled={page === 1} aria-label="الصفحة السابقة" onClick={() => go(page - 1)}><ChevronRight/></button>
      {Array.from({ length: Math.min(3, pages) }, (_, i) => <button key={from + i} aria-current={page === from + i ? 'page' : undefined} onClick={() => go(from + i)}>{from + i}</button>)}
      <button disabled={page === pages} aria-label="الصفحة التالية" onClick={() => go(page + 1)}><ChevronLeft/></button>
    </div>
    <label className="page-size">صفوف لكل صفحة<Select value={String(size)} label="صفوف لكل صفحة" onChange={v => setSize(Number(v))}><option>10</option><option>20</option><option>50</option><option>100</option></Select></label>
  </div>
}
function Dash() { return <span className="dash">—</span> }

interface DashboardProps {
  ledger: Ledger; docs: Documents; create: () => void; open: OpenJob; scope: ScopeProps
  section: 'dashboard' | 'jobs' | 'profile'; assign: (jobs: Job[], individual?: boolean) => void
}
export function Dashboard({ ledger, docs, create, open, scope, section, assign }: DashboardProps) {
  const [compare, setCompare] = useState(false)
  const profile = section === 'profile'
  const selected = ledger.shops.find(shop => shop.id === scope.shopKey)
  const stopped = selected && !selected.active
  const journal = useRef<HTMLElement>(null)
  const [mode, setMode] = useState(() => window.innerWidth < 1186 ? 'grid' : 'list')
  useEffect(() => {
    let narrow: boolean | undefined
    const observer = new ResizeObserver(([entry]) => {
      const next = entry.contentRect.width < 930
      if (next !== narrow) setMode(next ? 'grid' : 'list')
      narrow = next
    })
    observer.observe(journal.current!)
    return () => observer.disconnect()
  }, [])
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState(unfiltered)
  const [sort, setSort] = useState<Sort>(null)
  const [current, setPage] = useState(1)
  const [size, setSize] = useState(ledger.settings.page_size)
  const search = useRef<HTMLInputElement>(null)
  const active = Number(!!filters.type) + Number(!!filters.area) + Number(filters.extra)
  const rows = useMemo(() => {
    const q = searchText(query)
    const subset = ledger.jobs.filter(row => {
      if (filters.type && String(row.type_id) !== filters.type) return false
      if (filters.area && String(row.area_id ?? 'none') !== filters.area) return false
      if (filters.extra && row.extra === 0) return false
      if (!q) return true
      const haystack = searchText(`${row.name} ${row.shop?.name || 'غير محدد'} ${row.work_date || ''} ${row.type.name} ${row.area?.name || ''} ${row.notes} ${row.extra_notes}`)
      return q.split(' ').every(part => haystack.includes(part))
    })
    if (!sort) return subset
    const value = (row: Job) => sort.key === 'type' ? row.type.name : sort.key === 'area' ? row.area?.name ?? '' : row[sort.key]
    return subset.sort((a, b) => {
      const x = value(a), y = value(b)
      return (typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(String(x), String(y))) * (sort.desc ? -1 : 1)
    })
  }, [ledger, filters, query, sort])
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !document.querySelector('dialog[open],.popup') && !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)) {
        e.preventDefault(); search.current?.focus()
      }
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  }, [])
  const page = Math.min(current, Math.max(1, Math.ceil(rows.length / size)))
  const start = (page - 1) * size
  const shown = rows.slice(start, start + size)
  const totals = sum(rows)
  const unassigned = rows.filter(r => !r.shop_id)
  const owner = (row: Job) => row.shop ? <span>{row.shop.name}</span> : <button className="assign-one" title="تعيين محل لهذا العمل" onClick={e => { e.stopPropagation(); assign([row], true) }}>غير محدد</button>
  const apply = (v: Filters) => { setFilters(v); setPage(1) }
  const reset = () => { apply(unfiltered); setQuery(''); setSort(null) }
  const heading = (key: SortKey, label: string, marked = false) => {
    const selected = sort?.key === key
    const Arrow = selected && sort.desc ? ArrowDown : ArrowUp
    return <th scope="col" className={key + '-col'} aria-sort={selected ? sort.desc ? 'descending' : 'ascending' : 'none'}><button type="button" className={'sort-button ' + (selected ? 'selected' : marked ? 'marked' : '')} onClick={() => {
      setSort(selected ? (sort.desc ? null : { key, desc: true }) : { key, desc: false }); setPage(1)
    }}>{label}{selected ? <Arrow/> : <SortGlyph/>}</button></th>
  }
  return <>
    {profile && <div className="profile-return"><a href="#shops"><BackIcon/>المحلات والجهات</a><a href={`#prices?shop=${scope.shopKey}`}><Tags/>أسعار المحل</a><a href={`#reports?shop=${scope.shopKey}`}><ChartColumn/>تقرير المحل</a></div>}
    <div className="page-heading scoped-heading">
      <div className="page-title"><h1>{profile ? selected?.name : section === 'jobs' ? 'سجل العمليات' : 'لوحة التحكم'}</h1><time><CalendarDays/>{today()}</time></div>
      <ScopeFilters scope={scope} shops={ledger.shops} profile={profile}/>
      <div className="heading-actions">
        <ExportButton docs={docs} section={compare ? 'reports' : 'jobs'} jobs={rows}/>
        {!stopped && <button className="btn primary" onClick={create}><Plus/><span>إضافة عمل<span className="full-label"> جديد</span></span></button>}
      </div>
    </div>
    <DateRange scope={scope}/>
    {stopped && <p className="info-strip">هذا المحل متوقف. تظل أعماله السابقة وتقاريره متاحة.</p>}
    {section !== 'jobs' && <Metrics jobs={rows} currency={ledger.settings.currency} filtered={!!query.trim() || active > 0}
      chart={<TypeDistribution jobs={rows} reportLink={scope.shopKey === null ? '#reports' : `#reports?shop=${scope.shopKey}`}/>}/>}
    <section ref={journal} className="panel journal" id="journal" aria-label="سجل العمليات">
      <div className="journal-heading">
        <div className="journal-title"><h2>{compare ? 'مقارنة المحلات' : section === 'jobs' ? 'أعمال التركيب' : 'سجل العمليات'}<span className="count-badge">{num(rows.length)}</span></h2>
          {section === 'dashboard' && <button className="compare-btn" aria-label={compare ? 'سجل العمليات' : 'مقارنة المحلات'} onClick={() => setCompare(!compare)}><Columns3 size={16}/>{compare ? 'سجل العمليات' : <span>مقارنة<span className="compare-noun"> المحلات</span></span>}</button>}
        </div>
        <div className="tools">
          {unassigned.length > 0 && !compare && <button className="btn mint-btn assign-button" title="تعيين الأعمال غير المحددة بعد مراجعتها" onClick={() => assign(unassigned)}><Store/>تعيين محل</button>}
          <label className="searchbox"><Search/><input ref={search} type="search" value={query} aria-label="البحث في الأعمال" placeholder="البحث في الأعمال..." onChange={e => { setQuery(e.target.value); setPage(1) }}/>{query ? <button aria-label="مسح البحث" type="button" onClick={() => { setQuery(''); setPage(1) }}><X/></button> : <kbd>/</kbd>}</label>
          <Popup className={'btn secondary filter-button' + (active ? ' active' : '')} boxClass="filter-popup" aria-label="تصفية الأعمال" trigger={<><SlidersHorizontal/>تصفية{active > 0 && <span className="filter-count">{active}</span>}</>}>{close => <FilterForm ledger={ledger} filters={filters} apply={apply} close={close}/>}</Popup>
        </div>
        {!compare && <span className="bar-divider tools-divider"/>}
        {!compare && <div className="layout-switch" aria-label="طريقة العرض">
          <button aria-label="عرض كجدول" title="عرض كجدول" aria-pressed={mode === 'list'} onClick={() => setMode('list')}><List/></button>
          <button aria-label="عرض كبطاقات" title="عرض كبطاقات" aria-pressed={mode === 'grid'} onClick={() => setMode('grid')}><LayoutGrid/></button>
        </div>}
      </div>
      {(active > 0 || sort) && <div className="filter-row">
        {filters.type && <button onClick={() => apply({ ...filters, type: '' })}>{ledger.types.find(t => String(t.id) === filters.type)?.name || 'النوع'}<X/></button>}
        {filters.area && <button onClick={() => apply({ ...filters, area: '' })}>{ledger.areas.find(a => String(a.id) === filters.area)?.name || 'دون منطقة'}<X/></button>}
        {filters.extra && <button onClick={() => apply({ ...filters, extra: false })}>بإضافي<X/></button>}
        {sort && <button onClick={() => { setSort(null); setPage(1) }}>إلغاء الترتيب<X/></button>}
        <button className="clear" onClick={reset}>إعادة تعيين</button>
      </div>}
      {compare ? <Comparison shops={ledger.shops} rows={rows} selected={scope.shopKey}/> : rows.length === 0 ? <div className="empty-state"><ClipboardList/><h3>{ledger.jobs.length || scope.period.kind !== 'all' ? 'لا توجد أعمال مطابقة' : 'لا توجد أعمال حتى الآن'}</h3>
        {ledger.jobs.length || scope.period.kind !== 'all' ? <button className="btn secondary" onClick={() => { reset(); scope.setPeriod({ kind: 'all', from: '', to: '' }) }}>مسح البحث والتصفية</button> : !stopped && scope.shopKey !== 0 && <button className="btn secondary" onClick={create}>إضافة أول عمل</button>}</div> : mode === 'list' ?
      <div className="table-scroll"><table className="work-table">
        <thead><tr><th scope="col" className="serial-col">#</th>{heading('name', 'اسم العميل', true)}{!profile && <th className="owner-col" scope="col">المحل أو الجهة</th>}{heading('meters', 'عدد الأمتار', true)}{heading('type', 'النوع')}{heading('meter_price', 'سعر المتر')}{heading('area', 'المنطقة')}{heading('transport', 'المواصلات')}{heading('total', 'الإجمالي', true)}{heading('extra', 'الإضافي')}<th scope="col" className="notes-col">الملاحظات</th><th scope="col" className="action-col"><span className="sr-only">الخيارات</span></th></tr></thead>
        <tbody>{shown.map((row, i) => <tr key={row.id} onClick={() => open('view', row)}>
          <td className="serial-col">{start + i + 1}</td><td className="name-col"><button className="row-name">{row.name}</button>{row.work_date && <small className="work-date" dir="ltr">{row.work_date}</small>}</td>
          {!profile && <td className="owner-col">{owner(row)}</td>}
          <td><bdi dir="ltr">{num(row.meters)}</bdi></td><td><TypeChip type={row.type}/></td><td>{num(row.meter_price)}</td>
          <td className="area-col">{row.area?.name || <Dash/>}</td><td>{num(row.transport)}</td><td className="total-col"><bdi dir="ltr">{num(row.total)}</bdi></td>
          <td>{row.extra || row.extra_notes ? <span className="extra-cell" title={row.extra_notes}>{num(row.extra)}{row.extra_notes && <StickyNote size={14}/>}</span> : <Dash/>}</td>
          <td>{row.notes ? <span className="short-note" title={row.notes}>{row.notes}</span> : <Dash/>}</td>
          <td className="action-col"><JobMenu job={row} docs={docs} open={open}/></td>
        </tr>)}</tbody>
        <tfoot><tr><th colSpan={profile ? 2 : 3}>المجموع</th><td>{num(totals.meters)}</td><td colSpan={3}/><td>{num(totals.transport)}</td><td className="total-col">{num(totals.amount)}</td><td>{num(totals.extra)}</td><td colSpan={2}/></tr></tfoot>
      </table></div> :
      <div className="card-rows">{shown.map(row => <article key={row.id} className="job-card" onClick={() => open('view', row)}>
        <div className="job-card-heading"><button className="row-name">{row.name}</button><JobMenu job={row} open={open} docs={docs}/></div>
        <div className="job-card-type"><TypeChip type={row.type}/><span>{row.area?.name || 'دون منطقة'}</span>{!profile && owner(row)}{row.work_date && <bdi>{row.work_date}</bdi>}</div>
        <dl><div><dt>عدد الأمتار</dt><dd>{num(row.meters)}</dd></div><div><dt>سعر المتر</dt><dd>{num(row.meter_price)}</dd></div><div><dt>المواصلات</dt><dd>{num(row.transport)}</dd></div></dl>
        <div className="job-card-total"><span>الإجمالي</span><strong>{num(row.total)}</strong></div>
      </article>)}</div>}
      {!compare && rows.length > 0 && <Pager count={rows.length} page={page} size={size} setPage={setPage} setSize={n => { setSize(n); setPage(1) }}/>}
    </section>
  </>
}
