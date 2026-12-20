import { useState } from 'react'
import { Archive, ArchiveRestore, Armchair, BedDouble, CalendarDays, ChevronLeft, Download, Ellipsis, FileSpreadsheet, FileText, Info, ListFilter, LoaderCircle, Package, Pencil, Plus, RotateCcw, Search, SlidersHorizontal, StickyNote, Tag, Truck, Wallet, X, type LucideIcon } from 'lucide-react'
import { num, searchText, today, type Shop } from '../lib/model'
import { useSaving } from '../lib/saving'
import { amount, bedroomWorkbook, candidate, display, partKeys, parts, photoUrl, summarize, useBedrooms, type BedroomJob, type BedroomSource } from '../lib/bedrooms'
import { Modal, Popup, Problem, Select } from './Primitives'
import { BedroomArchive, BedroomEditor, BedroomRates } from './BedroomEditors'
import '../bedrooms.css'

type Panel = { type: 'view' | 'archive'; job: BedroomJob } | { type: 'edit'; job?: BedroomJob } | { type: 'rates' | 'audit' }
interface Props { shops: Shop[]; notify: (text: string, danger?: boolean) => void }
function Value({ n }: { n: number | null }) {
  return n === null ? <span className="dash" aria-label="غير مسجل">—</span> : <bdi dir="ltr">{num(n)}</bdi>
}
function MoneyCard({ label, icon: Icon, tone, stats }: { label: string; icon: LucideIcon; tone: string; stats: { count: number; sum: number } }) {
  return <div className={'metric room-stat ' + tone}>
    <div className="metric-head"><span className="metric-symbol"><Icon/></span>{label}</div>
    <div className="metric-value"><bdi dir="ltr">{num(stats.sum)}</bdi></div>
    <small>{stats.count ? <>عدد السجلات: <bdi>{num(stats.count)}</bdi></> : 'لا مبالغ مسجّلة'}</small>
  </div>
}
function SourceReview({ source, close }: { source: BedroomSource; close: () => void }) {
  const a = source.audit
  return <Modal title="مراجعة ملف Excel" icon={FileSpreadsheet} close={close} className="room-review">
    <div className="modal-body">
      <h3>{source.title} · {source.sheet}</h3><small dir="ltr">{source.filename}</small>
      <p className="room-help">وُجد في الملف الأصلي {a.records} صفًا باسم أو وصف، منها {a.priced} بمبالغ. يساوي المجموع مبالغ التغليف والتنجيد والسعر والمواصلات معًا. هذه الأرقام لا تتغيّر بتعديل السجل.</p>
      <table><thead><tr><th>البند</th><th>قيم مسجّلة</th><th>المجموع</th></tr></thead>
        <tbody>{partKeys.map(k => <tr key={k}><td>{parts[k]}</td><td>{a.counts[k]}</td><td>{display(a.amounts[k])}</td></tr>)}<tr><td>المواصلات</td><td>{a.counts.transport}</td><td>{a.amounts.transport}</td></tr></tbody>
        <tfoot><tr><th colSpan={2}>إجمالي الملف</th><td className="total-col">{num(a.total)}</td></tr></tfoot>
      </table>
      <h3>بيانات غير محددة</h3>
      <ul><li>«الرقم» للتسلسل وليس عددًا. لا أعمدة للكمية أو معدل الوحدة أو المحل، ولم تُذكر عملة. تُركت هذه البيانات فارغة.</li>
        <li>التغليف والتنجيد مبالغ مسجّلة، وليسا معدّلين معتمدين للوحدة. المواصلات والملاحظات فارغة، والصفر هو مجموع عمود المواصلات فقط.</li>
        <li>لا أرقام تسلسلية في الصفوف {a.unnumbered.join('، ')}.</li>
        <li>استُبعدت الصفوف التي لا تحوي سوى أرقام تسلسلية ({a.numbersOnly.join('، ')}) وصفوف المجاميع ({a.sums.join('، ')}) والصفوف الفارغة.</li>
      </ul>
      <h3>صفوف تستحق المراجعة</h3>
      {a.checks.map(c => <p className="room-check" key={c.row}><b>صف {c.row}</b><span>{c.message}</span></p>)}
      <div className="room-candidate"><a target="_blank" rel="noreferrer" href={photoUrl(a.image.file)}><img src={photoUrl(a.image.file)} alt="معاينة الصورة المستخرجة"/></a><span>استُبعد خطأ <bdi dir="ltr">#VALUE!</bdi> في <bdi dir="ltr">{a.image.cell}</bdi>. وُجدت صورة JPEG مرتبطة بالخلية داخل الملف. تظهر للمراجعة فقط حتى تُرفق من شاشة التعديل.</span></div>
    </div>
    <div className="modal-actions"><button className="btn primary" onClick={close}>تم</button></div>
  </Modal>
}

