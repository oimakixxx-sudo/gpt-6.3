import { useState, type FormEvent } from 'react'
import { Archive, ArchiveRestore, CalendarDays, ChevronLeft, Download, Ellipsis, FileSpreadsheet, FileText, Info, ListFilter, LoaderCircle, PaintRoller, Pencil, Plus, RotateCcw, Scale, Search, ShoppingBag, Wallet, X } from 'lucide-react'
import { checkNumber, decimal, num, searchText, today, total } from '../lib/model'
import { breakdown, exportDecor, kindNames, useFreelance, type Entry, type SaveEntry, type Source } from '../lib/freelance'
import { useSaving } from '../lib/saving'
import { Modal, Popup, Problem, SaveButton, Select } from './Primitives'
import '../decor.css'

interface ActionProps { close: () => void; save: SaveEntry; done: (message: string) => void }
type Panel = { type: 'review' } | { type: 'edit'; row?: Entry } | { type: 'view' | 'archive'; row: Entry }

function Kind({ row }: { row: Entry }) {
  return <span className={'type-chip ' + (row.kind === 'work' ? 'tone-mint' : 'tone-amber')}><i/>{kindNames[row.kind]}</span>
}

function Review({ source, close }: { source: Source; close: () => void }) {
  const a = source.audit
  return <Modal title="مراجعة ملف Excel" icon={FileSpreadsheet} close={close} className="room-review decor-review">
    <div className="modal-body">
      <h3>{source.title} · {source.sheet}</h3><small dir="ltr">{source.filename}</small>
      <p className="room-help">هذه الأرقام من الملف الأصلي ولا تتغيّر عند تصفية السجل أو تعديله.</p>
      <table><thead><tr><th>النوع</th><th>الحركات</th><th>المجموع</th></tr></thead>
        <tbody><tr><td>إيرادات الأعمال</td><td>{a.workCount}</td><td>{num(a.revenue)}</td></tr>
          <tr><td>المشتريات</td><td>{a.purchaseCount}</td><td>{num(a.purchases)}</td></tr></tbody>
        <tfoot><tr><th>مجموع الملف</th><td>{a.workCount + a.purchaseCount}</td><td>{num(a.total)}</td></tr></tfoot>
      </table>
      <div className="calculation"><strong>الصافي بعد خصم المشتريات</strong><bdi dir="ltr">{num(a.revenue - a.purchases)}</bdi></div>
      <h3>ما الذي أُدرج في السجل؟</h3>
      <ul><li>لم يُسجَّل صف المجموع <bdi>{a.totalRow}</bdi> كحركة. يجمع الملف الأعمال والمشتريات معًا، بينما يُخصم الشراء عند حساب الصافي فقط.</li>
        {a.notes.map(note => <li key={note}>{note}</li>)}
      </ul>
      <p className="room-check"><b>صف {a.review.row}</b><span>{a.review.text}</span></p>
    </div>
    <div className="modal-actions"><button className="btn primary" onClick={close}>تم</button></div>
  </Modal>
}

