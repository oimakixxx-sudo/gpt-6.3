import { useState } from 'react'
import { ArrowLeft, CheckCheck, Pencil, Plus, Power, Search, Store, UserRoundCheck } from 'lucide-react'
import { num, searchText, sum, type Job, type Ledger, type Shop } from '../lib/model'
import { Modal, Problem, SaveButton, Select } from './Primitives'
import { useSaving } from '../lib/saving'

export function Shops({ ledger, edit, assign }: { ledger: Ledger; edit: (s?: Shop, toggle?: boolean) => void; assign: (jobs: Job[]) => void }) {
  const [query, setQuery] = useState('')
  const found = ledger.shops.filter(s => searchText(s.name).includes(searchText(query)))
  const unassigned = ledger.jobs.filter(j => !j.shop_id)
  return <>
    <div className="page-heading"><h1>المحلات والجهات</h1><button className="btn primary" onClick={() => edit()}><Plus/>إضافة محل</button></div>
    <div className="shops-search"><label className="searchbox"><Search/><input type="search" placeholder="البحث عن محل أو جهة..." aria-label="البحث عن محل أو جهة" value={query} onChange={e => setQuery(e.target.value)}/></label></div>
    {!found.length && <div className="panel empty-state">لا توجد محلات مطابقة.</div>}
    <div className="shop-cards">{found.map(s => {
      const total = sum(ledger.jobs.filter(j => j.shop_id === s.id))
      return <article className="panel shop-card" key={s.id}>
        <div className="shop-line"><div className="shop-symbol"><Store/></div><h2><a href={`#shops/${s.id}`}>{s.name}</a></h2><span className={'shop-status ' + (!s.active ? 'paused' : '')}>{s.active ? 'نشط' : 'متوقف'}</span></div>
        <dl><div><dt>عدد الأعمال</dt><dd>{num(total.count)}</dd></div><div><dt>إجمالي الأمتار</dt><dd>{num(total.meters)}</dd></div><div><dt>الإجمالي</dt><dd>{num(total.amount)}</dd></div></dl>
        <div className="shop-actions"><span>فتح الملف <ArrowLeft size={16}/></span><button className="icon-btn" title="تعديل المحل" aria-label={'تعديل ' + s.name} onClick={() => edit(s)}><Pencil/></button>
          <button className="icon-btn" title={s.active ? 'إيقاف المحل' : 'تفعيل المحل'} aria-label={(s.active ? 'إيقاف ' : 'تفعيل ') + s.name} onClick={() => edit(s, true)}><Power/></button></div>
      </article>
    })}</div>
    {unassigned.length > 0 && !query.trim() && <section className="panel pending-shops">
      <div><h2>أعمال دون جهة محددة<span className="count-badge">{num(unassigned.length)}</span></h2>
        <p>تظهر في الإجمالي العام فقط. راجعها قبل تعيين المحل دون تغيير مبالغها.</p></div>
      <button className="btn mint-btn" onClick={() => assign(unassigned)}><UserRoundCheck/>مراجعة الأعمال</button>
    </section>}
  </>
}
export function ShopEditor({ shop, toggle, close, save }: { shop?: Shop; toggle?: boolean; close: () => void; save: (value: { name: string; active: boolean }) => Promise<void> }) {
  const [name, setName] = useState(shop?.name ?? '')
  const { busy, perform, problem } = useSaving()
  const action = shop?.active ? 'إيقاف المحل' : 'تفعيل المحل'
  return <Modal className="compact-modal" title={toggle ? action : shop ? 'تعديل المحل أو الجهة' : 'إضافة محل أو جهة'} icon={Store} close={close} busy={busy}>
    <form onSubmit={e => { e.preventDefault(); void perform(() => save({ name: name.trim(), active: toggle ? !shop?.active : shop?.active ?? true })) }}>
      <div className="modal-body">
        {toggle ? <p>{shop?.active ? `سيُحتفظ بجميع أعمال «${name}» وأسعاره وتقاريره، ولن يكون متاحًا للأعمال الجديدة حتى تعيد تفعيله.` : `سيصبح «${name}» متاحًا لتسجيل أعمال جديدة.`}</p> :
          <label className="control"><span>اسم المحل أو الجهة</span><input className="field" data-initial required maxLength={80} pattern=".*\S.*" value={name} onChange={e => setName(e.target.value)} placeholder="أدخل الاسم"/></label>}
        <Problem text={problem}/>
      </div>
      <div className="modal-actions"><SaveButton danger={toggle && shop?.active} busy={busy} label={toggle ? action : shop ? 'حفظ التعديلات' : 'حفظ المحل'}/><button className="btn secondary" disabled={busy} type="button" onClick={close}>إلغاء</button></div>
    </form>
  </Modal>
}