function JobView({ job, source, shop, close, edit }: { job: BedroomJob; source: BedroomSource; shop: string; close: () => void; edit: () => void }) {
  const check = source.audit.checks.find(c => c.row === job.sheet_row)
  const file = candidate(job, source)
  return <Modal title="تفاصيل التشطيب" icon={BedDouble} close={close} className="room-view">
    <div className="modal-body">
      <div className="detail-name"><h3>{job.name}</h3>{job.sheet_row && <small>صف Excel: {job.sheet_row}</small>}</div>
      <dl className="detail-grid">
        <div><dt>الرقم</dt><dd><Value n={job.reference}/></dd></div><div><dt>العدد</dt><dd><Value n={job.quantity}/></dd></div>
        <div><dt>المحل أو الجهة</dt><dd>{shop || 'غير محدد'}</dd></div><div><dt>المواصلات</dt><dd><Value n={job.transport}/></dd></div>
      </dl>
      <table><thead><tr><th>البند</th><th>معدل الوحدة</th><th>المبلغ</th></tr></thead><tbody>{partKeys.map(k => <tr key={k}><td>{parts[k]}</td><td><Value n={job[`${k}_rate`]}/></td><td><Value n={job[k]}/></td></tr>)}</tbody></table>
      <div className="calculation"><strong>الإجمالي مع المواصلات</strong><bdi dir="ltr">{display(amount(job))}</bdi></div>
      <dl className="detail-grid"><div className="wide"><dt>الملاحظات</dt><dd>{job.notes || '—'}</dd></div>
        <div className="wide"><dt>الصور</dt><dd className="room-images">{job.photos.length ? job.photos.map((key, i) => <a key={key} href={photoUrl(key)} target="_blank" rel="noreferrer"><img src={photoUrl(key)} alt={`صورة العمل ${i + 1}`}/></a>) : '—'}</dd></div>
      </dl>
      {check && <p className="form-explainer"><Info/>في الملف الأصلي: {check.message}</p>}
      {file && <div className="room-candidate"><a target="_blank" rel="noreferrer" href={photoUrl(file)}><img src={photoUrl(file)} alt="فتح الصورة المستخرجة"/></a><span>صورة مستخرجة من ملف Excel. استُبعد خطأ الخلية <bdi>{source.audit.image.cell}</bdi> ولم تُعتمد الصورة تلقائيًا. يمكنك إرفاقها من «تعديل العمل».</span></div>}
    </div>
    <div className="modal-actions">{!job.archived && <button className="btn primary" onClick={edit}><Pencil/>تعديل العمل</button>}<button className="btn secondary" onClick={close}>إغلاق</button></div>
  </Modal>
}