function EntryEditor({ row, save, done, close }: ActionProps & { row?: Entry }) {
  const [kind, setKind] = useState<string>(row?.kind ?? '')
  const [name, setName] = useState(row?.name ?? '')
  const [quantity, setQuantity] = useState(String(row?.quantity ?? ''))
  const [price, setPrice] = useState(String(row?.price ?? ''))
  const [notes, setNotes] = useState(row?.notes ?? '')
  const [attempted, setAttempted] = useState(false)
  const { busy, problem, perform } = useSaving()
  const qtyIssue = checkNumber(quantity, true, 99999.99)
  const priceIssue = checkNumber(price, false, 999999.99)
  const nameIssue = !name.trim() || /^(المجموع|الإجمالي|الاجمالي)$/.test(name.trim())
  const units = Number(decimal(quantity)), rate = Number(decimal(price))
  const amount = qtyIssue || priceIssue ? null : total(units, rate, 0)
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setAttempted(true)
    if (!kind || nameIssue || amount === null) {
      const form = e.currentTarget
      requestAnimationFrame(() => form.querySelector<HTMLElement>('.has-error .field')?.focus())
      return
    }
    void perform(async () => {
      await save(row ? 'PUT' : 'POST', { id: row?.id, revision: row?.revision, kind, name, quantity: units, price: rate, total: amount, notes: notes.trim() ? notes : null })
      done(row ? 'تم حفظ التعديلات' : 'تمت إضافة الحركة')
    })
  }
  return <Modal title={row ? 'تعديل الحركة' : 'إضافة حركة'} icon={row ? Pencil : PaintRoller} className="editor decor-editor" busy={busy} close={close}>
    <form noValidate onSubmit={submit}>
      <div className="modal-body">
        <div className="field-grid">
          <label className={'control wide' + (attempted && !kind ? ' has-error' : '')}><span>نوع الحركة <em>*</em></span>
            <Select label="نوع الحركة" value={kind} onChange={setKind} invalid={attempted && !kind}><option value="" disabled>اختر نوع الحركة</option><option value="work">إيراد عمل</option><option value="purchase">مشتريات</option></Select>
            {attempted && !kind && <small>حدّد نوع الحركة</small>}
          </label>
          <label className={'control wide' + (attempted && nameIssue ? ' has-error' : '')}><span>الاسم أو الوصف <em>*</em></span>
            <textarea className="field" rows={2} maxLength={500} value={name} onChange={e => setName(e.target.value)}/>
            {attempted && nameIssue && <small>أدخل اسمًا أو وصفًا، لا عنوان المجموع</small>}
          </label>
          <label className={'control' + (attempted && qtyIssue ? ' has-error' : '')}><span>الأمتار أو العدد <em>*</em></span>
            <input className="field" inputMode="decimal" dir="ltr" maxLength={15} value={quantity} onChange={e => setQuantity(e.target.value)}/>
            {attempted && qtyIssue && <small>{qtyIssue}</small>}
          </label>
          <label className={'control' + (attempted && priceIssue ? ' has-error' : '')}><span>سعر الوحدة <em>*</em></span>
            <input className="field" inputMode="decimal" dir="ltr" maxLength={15} value={price} onChange={e => setPrice(e.target.value)}/>
            {attempted && priceIssue && <small>{priceIssue}</small>}
          </label>
          <label className="control wide"><span>الملاحظات</span><textarea className="field" rows={2} maxLength={2000} value={notes} onChange={e => setNotes(e.target.value)}/></label>
        </div>
        <div className="calculation"><strong>المجموع</strong><bdi dir="ltr" aria-live="polite">{amount === null ? '—' : num(amount)}</bdi></div>
        {kind === 'purchase' && <p className="form-explainer"><Info/>تُخصم المشتريات من الإيرادات عند حساب الصافي.</p>}
        <Problem text={problem}/>
      </div>
      <div className="modal-actions"><SaveButton busy={busy} label={row ? 'حفظ التعديلات' : 'حفظ الحركة'}/><button type="button" className="btn secondary" disabled={busy} onClick={close}>إلغاء</button></div>
    </form>
  </Modal>
}

function ArchiveEntry({ row, close, save, done }: ActionProps & { row: Entry }) {
  const { busy, perform, problem } = useSaving()
  return <Modal title={row.archived ? 'استعادة الحركة' : 'أرشفة الحركة'} icon={row.archived ? ArchiveRestore : Archive} close={close} busy={busy} className="compact-modal delete-modal">
    <div className="modal-body"><h3>{row.name}</h3><p className="room-help">{row.archived ? 'ستعود الحركة إلى السجل وتدخل في مجاميعه.' : 'ستُستبعد الحركة من المجاميع. يمكنك استعادتها من الحركات المؤرشفة.'}</p><Problem text={problem}/></div>
    <div className="modal-actions"><button className="btn primary" disabled={busy} onClick={() => void perform(async () => {
      await save(row.archived ? 'PUT' : 'DELETE', { id: row.id, revision: row.revision, restore: row.archived })
      done(row.archived ? 'تمت استعادة الحركة' : 'تمت أرشفة الحركة')
    })}>{row.archived ? 'تأكيد الاستعادة' : 'تأكيد الأرشفة'}</button><button className="btn secondary" disabled={busy} onClick={close} data-initial>إلغاء</button></div>
  </Modal>
}