export function Assignment({ shops, jobs, close, save, individual }: { shops: Shop[]; jobs: Job[]; close: () => void; save: (id: number, selected: Job[]) => Promise<void>; individual?: boolean }) {
  const [shop, setShop] = useState('')
  const [query, setQuery] = useState('')
  const [checked, setChecked] = useState<Set<number>>(() => new Set(individual ? jobs.map(j => j.id) : []))
  const [review, setReview] = useState(false)
  const { busy, perform, problem } = useSaving()
  const selected = jobs.filter(j => checked.has(j.id))
  const shown = review ? selected : jobs.filter(j => searchText(j.name).includes(searchText(query)))
  const all = shown.length > 0 && shown.every(j => checked.has(j.id))
  const choose = (items: Job[], enabled: boolean) => {
    const next = new Set(checked)
    for (const job of items) { if (enabled) next.add(job.id); else next.delete(job.id) }
    setChecked(next)
  }
  return <Modal title={review ? 'مراجعة التعيين' : 'تعيين محل للأعمال'} icon={UserRoundCheck} close={close} busy={busy} className="assignment">
    <div className="modal-body">
      {review ? <p className="assign-review">تعيين <b>{selected.length}</b> من الأعمال إلى <b>{shops.find(s => String(s.id) === shop)?.name}</b> بإجمالي <bdi>{num(sum(selected).amount)}</bdi></p> : <>
        <label className="control"><span>المحل أو الجهة</span><Select value={shop} label="المحل أو الجهة" onChange={setShop}><option value="">اختر محلًا نشطًا</option>{shops.filter(s => s.active).map(s => <option value={s.id} key={s.id}>{s.name}</option>)}</Select></label>
        {!individual && <div className="assignment-tools"><label className="searchbox"><Search/><input value={query} placeholder="البحث باسم العميل" aria-label="البحث باسم العميل" onChange={e => setQuery(e.target.value)}/></label><label><input type="checkbox" checked={all} onChange={() => choose(shown, !all)}/> تحديد الكل</label></div>}
      </>}
      <div className="assignment-rows">{shown.map(row => <label key={row.id}>
        {!review && <input type="checkbox" checked={checked.has(row.id)} onChange={e => choose([row], e.target.checked)}/>}
        <span>{row.name}<small>{row.type.name} · {num(row.meters)} متر{row.area ? ` · ${row.area.name}` : ''}</small></span><bdi>{num(row.total)}</bdi>
      </label>)}{!shown.length && <p>لا توجد أعمال مطابقة</p>}</div>
      <p className="form-explainer">{shops.some(s => s.active) ? 'تبقى الأسعار والمبالغ والملاحظات المحفوظة كما هي، حتى لو كان للمحل أسعار خاصة.' : 'فعّل محلًا أو أضف جهة جديدة أولًا من المحلات والجهات.'}</p>
      <Problem text={selected.length > 250 ? 'الحد الأقصى للدفعة ٢٥٠ عملًا' : problem}/>
    </div>
    <div className="modal-actions"><button className="btn primary" disabled={busy || !shop || !selected.length || selected.length > 250} onClick={() => review ? void perform(() => save(Number(shop), selected)) : setReview(true)}><CheckCheck/>{review ? 'تأكيد التعيين' : `مراجعة (${selected.length})`}</button>
      <button className="btn secondary" onClick={() => review ? setReview(false) : close()} disabled={busy}>{review ? 'رجوع' : 'إلغاء'}</button></div>
  </Modal>
}
