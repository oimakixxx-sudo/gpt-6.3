import { useState, type FormEvent, type ReactNode } from 'react'
import { Copy, FileText, Info, MapPin, Pencil, Plus, Printer, Tag, Trash2 } from 'lucide-react'
import { checkNumber, decimal, num, total, type Fields, type Job, type Ledger, type Rate, type RateKind, type Shop } from '../lib/model'
import { forShop } from '../lib/scope'
import { useSaving } from '../lib/saving'
import { Modal, Problem, SaveButton, Select, TypeChip } from './Primitives'

interface DialogProps { close: () => void }
function Field({ title, children, issue, wide, required }: { title: string; children: ReactNode; issue?: string; wide?: boolean; required?: boolean }) {
  return <label className={'control' + (wide ? ' wide' : '') + (issue ? ' has-error' : '')}><span>{title}{required && <em> *</em>}</span>{children}{issue && <small role="alert">{issue}</small>}</label>
}
function DecimalInput({ value, set, unit, disabled, hint = '0' }: { value: string; set: (v: string) => void; unit?: string; disabled?: boolean; hint?: string }) {
  return <span className="decimal-wrap"><input className="field" type="text" inputMode="decimal" dir="ltr" autoComplete="off" value={value} placeholder={hint} disabled={disabled} onChange={e => set(e.target.value)} maxLength={17}/>{unit && <span>{unit}</span>}</span>
}
export function JobEditor({ initial, mode, ledger, close, save }: DialogProps & { initial?: Partial<Fields>; mode: 'edit' | 'new' | 'copy'; ledger: Ledger; save: (data: Fields) => Promise<void> }) {
  const oldShop = ledger.shops.find(s => s.id === initial?.shop_id)
  const unassigned = mode === 'edit' && !initial?.shop_id
  const [data, set] = useState({
    shop: mode === 'copy' && !oldShop?.active ? '' : String(initial?.shop_id ?? ''), date: mode === 'edit' ? initial?.work_date || '' : '',
    name: initial?.name || '', meters: String(initial?.meters ?? ''), type: String(initial?.type_id ?? ''),
    price: String(initial?.meter_price ?? ''), area: String(initial?.area_id ?? ''), transport: String(initial?.transport ?? 0),
    notes: initial?.notes || '', extra: initial?.extra ? String(initial.extra) : '', extraNotes: initial?.extra_notes || '',
  })
  const [attempted, setAttempted] = useState(false)
  const { busy, problem, perform } = useSaving()
  const guide = forShop(ledger, Number(data.shop))
  const chooseShop = (shop: string) => {
    if (mode === 'edit') { set({ ...data, shop }); return }
    const prices = forShop(ledger, Number(shop))
    set({ ...data, shop, price: String(prices.types.find(t => t.id === Number(data.type))?.price ?? ''),
      transport: data.area ? String(prices.areas.find(a => a.id === Number(data.area))?.price ?? 0) : data.transport })
  }
  const errors = {
    shop: data.shop || unassigned ? '' : 'اختر المحل أو الجهة',
    name: data.name.trim() ? '' : 'أدخل الاسم', meters: checkNumber(data.meters, true, 99999.99),
    type: data.type ? '' : 'اختر نوع الستارة', price: data.type ? checkNumber(data.price, true) : '',
    transport: checkNumber(data.transport || '0'), extra: checkNumber(data.extra || '0'),
  }
  const issue = (key: keyof typeof errors) => attempted ? errors[key] : undefined
  const meters = errors.meters ? 0 : Number(decimal(data.meters))
  const price = errors.price ? 0 : Number(decimal(data.price))
  const fee = errors.transport ? 0 : Number(decimal(data.transport))
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setAttempted(true)
    if (Object.values(errors).some(Boolean)) {
      const form = e.currentTarget
      requestAnimationFrame(() => form.querySelector<HTMLElement>('.has-error .field')?.focus())
      return
    }
    void perform(() => save({ shop_id: data.shop ? Number(data.shop) : null, work_date: data.date || null, name: data.name.trim(), meters, type_id: Number(data.type), meter_price: price,
      area_id: data.area ? Number(data.area) : null, transport: fee, notes: data.notes, extra: Number(decimal(data.extra)), extra_notes: data.extraNotes }))
  }
  const heading = mode === 'new' ? 'إضافة عمل جديد' : mode === 'edit' ? 'تعديل العمل' : 'تكرار العمل'
  return <Modal className="editor" title={heading} close={close} busy={busy} icon={mode === 'edit' ? Pencil : mode === 'new' ? Plus : Copy}>
    <form noValidate onSubmit={submit}>
      <div className="modal-body">
        <div className="field-grid">
          <Field title="المحل أو الجهة" required={!unassigned} issue={issue('shop')}><Select label="المحل أو الجهة" value={data.shop} onChange={chooseShop}>
            <option value="" disabled={!unassigned}>{unassigned ? 'غير محدد' : 'اختر المحل أو الجهة'}</option>
            {ledger.shops.filter(s => s.active || (mode === 'edit' && s.id === initial?.shop_id)).map(s => <option key={s.id} value={s.id}>{s.name}{!s.active && ' (متوقف)'}</option>)}
          </Select></Field>
          <Field title="تاريخ العمل (اختياري)"><input className="field" type="date" min="0001-01-01" max="9999-12-31" value={data.date} onChange={e => set({ ...data, date: e.target.value })}/></Field>
          <Field title="اسم العميل" required issue={issue('name')}><input className="field" value={data.name} onChange={e => set({ ...data, name: e.target.value })} placeholder="اسم العميل" autoComplete="off" data-initial={data.shop ? true : undefined} maxLength={120}/></Field>
          <Field title="عدد الأمتار" required issue={issue('meters')}><DecimalInput value={data.meters} unit="متر" hint="0.00" set={meters => set({ ...data, meters })}/></Field>
          <Field title="نوع الستارة" required issue={issue('type')}><Select label="نوع الستارة" value={data.type} onChange={type => set({ ...data, type, price: String(guide.types.find(t => String(t.id) === type)?.price ?? '') })}>
            <option value="">اختر النوع</option>{ledger.types.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select></Field>
          <Field title="سعر المتر" required issue={issue('price')}><DecimalInput value={data.price} disabled={!data.type} set={price => set({ ...data, price })}/></Field>
          <Field title="المنطقة"><Select label="المنطقة" value={data.area} onChange={area => set({ ...data, area, transport: String(guide.areas.find(r => String(r.id) === area)?.price ?? 0) })}>
            <option value="">دون منطقة</option>{ledger.areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select></Field>
          <Field title="المواصلات" issue={issue('transport')}><DecimalInput value={data.transport} set={transport => set({ ...data, transport })}/></Field>
          <Field title="الملاحظات" wide><textarea className="field" rows={2} maxLength={1500} value={data.notes} onChange={e => set({ ...data, notes: e.target.value })} placeholder="أدخل ملاحظات العمل"/></Field>
          <Field title="المبلغ الإضافي" issue={issue('extra')}><DecimalInput value={data.extra} set={extra => set({ ...data, extra })}/></Field>
          <Field title="ملاحظات الإضافي"><textarea className="field small-text" rows={1} maxLength={1500} value={data.extraNotes} onChange={e => set({ ...data, extraNotes: e.target.value })} placeholder="تفاصيل الإضافي"/></Field>
        </div>
        {mode === 'edit' && String(initial?.shop_id ?? '') !== data.shop && <p className="form-explainer"><Info/>نقل العمل لا يغيّر سعره أو مواصلاته.</p>}
        <div className="calculation"><div><strong>الإجمالي {ledger.settings.currency}</strong><bdi dir="ltr">{num(meters)} × {num(price)} + {num(fee)}</bdi></div><bdi dir="ltr" aria-live="polite">{num(total(meters, price, fee))}</bdi></div>
        <p className="form-explainer"><Info/>لا يدخل المبلغ الإضافي في حساب الإجمالي.</p>
        <Problem text={problem}/>
      </div>
      <div className="modal-actions"><SaveButton busy={busy} label={mode === 'edit' ? 'حفظ التعديلات' : 'حفظ العمل'}/><button type="button" className="btn secondary" onClick={close} disabled={busy}>إلغاء</button></div>
    </form>
  </Modal>
}

export function JobDetails({ job, currency, close, open, print }: DialogProps & { job: Job; currency: string; open: (kind: 'edit' | 'delete', job: Job) => void; print: () => void }) {
  return <Modal title="تفاصيل العمل" close={close} icon={FileText} className="details">
    <div className="modal-body">
      <div className="detail-name"><h3>{job.name}</h3><TypeChip type={job.type}/></div>
      <dl className="detail-grid">
        <div><dt>المحل أو الجهة</dt><dd>{job.shop?.name ?? 'غير محدد'}</dd></div>
        <div><dt>تاريخ العمل</dt><dd>{job.work_date ?? '—'}</dd></div>
        <div><dt>عدد الأمتار</dt><dd>{num(job.meters)} متر</dd></div>
        <div><dt>سعر المتر</dt><dd>{num(job.meter_price)}</dd></div>
        <div><dt>المنطقة</dt><dd>{job.area?.name || '—'}</dd></div>
        <div><dt>المواصلات</dt><dd>{num(job.transport)}</dd></div>
        <div className="wide"><dt>الملاحظات</dt><dd>{job.notes || '—'}</dd></div>
        <div><dt>المبلغ الإضافي</dt><dd>{num(job.extra)}</dd></div><div><dt>ملاحظات الإضافي</dt><dd>{job.extra_notes || '—'}</dd></div>
      </dl>
      <div className="calculation"><div><strong>الإجمالي {currency}</strong><bdi dir="ltr">{num(job.meters)} × {num(job.meter_price)} + {num(job.transport)}</bdi></div><bdi dir="ltr">{num(job.total)}</bdi></div>
      <p className="form-explainer"><Info/>الإجمالي يشمل المواصلات ولا يشمل الإضافي.</p>
    </div>
    <div className="modal-actions"><button className="btn primary" onClick={() => open('edit', job)}><Pencil/>تعديل العمل</button><button className="btn secondary" onClick={print}><Printer/>طباعة</button><button className="icon-btn destructive push" aria-label="حذف العمل" title="حذف العمل" onClick={() => open('delete', job)}><Trash2/></button></div>
  </Modal>
}

export function RateEditor({ group, item, shop, linked, save, close }: DialogProps & { group: RateKind; item?: Rate; shop?: Shop; linked: boolean; save: (draft: Pick<Rate, 'name' | 'price'>, reset?: boolean) => Promise<void> }) {
  const [name, setName] = useState(item?.name || '')
  const [price, setPrice] = useState(String(item?.price ?? ''))
  const [attempted, setAttempted] = useState(false)
  const { busy, problem, perform } = useSaving()
  const type = group === 'types'
  const priceIssue = checkNumber(price, type)
  return <Modal title={shop ? `تخصيص سعر ${shop.name}` : type ? item ? 'تعديل نوع الستارة' : 'إضافة نوع ستارة' : item ? 'تعديل المنطقة' : 'إضافة منطقة'} icon={type ? Tag : MapPin} close={close} busy={busy} className="compact-modal">
    <form noValidate onSubmit={e => {
      e.preventDefault(); setAttempted(true)
      if (!name.trim() || priceIssue) return
      void perform(() => save({ name: name.trim(), price: Number(decimal(price)) }))
    }}>
      <div className="modal-body space-y-4">
        <Field title={type ? 'اسم النوع' : 'اسم المنطقة'} required issue={attempted && !name.trim() ? 'أدخل الاسم' : ''}><input className="field" value={name} disabled={!!shop || linked} autoComplete="off" data-initial onChange={e => setName(e.target.value)} maxLength={80}/></Field>
        <Field title={type ? 'سعر المتر' : 'تكلفة المواصلات'} required issue={attempted ? priceIssue : ''}><DecimalInput value={price} set={setPrice}/></Field>
        {shop && item && <div className="common-row">السعر المشترك: {num(item.common!)}{!!item.override_revision && <button type="button" disabled={busy} onClick={() => void perform(() => save(item, true))}>العودة للسعر المشترك</button>}</div>}
        {item && <p className="form-explainer"><Info/>{linked && !shop ? 'الاسم مرتبط بأعمال سابقة ولا يمكن تغييره. ' : ''}لن تتغيّر أسعار الأعمال السابقة.</p>}
        <Problem text={problem}/>
      </div>
      <div className="modal-actions"><SaveButton busy={busy} label={item ? 'حفظ التعديلات' : 'إضافة'}/><button type="button" className="btn secondary" onClick={close} disabled={busy}>إلغاء</button></div>
    </form>
  </Modal>
}

export function DeleteDialog({ title, name, action, close, recoverable }: DialogProps & { title: string; name: string; action: () => Promise<void>; recoverable?: boolean }) {
  const { busy, problem, perform } = useSaving()
  return <Modal title={title} icon={Trash2} close={close} busy={busy} className="compact-modal delete-modal">
    <form onSubmit={e => { e.preventDefault(); void perform(action) }}>
      <div className="modal-body"><p>هل تريد حذف <strong>«{name}»</strong>؟ {recoverable ? 'سيُؤرشف العمل وتُحفظ نسخة قابلة للاستعادة من الإعدادات.' : 'لا يمكن حذف البنود المرتبطة بأعمال أو أسعار خاصة.'}</p><Problem text={problem}/></div>
      <div className="modal-actions"><SaveButton busy={busy} danger label="تأكيد الحذف"/><button className="btn secondary" type="button" data-initial onClick={close} disabled={busy}>إلغاء</button></div>
    </form>
  </Modal>
}