export function Decor({ notify }: { notify: (message: string) => void }) {
  const { data, save, error, retry } = useFreelance()
  const { busy, perform, problem } = useSaving()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [panel, setPanel] = useState<Panel | null>(null)
  if (!data) return <section role="status" className="panel empty-state">{error ? <><Problem text={error}/><button className="btn secondary" onClick={retry}><RotateCcw/>إعادة المحاولة</button></> : <><LoaderCircle className="animate-spin"/>تحميل أعمال الديكورات…</>}</section>
  const { jobs, source } = data
  const needle = searchText(query), archive = filter === 'archived'
  const rows = jobs.filter(row => row.archived === archive && (archive || !filter || row.kind === filter) && searchText(`${row.name} ${row.notes ?? ''}`).includes(needle))
  const s = breakdown(rows)
  const reset = () => { setFilter(''); setQuery('') }
  const view = (row: Entry) => setPanel({ type: 'view', row })
  const close = () => setPanel(null)
  const actions = { close, save, done(message: string) { if (panel?.type === 'edit' && !panel.row) reset(); close(); notify(message) } }
  return <div className="decor">
    <div className="page-heading decor-heading">
      <div className="page-title"><h1>أعمال الديكورات</h1><time><CalendarDays/>{today()}</time></div>
      <div className="heading-actions">
        <button className="btn secondary export-btn" title="تصدير الحركات المعروضة" aria-label="تصدير Excel" disabled={busy || !rows.length} onClick={() => void perform(async () => { await exportDecor(rows); notify('تم تجهيز ملف الديكورات') })}>{busy ? <LoaderCircle className="animate-spin"/> : <Download/>}<span>تصدير Excel</span></button>
        <button className="btn primary" onClick={() => setPanel({ type: 'edit' })}><Plus/>إضافة حركة</button>
      </div>
    </div>
    {error && <div role="alert" className="problem">{error}<button onClick={retry}>تحديث</button></div>}
    <Problem text={problem}/>
    <section className="room-summary decor-summary" aria-label="ملخص الحركات المعروضة">
      <div className="metric room-stat room-total"><PaintRoller className="room-watermark" aria-hidden="true"/>
        <div className="metric-head"><span className="metric-symbol"><Wallet/></span>إيرادات الأعمال</div>
        <div className="metric-value"><bdi dir="ltr">{num(s.revenue)}</bdi></div><small>عدد الأعمال: {num(s.count)}</small>
      </div>
      <div className="metric room-stat orange">
        <div className="metric-head"><span className="metric-symbol"><ShoppingBag/></span>المشتريات</div>
        <div className="metric-value"><bdi dir="ltr">{num(s.purchases)}</bdi></div><small>عدد المشتريات: {num(rows.length - s.count)}</small>
      </div>
      <div className="metric room-stat blue">
        <div className="metric-head"><span className="metric-symbol"><Scale/></span>الصافي</div>
        <div className="metric-value"><bdi dir="ltr">{num(s.net)}</bdi></div><small>بعد خصم المشتريات</small>
      </div>
    </section>
    <button className="room-audit" onClick={() => setPanel({ type: 'review' })}><FileSpreadsheet/><strong>مجموع الملف: <bdi>{num(source.audit.total)}</bdi></strong><span>يشمل إيرادات الأعمال وقيمة المشتريات معًا.</span><b>مراجعة ملف Excel<ChevronLeft/></b></button>
    <section className="panel room-journal" aria-label="حركات الديكورات">
      <div className="journal-heading">
        <div className="journal-title"><h2>{archive ? 'الحركات المؤرشفة' : 'سجل الأعمال الحرة'}<span className="count-badge">{num(rows.length)}</span></h2>{(needle || filter) && <button className="text-link" onClick={reset}>عرض الكل</button>}</div>
        <div className="tools">
          <label className="searchbox"><Search/><input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="بحث في السجل..." aria-label="البحث في الاسم والملاحظات"/>{query && <button className="icon-btn" aria-label="مسح البحث" onClick={() => setQuery('')}><X/></button>}</label>
          <label className="room-filter"><ListFilter/><Select value={filter} label="تصفية الحركات" onChange={setFilter}><option value="">كل الحركات</option><option value="work">الأعمال</option><option value="purchase">المشتريات</option><option value="archived">المؤرشفة</option></Select></label>
        </div>
      </div>
      {!rows.length ? <div className="empty-state"><PaintRoller/><h3>لا توجد حركات مطابقة</h3>{(needle || filter) && <button className="btn secondary" onClick={reset}>عرض كل الحركات</button>}</div> : <div className="table-scroll">
        <table className="room-table decor-table">
          <thead><tr><th>النوع</th><th>الاسم أو الوصف</th><th>الأمتار أو العدد</th><th>سعر الوحدة</th><th>المجموع</th><th>الملاحظات</th><th><span className="sr-only">الخيارات</span></th></tr></thead>
          <tbody>{rows.map(row => <tr key={row.id} data-kind={row.kind} onClick={() => view(row)}>
            <td data-field="النوع"><Kind row={row}/></td>
            <td><button className="row-name">{row.name}</button></td>
            <td data-field="الأمتار أو العدد"><bdi>{num(row.quantity)}</bdi></td>
            <td data-field="سعر الوحدة"><bdi>{num(row.price)}</bdi></td>
            <td data-field="المجموع" className="total-col"><bdi>{num(row.total)}</bdi></td>
            <td className="decor-note" data-field="الملاحظات">{row.notes ? <span className="short-note" title={row.notes}>{row.notes}</span> : <span className="dash">—</span>}</td>
            <td><Popup className="icon-btn more" aria-label={`خيارات ${row.name}`} trigger={<Ellipsis/>}>{dismiss => <>
              <button onClick={() => { dismiss(); view(row) }}><FileText/>عرض التفاصيل</button>
              {!row.archived && <button onClick={() => { dismiss(); setPanel({ type: 'edit', row }) }}><Pencil/>تعديل الحركة</button>}
              <button onClick={() => { dismiss(); setPanel({ type: 'archive', row }) }}>{row.archived ? <><ArchiveRestore/>استعادة الحركة</> : <><Archive/>أرشفة الحركة</>}</button>
            </>}</Popup></td>
          </tr>)}</tbody>
          <tfoot><tr><th colSpan={4}>مجموع الحركات المعروضة</th><td>{num(s.gross)}</td><td colSpan={2}/></tr></tfoot>
        </table>
      </div>}
    </section>
    {panel?.type === 'review' && <Review source={source} close={close}/>}
    {panel?.type === 'edit' && <EntryEditor row={panel.row} {...actions}/>}
    {panel?.type === 'archive' && <ArchiveEntry row={panel.row} {...actions}/>}
    {panel?.type === 'view' && <Modal title="تفاصيل الحركة" close={close} icon={FileText} className="room-view decor-detail">
      <div className="modal-body">
        <div className="detail-name"><Kind row={panel.row}/>{panel.row.sheet_row && <small>صف Excel: {panel.row.sheet_row}</small>}</div>
        <h3>{panel.row.name}</h3>
        <dl className="detail-grid"><div><dt>الأمتار أو العدد</dt><dd>{num(panel.row.quantity)}</dd></div><div><dt>سعر الوحدة</dt><dd>{num(panel.row.price)}</dd></div>
          <div className="wide"><dt>الملاحظات</dt><dd>{panel.row.notes ?? '—'}</dd></div>
        </dl>
        <div className="calculation"><strong>{panel.row.kind === 'purchase' ? 'قيمة المشتريات' : 'إيراد العمل'}</strong><bdi dir="ltr">{num(panel.row.total)}</bdi></div>
        {panel.row.sheet_row === source.audit.review.row && <p className="form-explainer"><Info/>{source.audit.review.text}</p>}
      </div>
      <div className="modal-actions">{!panel.row.archived && <button className="btn primary" onClick={() => setPanel({ type: 'edit', row: panel.row })}><Pencil/>تعديل الحركة</button>}<button className="btn secondary" onClick={close}>إغلاق</button></div>
    </Modal>}
  </div>
}