export function Bedrooms({ shops, notify }: Props) {
  const { data, change, error, retry } = useBedrooms()
  const [panel, setPanel] = useState<Panel | null>(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const { busy, problem, perform } = useSaving()
  const shopName = (id: number | null) => shops.find(s => s.id === id)?.name ?? ''
  if (!data) return <section className="panel empty-state" role="status">{error ? <><Problem text={error}/><button className="btn secondary" onClick={retry}><RotateCcw/>إعادة المحاولة</button></> : <><LoaderCircle className="animate-spin"/>تحميل سجل التشطيب…</>}</section>
  const { source, rates } = data
  const needle = searchText(query)
  const rows = data.jobs.filter(j => {
    if (j.archived !== (filter === 'archived')) return false
    if (needle && !searchText(`${j.name} ${j.reference ?? ''} ${j.notes ?? ''} ${shopName(j.shop_id)}`).includes(needle)) return false
    if (filter === 'unpriced') return amount(j) === null
    if (filter === 'rated') return partKeys.some(k => j[`${k}_rate`] !== null)
    if (filter === 'photos') return j.photos.length > 0 || candidate(j, source)
    if (filter === 'wrapping' || filter === 'upholstery' || filter === 'price' || filter === 'transport') return j[filter] !== null
    return true
  }).sort((a, b) => a.sheet_row && b.sheet_row ? a.sheet_row - b.sheet_row : b.id - a.id)
  const sums = summarize(rows)
  const reset = () => { setQuery(''); setFilter('') }
  const actions = { close: () => setPanel(null), change, notify }
  const view = (job: BedroomJob) => setPanel({ type: 'view', job })
  return <div className="bedrooms">
    <div className="page-heading room-heading">
      <div className="page-title"><h1>تشطيب غرف النوم</h1><time><CalendarDays/>{today()}</time></div>
      <div className="heading-actions">
        <button disabled={busy || !rows.length} title="تصدير السجلات المعروضة وصورها المعتمدة" aria-label="تصدير Excel" className="btn secondary room-export" onClick={() => void perform(async () => { await bedroomWorkbook(rows, shopName); notify('تم تجهيز ملف تشطيب غرف النوم') })}>{busy ? <LoaderCircle className="animate-spin"/> : <Download/>}<span>تصدير Excel</span></button>
        <button className="btn secondary" onClick={() => setPanel({ type: 'rates' })}><SlidersHorizontal/>المعدلات</button>
        <button className="btn primary" onClick={() => setPanel({ type: 'edit' })}><Plus/>إضافة عمل</button>
      </div>
    </div>
    {error && <p className="problem" role="alert">{error}<button onClick={retry}>تحديث</button></p>}
    <Problem text={problem}/>
    <section className="room-summary" aria-label="ملخص التشطيب">
      <div className="metric room-stat room-total"><BedDouble className="room-watermark" aria-hidden="true"/>
        <div className="metric-head"><span className="metric-symbol"><Wallet/></span>{filter || needle ? 'إجمالي النتائج' : 'إجمالي التشطيب'}</div>
        <div className="metric-value"><bdi dir="ltr">{num(sums.total)}</bdi></div>
        <small>بمبلغ: {num(sums.priced)}<i/>بلا مبلغ: {num(sums.count - sums.priced)}</small>
      </div>
      <MoneyCard label="التغليف" stats={sums.wrapping} tone="green" icon={Package}/>
      <MoneyCard label="التنجيد" stats={sums.upholstery} tone="purple" icon={Armchair}/>
      <MoneyCard label="السعر" stats={sums.price} tone="blue" icon={Tag}/>
      <MoneyCard label="المواصلات" stats={sums.transport} tone="orange" icon={Truck}/>
    </section>
    <button className="room-audit" onClick={() => setPanel({ type: 'audit' })}>
      <FileSpreadsheet/><strong>{source.title}</strong><span>لم يحدّد الملف العدد أو معدلات الوحدة أو المحل.</span><b>مراجعة ملف Excel<ChevronLeft/></b>
    </button>
    <section className="panel room-journal" aria-label="سجل التشطيب">
      <div className="journal-heading">
        <div className="journal-title"><h2>{filter === 'archived' ? 'الأعمال المؤرشفة' : 'سجل التشطيب'}<span className="count-badge">{num(rows.length)}</span></h2><span className="room-unit-count">العدد المسجّل: <Value n={sums.quantity}/></span></div>
        <div className="tools"><label className="searchbox"><Search/><input type="search" value={query} aria-label="البحث في التشطيب" placeholder="البحث في السجل..." onChange={e => setQuery(e.target.value)}/>{query && <button className="icon-btn" aria-label="مسح البحث" onClick={() => setQuery('')}><X/></button>}</label>
          <label className="room-filter"><ListFilter/><Select value={filter} onChange={setFilter} label="تصفية أعمال التشطيب"><option value="">كل الأعمال</option>{partKeys.map(k => <option key={k} value={k}>{parts[k]}</option>)}<option value="transport">المواصلات</option><option value="unpriced">بلا مبلغ</option><option value="rated">بمعدلات</option><option value="photos">بصور للمراجعة أو مرفقة</option><option value="archived">المؤرشفة</option></Select></label>
        </div>
      </div>
      {!rows.length ? <div className="empty-state"><BedDouble/><h3>لا توجد أعمال مطابقة</h3>{(filter || needle) && <button className="btn secondary" onClick={reset}>عرض كل الأعمال</button>}</div> : <div className="table-scroll">
        <table className="room-table"><thead><tr><th>الرقم</th><th>الاسم أو الوصف</th><th>العدد</th>{partKeys.map(k => <th key={k}>{parts[k]}</th>)}<th>المواصلات</th><th>الإجمالي</th><th>الملاحظات</th><th>الصور</th><th><span className="sr-only">الخيارات</span></th></tr></thead>
          <tbody>{rows.map(job => {
            const total = amount(job), recovered = candidate(job, source), thumbnail = job.photos[0] || recovered
            return <tr key={job.id} onClick={() => view(job)}>
              <td data-field="الرقم"><Value n={job.reference}/></td>
              <td><button className="row-name">{job.name}</button>{job.shop_id && <small>{shopName(job.shop_id)}</small>}</td>
              <td data-field="العدد"><Value n={job.quantity}/></td>
              {partKeys.map(k => <td key={k} data-field={parts[k]}><Value n={job[k]}/>{job[`${k}_rate`] !== null && <small dir="ltr">{num(job.quantity!)} × {display(job[`${k}_rate`])}</small>}</td>)}
              <td data-field="المواصلات"><Value n={job.transport}/></td>
              <td data-field="الإجمالي" className="total-col">{total === null ? <span className="type-chip tone-amber">بلا مبلغ</span> : <Value n={total}/>}</td>
              <td data-field="الملاحظات">{job.notes ? <button className="icon-btn" aria-label="عرض الملاحظات" title={job.notes}><StickyNote/></button> : <Value n={null}/>}</td>
              <td data-field="الصور">{thumbnail ? <button className={'room-thumb' + (!job.photos.length ? ' unconfirmed' : '')} aria-label={job.photos.length ? 'عرض الصور' : 'صورة مستخرجة للمراجعة'} title={job.photos.length ? 'عرض الصور' : 'صورة مستخرجة للمراجعة'}><img alt="" src={photoUrl(thumbnail)} loading="lazy"/>{!job.photos.length && <small>للمراجعة</small>}</button> : <Value n={null}/>}</td>
              <td><Popup className="icon-btn more" aria-label={`خيارات ${job.name}`} trigger={<Ellipsis/>}>{dismiss => <>
                <button onClick={() => { dismiss(); view(job) }}><FileText/>عرض التفاصيل</button>
                {!job.archived && <button onClick={() => { dismiss(); setPanel({ type: 'edit', job }) }}><Pencil/>تعديل العمل</button>}
                <button onClick={() => { dismiss(); setPanel({ type: 'archive', job }) }}>{job.archived ? <><ArchiveRestore/>استعادة العمل</> : <><Archive/>أرشفة العمل</>}</button>
              </>}</Popup></td>
            </tr>
          })}</tbody>
          <tfoot><tr><th colSpan={2}>المجموع</th><td><Value n={sums.quantity}/></td>{partKeys.map(k => <td key={k}>{num(sums[k].sum)}</td>)}<td>{num(sums.transport.sum)}</td><td className="total-col">{num(sums.total)}</td><td colSpan={3}/></tr></tfoot>
        </table>
      </div>}
    </section>
    {panel?.type === 'audit' && <SourceReview source={source} close={actions.close}/>}
    {panel?.type === 'view' && <JobView source={source} job={panel.job} shop={shopName(panel.job.shop_id)} close={actions.close} edit={() => setPanel({ type: 'edit', job: panel.job })}/>}
    {panel?.type === 'edit' && <BedroomEditor {...actions} job={panel.job} rates={rates} shops={shops} recovered={panel.job && candidate(panel.job, source)} notify={text => { if (!panel.job) reset(); notify(text) }}/>}
    {panel?.type === 'archive' && <BedroomArchive {...actions} job={panel.job}/>}
    {panel?.type === 'rates' && <BedroomRates {...actions} rates={rates}/>}
  </div>
}
