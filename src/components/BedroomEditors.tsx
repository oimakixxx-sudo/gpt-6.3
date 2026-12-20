import { useState, type FormEvent } from 'react'
import { Archive, ArchiveRestore, BedDouble, Check, ImagePlus, Info, Pencil, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { checkNumber, decimal, digits, num, type Shop } from '../lib/model'
import { useSaving } from '../lib/saving'
import { amount, display, partKeys, parts, photoUrl, readImage, savePhoto, type BedroomJob, type BedroomRate, type Change, type Part, type Rates } from '../lib/bedrooms'
import { Modal, Problem, SaveButton, Select } from './Primitives'

interface Actions { close: () => void; change: Change; notify: (text: string) => void }
const str = (n?: number | null) => String(n ?? '')
const money = (text: string) => text.trim() && !checkNumber(text, false, 999999999.99) ? Number(decimal(text)) : null
function integer(text: string, max: number) {
  const value = digits(text).trim()
  return /^\d+$/.test(value) && Number(value) > 0 && Number(value) <= max ? Number(value) : null
}
const rateLabel = (key: Part) => key === 'price' ? 'سعر الوحدة' : `معدل ${parts[key]}`
function rateInputs(row?: Rates) {
  return { wrapping: str(row?.wrapping_rate), upholstery: str(row?.upholstery_rate), price: str(row?.price_rate) }
}
function asRates(r: Record<Part, string>) {
  return { wrapping_rate: money(r.wrapping), upholstery_rate: money(r.upholstery), price_rate: money(r.price) }
}
interface InputProps { label: string; value: string; set: (v: string) => void; attempted: boolean; disabled?: boolean; error?: string; integerOnly?: boolean; compact?: boolean }
function NumberField({ label, value, set, attempted, disabled, error, integerOnly, compact }: InputProps) {
  const issue = attempted && (error || (!integerOnly && !disabled && value.trim() && checkNumber(value, false, 999999999.99)))
  return <label className={'control' + (issue ? ' has-error' : '')}>
    <span className={compact ? 'sr-only' : ''}>{label}</span>
    <input className="field" dir="ltr" autoComplete="off" aria-label={label} aria-invalid={!!issue} inputMode={integerOnly ? 'numeric' : 'decimal'} disabled={disabled} maxLength={17} value={value} onChange={e => set(e.target.value)} placeholder="—"/>
    {issue && <small role="alert">{issue}</small>}
  </label>
}

export function BedroomEditor({ job, shops, rates, recovered, close, change, notify }: Actions & { job?: BedroomJob; shops: Shop[]; rates: BedroomRate[]; recovered?: string | null }) {
  const [name, setName] = useState(job?.name ?? '')
  const [reference, setReference] = useState(str(job?.reference))
  const [shop, setShop] = useState(str(job?.shop_id))
  const [units, setUnits] = useState(str(job?.quantity))
  const [rate, setRate] = useState(() => rateInputs(job))
  const [direct, setDirect] = useState({ wrapping: str(job?.wrapping), upholstery: str(job?.upholstery), price: str(job?.price) })
  const [transport, setTransport] = useState(str(job?.transport))
  const [notes, setNotes] = useState(job?.notes ?? '')
  const [photos, setPhotos] = useState(job?.photos ?? [])
  const [attempted, setAttempted] = useState(false)
  const { busy, problem, perform } = useSaving()
  const quantity = integer(units, 999999)
  const usesRate = (key: Part) => !!rate[key].trim()
  const needsUnits = partKeys.some(usesRate)
  const unitError = !quantity && (units.trim() || needsUnits) ? 'أدخل عددًا صحيحًا من 1 إلى 999,999' : ''
  const ref = integer(reference, 999999999)
  const refError = reference.trim() && !ref ? 'أدخل رقمًا صحيحًا حتى 9 خانات' : ''
  const line = (key: Part) => {
    if (!usesRate(key)) return money(direct[key])
    const value = money(rate[key])
    return value === null || quantity === null ? null : Math.round(value * 100) * quantity / 100
  }
  const excessive = (key: Part) => (line(key) ?? 0) > 999999999.99
  const fields = { wrapping: line('wrapping'), upholstery: line('upholstery'), price: line('price'), transport: money(transport) }
  const invalid = partKeys.some(key => excessive(key) || (usesRate(key) ? money(rate[key]) === null : direct[key].trim() && line(key) === null)) || (transport.trim() && fields.transport === null)
  const apply = (value: string) => {
    const preset = rates.find(r => String(r.id) === value)
    if (preset) setRate(rateInputs(preset))
  }
  const attach = (files: File[]) => void perform(async () => {
    if (photos.length + files.length > 6) throw new Error('يمكن إرفاق ست صور كحد أقصى.')
    const next: string[] = []
    for (const file of files) {
      if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 2097152) throw new Error('اختر صور JPEG أو PNG أو WebP حتى 2 ميغابايت للصورة.')
      const image = new Image()
      image.src = await readImage(file)
      try { await image.decode() } catch { throw new Error('ملف الصورة غير صالح.') }
      next.push(image.src)
    }
    setPhotos([...new Set([...photos, ...next])])
  })
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setAttempted(true)
    if (!name.trim() || invalid || unitError || refError) {
      const form = e.currentTarget
      requestAnimationFrame(() => form.querySelector<HTMLElement>('.has-error .field:not(:disabled)')?.focus())
      return
    }
    void perform(async () => {
      const saved = await Promise.all(photos.map(savePhoto))
      await change('bedrooms', job ? 'PUT' : 'POST', {
        id: job?.id, revision: job?.revision, name: job?.name === name ? name : name.trim(), reference: ref,
        quantity, shop_id: shop ? Number(shop) : null, ...asRates(rate), ...fields, notes: notes.trim() ? notes : null, photos: saved,
      })
      close(); notify(job ? 'تم حفظ تعديلات التشطيب' : 'تمت إضافة عمل التشطيب')
    })
  }
  return <Modal title={job ? 'تعديل عمل التشطيب' : 'إضافة عمل تشطيب'} icon={job ? Pencil : BedDouble} className="editor room-editor" busy={busy} close={close}>
    <form onSubmit={submit} noValidate>
      <div className="modal-body">
        <div className="field-grid">
          <label className={'wide control' + (attempted && !name.trim() ? ' has-error' : '')}><span>الاسم أو الوصف <em>*</em></span>
            <input data-initial className="field" value={name} placeholder="اكتب اسم العميل أو وصف العمل" maxLength={500} onChange={e => setName(e.target.value)}/>
            {attempted && !name.trim() && <small role="alert">أدخل الاسم أو الوصف</small>}
          </label>
          <NumberField label="الرقم" integerOnly value={reference} set={setReference} attempted={attempted} error={refError}/>
          <label className="control"><span>المحل أو الجهة (اختياري)</span><Select value={shop} label="المحل أو الجهة" onChange={setShop}><option value="">غير محدد</option>{shops.filter(s => s.active || job?.shop_id === s.id).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></label>
          <NumberField label="العدد" integerOnly value={units} set={setUnits} attempted={attempted} error={unitError}/>
          <NumberField label="المواصلات" value={transport} set={setTransport} attempted={attempted}/>
        </div>
        <p className="form-explainer"><Info/>أدخل المبلغ مباشرةً أو اكتب معدّل الوحدة ليُضرب في العدد بدل المبلغ المباشر. تُضاف المواصلات مرة واحدة.</p>
        {rates.length > 0 && <div className="room-presets"><Select value="" label="تطبيق معدلات محفوظة" onChange={apply}><option value="" disabled>تطبيق معدلات محفوظة</option>{rates.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></div>}
        <div className="room-lines">
          <span>البند</span><span>معدل الوحدة</span><span>المبلغ</span>
          {partKeys.map(k => <div className="room-calc-line" key={k}><strong>{parts[k]}</strong>
            <NumberField compact label={rateLabel(k)} value={rate[k]} set={v => setRate({ ...rate, [k]: v })} attempted={attempted} error={excessive(k) ? 'المبلغ كبير جدًا' : ''}/>
            <NumberField compact label={`مبلغ ${parts[k]}`} disabled={usesRate(k)} value={usesRate(k) ? str(line(k)) : direct[k]} set={v => setDirect({ ...direct, [k]: v })} attempted={attempted}/>
          </div>)}
        </div>
        <label className="control"><span>الملاحظات</span><textarea className="field" rows={2} maxLength={2000} value={notes} onChange={e => setNotes(e.target.value)}/></label>
        <div className="room-attachments"><strong>الصور</strong>{photos.length < 6 && <label className="btn mint-btn"><ImagePlus/>إرفاق صور<input className="sr-only" aria-label="إرفاق صور" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={e => { const files = Array.from(e.target.files ?? []); e.target.value = ''; if (files.length) attach(files) }}/></label>}</div>
        {photos.length > 0 && <div className="room-previews">{photos.map((file, i) => <div key={file.slice(-70) + i}><img src={file.startsWith('data:') ? file : photoUrl(file)} alt={`صورة ${i + 1}`}/><button type="button" disabled={busy} aria-label={`إزالة الصورة ${i + 1}`} onClick={() => setPhotos(photos.filter(p => p !== file))}><X/></button></div>)}</div>}
        {recovered && !photos.includes(recovered) && <div className="room-candidate"><img src={photoUrl(recovered)} alt="صورة الملف المستخرجة"/><span>صورة مستخرجة من ملف Excel، غير معتمدة.</span><button type="button" disabled={photos.length >= 6} className="text-link" onClick={() => setPhotos([...photos, recovered])}>إرفاقها</button></div>}
        <div className="calculation"><strong>إجمالي العمل</strong><bdi dir="ltr" aria-live="polite">{invalid || unitError ? '—' : display(amount(fields))}</bdi></div>
        <Problem text={problem}/>
      </div>
      <div className="modal-actions"><SaveButton label={job ? 'حفظ التعديلات' : 'حفظ العمل'} busy={busy}/><button className="btn secondary" type="button" disabled={busy} onClick={close}>إلغاء</button></div>
    </form>
  </Modal>
}

export function BedroomRates({ rates, change, close, notify }: Actions & { rates: BedroomRate[] }) {
  const [editing, setEditing] = useState<BedroomRate>()
  const [name, setName] = useState('')
  const [values, setValues] = useState(rateInputs)
  const [attempted, setAttempted] = useState(false)
  const [removing, setRemoving] = useState<BedroomRate>()
  const { busy, problem, perform } = useSaving()
  const select = (rate?: BedroomRate) => {
    setEditing(rate); setName(rate?.name ?? ''); setValues(rateInputs(rate)); setAttempted(false); setRemoving(undefined)
  }
  const empty = !partKeys.some(key => values[key].trim())
  return <Modal title="معدلات تشطيب غرف النوم" icon={SlidersHorizontal} busy={busy} close={close} className="room-rates">
    <form noValidate onSubmit={e => {
      e.preventDefault(); setAttempted(true)
      if (removing || empty || !name.trim() || partKeys.some(k => values[k].trim() && money(values[k]) === null)) return
      void perform(async () => {
        await change('bedroom-rates', editing ? 'PUT' : 'POST', { id: editing?.id, revision: editing?.revision, name, ...asRates(values) })
        select(); notify('تم حفظ المعدلات')
      })
    }}>
      <div className="modal-body">
        <p className="room-help">لم يحدّد الملف معدلات للوحدة. يمكنك حفظ معدلات هنا واختيارها يدويًا عند تسجيل عمل. لا يغيّر التعديل أو الحذف أي مبلغ مسجّل.</p>
        {rates.map(r => <div key={r.id} className="room-rate-item">
          {removing?.id === r.id ? <><span>حذف «{r.name}»؟</span><button type="button" className="btn danger" disabled={busy} onClick={() => void perform(async () => { await change('bedroom-rates', 'DELETE', { id: r.id, revision: r.revision }); select(); notify('تم حذف المعدلات') })}>تأكيد الحذف</button><button type="button" className="icon-btn" aria-label="إلغاء الحذف" onClick={() => setRemoving(undefined)}><X/></button></> : <>
            <span><b>{r.name}</b><small>{partKeys.filter(k => r[`${k}_rate`] !== null).map(k => `${rateLabel(k)}: ${num(r[`${k}_rate`]!)}`).join(' · ')}</small></span>
            <button type="button" className="icon-btn" aria-label={`تعديل ${r.name}`} disabled={busy} onClick={() => select(r)}><Pencil/></button>
            <button type="button" className="icon-btn remove" aria-label={`حذف ${r.name}`} disabled={busy} onClick={() => setRemoving(r)}><Trash2/></button>
          </>}
        </div>)}
        <div className="room-rate-title"><h3>{editing ? <Pencil/> : <Plus/>}{editing ? 'تعديل المعدلات' : 'معدلات جديدة'}</h3>{editing && <button type="button" className="text-link" onClick={() => select()}>إلغاء التعديل</button>}</div>
        <label className={'control' + (attempted && !name.trim() ? ' has-error' : '')}><span>اسم المجموعة <em>*</em></span><input data-initial className="field" maxLength={80} value={name} onChange={e => setName(e.target.value)}/>{attempted && !name.trim() && <small>أدخل اسمًا للمجموعة</small>}</label>
        <div className="room-rate-inputs">{partKeys.map(k => <NumberField key={k} label={rateLabel(k)} value={values[k]} attempted={attempted} set={v => setValues({ ...values, [k]: v })}/>)}</div>
        <Problem text={attempted && empty ? 'أدخل معدلًا واحدًا على الأقل.' : problem}/>
      </div>
      <div className="modal-actions"><SaveButton label={editing ? 'حفظ التعديلات' : 'حفظ المعدلات'} busy={busy || !!removing}/><button type="button" className="btn secondary" disabled={busy} onClick={close}>تم</button></div>
    </form>
  </Modal>
}

export function BedroomArchive({ job, close, change, notify }: Actions & { job: BedroomJob }) {
  const { busy, perform, problem } = useSaving()
  const restore = job.archived
  return <Modal title={restore ? 'استعادة العمل' : 'أرشفة العمل'} close={close} busy={busy} icon={restore ? ArchiveRestore : Archive} className="compact-modal">
    <div className="modal-body"><h3>{job.name}</h3><p className="room-help">{restore ? 'سيعود العمل ومبالغه إلى سجل التشطيب.' : 'سيُستبعد العمل من المجاميع. يمكنك استعادته من الأعمال المؤرشفة.'}</p><Problem text={problem}/></div>
    <div className="modal-actions"><button className="btn primary" disabled={busy} onClick={() => void perform(async () => {
      await change('bedrooms', restore ? 'PUT' : 'DELETE', { id: job.id, revision: job.revision, restore })
      close(); notify(restore ? 'تمت استعادة العمل' : 'تمت أرشفة العمل')
    })}><Check/>{restore ? 'تأكيد الاستعادة' : 'تأكيد الأرشفة'}</button><button type="button" data-initial className="btn secondary" disabled={busy} onClick={close}>إلغاء</button></div>
  </Modal>
}
