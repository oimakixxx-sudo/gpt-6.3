import { useCallback, useEffect, useRef, useState } from 'react'
import { ArchiveRestore, ArrowDownToLine, ArrowLeft, CalendarClock, DatabaseBackup, Download, FileCheck2, FileSpreadsheet, LoaderCircle, Settings2, Store, Tags, Upload } from 'lucide-react'
import { messageOf, num, total, type Ledger } from '../lib/model'
import { inspectRows, readWorkbook, type ImportRow } from '../lib/import'
import { request, type useLedger } from '../lib/store'
import { useSaving } from '../lib/saving'
import { Modal, Problem, SaveButton, Select } from './Primitives'
import type { Documents } from '../lib/documents'

interface Props {
  ledger: Ledger
  change: ReturnType<typeof useLedger>['change']
  docs: Documents
  notify: (s: string, danger?: boolean) => void
}
interface Snapshot { id: string; created_at: string; reason: string; record_count: number }
interface Recovery { token: string; jobs: number; links: number; catalog: number; shops: number; hasSettings: boolean; skipped: number }
const stamp = (timestamp: string) => new Date(timestamp).toLocaleString('ar-EG-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' })

function General({ ledger: { settings }, change, notify }: Props) {
  const [currency, setCurrency] = useState(settings.currency)
  const [business, setBusiness] = useState(settings.business)
  const [size, setSize] = useState(String(settings.page_size))
  const { busy, problem, perform } = useSaving()
  return <section className="panel pref-panel"><h2><Settings2/>الإعدادات العامة</h2>
    <form onSubmit={e => { e.preventDefault(); void perform(async () => {
      await change('settings', 'PUT', { currency, business, page_size: Number(size), revision: settings.revision })
      notify('تم حفظ إعدادات البرنامج')
    }) }}>
      <div className="field-grid">
        <label className="control wide"><span>اسم النشاط في التقارير (اختياري)</span><input className="field" maxLength={80} value={business} onChange={e => setBusiness(e.target.value)}/></label>
        <label className="control"><span>العملة</span><input className="field" maxLength={12} value={currency} onChange={e => setCurrency(e.target.value)} placeholder="غير محددة"/></label>
        <label className="control"><span>صفوف السجل</span><Select label="صفوف السجل" value={size} onChange={setSize}><option>10</option><option>20</option><option>50</option><option>100</option></Select></label>
      </div>
      <p>العملة تسمية للعرض فقط. اتركها فارغة إذا لم تُحدَّد. لا تُحوَّل أي مبالغ.</p>
      <Problem text={problem}/><SaveButton busy={busy} label="حفظ الإعدادات"/>
    </form>
  </section>
}

function ImportDialog({ ledger, change, notify, close }: Props & { close: () => void }) {
  const [rows, setRows] = useState<ImportRow[]>([])
  const [shop, setShop] = useState('')
  const { busy, problem, perform } = useSaving()
  const { entries, errors, duplicates } = inspectRows(rows, ledger, shop)
  return <Modal title="استيراد أعمال من Excel" close={close} busy={busy} className="import-dialog" icon={FileSpreadsheet}>
    <div className="modal-body space-y-4">
      <p>اختر ملف xlsx مطابقًا للقالب، حتى ٢٥٠ عملًا. يُستخدم سعر المحل إذا تُرك السعر فارغًا. لا تُعدَّل الأعمال الموجودة.</p>
      <label className="control"><span>ملف الأعمال</span><input className="file-field" type="file" lang="ar" accept=".xlsx" disabled={busy} onChange={e => {
        const file = e.target.files?.[0]; setRows([])
        if (file) void perform(async () => setRows(await readWorkbook(file)))
      }}/></label>
      <label className="control"><span>المحل للصفوف التي لا تذكر جهة</span><Select value={shop} onChange={setShop} label="المحل للصفوف التي لا تذكر جهة">
        <option value="">لا تعيّن تلقائيًا</option>{ledger.shops.filter(s => s.active).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
      </Select></label>
      {rows.length > 0 && <><p className="info-strip">جديد: {entries.length} · مستبعد لوجوده: {duplicates} · أخطاء: {errors.length}</p>
        {errors.length > 0 && <div className="import-errors" role="alert">{errors.map(error => <p key={error}>{error}</p>)}</div>}
        {entries.length > 0 && <div className="assignment-rows">{entries.map((row, i) => <div key={i}><span>{row.name}<small>{ledger.shops.find(s => s.id === row.shop_id)?.name} · {row.meters} متر</small></span><bdi>{num(total(row.meters, row.meter_price, row.transport))}</bdi></div>)}</div>}
      </>}
      <Problem text={problem}/>
    </div>
    <div className="modal-actions"><button className="btn primary" disabled={busy || !entries.length || !!errors.length} onClick={() => void perform(async () => {
      await change('installations', 'POST', { entries }); close(); notify(`تم استيراد ${entries.length} من الأعمال`)
    })}>{busy && <LoaderCircle className="animate-spin"/>}تأكيد الاستيراد</button><button className="btn secondary" disabled={busy} onClick={close}>إلغاء</button></div>
  </Modal>
}

function Backups({ change, notify }: Props) {
  const file = useRef<HTMLInputElement>(null)
  const [list, setList] = useState<Snapshot[] | null>(null)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<{ id: string; info: Recovery } | null>(null)
  const [preferences, setPreferences] = useState(false)
  const { busy, problem, perform } = useSaving()
  const load = useCallback(async () => {
    try { setList(await request<Snapshot[]>('archives')); setError('') }
    catch (err) { setError(messageOf(err)) }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(load, 0)
    return () => window.clearTimeout(timer)
  }, [load])
  const review = async (id: string) => {
    setPreferences(false)
    setPreview({ id, info: await request<Recovery>(`archives?id=${id}&preview=1`) })
  }
  const download = async (id: string) => {
    const snapshot = await request<{ sha256: string; data: object }>('archives?id=' + id)
    if (snapshot.sha256 !== id || !snapshot.data) throw new Error('تعذّر التحقق من النسخة. حاول مجددًا.')
    const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot)], { type: 'application/json' }))
    const link = document.createElement('a'); link.href = url; link.download = `بن همام-${id.slice(0,10)}.json`
    document.body.appendChild(link); link.click(); link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  }
  const restoreFile = async (selected: File) => {
    if (selected.size > 8000000) throw new Error('حجم النسخة كبير. اخترها من قائمة النسخ المحفوظة.')
    const data = await selected.text()
    let value
    try { value = JSON.parse(data) } catch { throw new Error('اختر نسخة JSON سليمة من بن همام.') }
    if (!value?.data || typeof value.sha256 !== 'string') throw new Error('صيغة النسخة غير صالحة.')
    const buffer = new TextEncoder().encode(JSON.stringify(value.data))
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buffer)), n => n.toString(16).padStart(2, '0')).join('')
    if (hash !== value.sha256) throw new Error('النسخة تالفة أو معدّلة. لم يتم الاستيراد.')
    await review(hash)
  }
  return <section className="panel pref-panel archive-panel">
    <h2><DatabaseBackup/>النسخ الاحتياطي والاستعادة</h2>
    <p>تشمل النسخة جميع المحلات والأعمال والأسعار والإعدادات. تُستخدم النسخة المطابقة عند عدم وجود تغييرات. لا تُقبل إلا الملفات المطابقة لنسخة محفوظة في هذا المشروع.</p>
    <div className="file-buttons">
      <button disabled={busy} className="btn primary" onClick={() => void perform(async () => {
        const saved = await change('archives', 'POST', { action: 'create' }); await load()
        if (saved.id) await download(saved.id)
        notify('النسخة محفوظة وتم طلب تنزيلها')
      })}>{busy ? <LoaderCircle className="animate-spin"/> : <Download/>}نسخ احتياطي وتنزيل</button>
      <input hidden type="file" ref={file} accept=".json" onChange={e => {
        const pick = e.target.files?.[0]; e.target.value = ''
        if (pick) void perform(() => restoreFile(pick))
      }}/>
      <button disabled={busy} className="btn secondary" onClick={() => file.current?.click()}><ArchiveRestore/>استعادة من ملف</button>
    </div>
    <Problem text={error || (!preview ? problem : '')}/>
    {error ? <button className="btn secondary" onClick={load}>إعادة المحاولة</button> : !list ? <LoaderCircle className="animate-spin" aria-label="تحميل النسخ"/> : <div className="archive-list">
      {list.map(item => <div key={item.id} className="archive-row"><CalendarClock/><span><strong>{item.reason}</strong><small>{stamp(item.created_at)} · الأعمال: {item.record_count}</small></span>
        <button className="icon-btn" title="تنزيل النسخة" aria-label="تنزيل النسخة" disabled={busy} onClick={() => void perform(() => download(item.id))}><ArrowDownToLine/></button>
        <button className="btn mint-btn" disabled={busy} onClick={() => void perform(() => review(item.id))}>استعادة</button>
      </div>)}
    </div>}
    {preview && <Modal title="مراجعة الاستعادة" icon={ArchiveRestore} busy={busy} close={() => setPreview(null)}>
      <div className="modal-body space-y-4">
        <p>تسترجع هذه العملية السجلات الناقصة وتعيد الأعمال المؤرشفة بآخر مبالغها المعتمدة. لا تُحذف أعمال أو تُستبدل تعديلات أحدث، وتُحفظ نسخة قبل الاستعادة.</p>
        <p className="info-strip">أعمال للاستعادة: {preview.info.jobs} · محلات: {preview.info.shops} · بنود أسعار: {preview.info.catalog}</p>
        {preview.info.links > 0 && <p>روابط أعمال ناقصة للاستعادة: {preview.info.links}</p>}
        {preview.info.skipped > 0 && <p>تعديلات محفوظة دون استبدال: {preview.info.skipped}</p>}
        {preview.info.hasSettings && <label className="check-line"><input type="checkbox" checked={preferences} onChange={e => setPreferences(e.target.checked)}/>استعادة إعدادات العرض والعملة أيضًا</label>}
        <Problem text={problem}/>
      </div>
      <div className="modal-actions"><button disabled={busy || (!preferences && !preview.info.jobs && !preview.info.links && !preview.info.catalog && !preview.info.shops)} className="btn primary" onClick={() => void perform(async () => {
        await change('archives', 'POST', { id: preview.id, action: 'restore', restoreSettings: preferences, token: preview.info.token })
        await load(); setPreview(null); notify('تمت الاستعادة دون حذف السجلات الحالية')
      })}>تأكيد الاستعادة</button><button className="btn secondary" disabled={busy} onClick={() => setPreview(null)}>إلغاء</button></div>
    </Modal>}
  </section>
}

export function ProgramSettings(props: Props) {
  const { docs, ledger } = props
  const [importing, setImporting] = useState(false)
  return <>
    <div className="page-heading"><h1>إعدادات البرنامج</h1></div>
    <div className="pref-grid">
      <div className="preference-stack">
        <General {...props} key={ledger.settings.revision}/>
        <section className="panel pref-panel management"><h2><Store/>الإدارة</h2>
          <a href="#shops"><Store/>المحلات والجهات<ArrowLeft/></a>
          <a href="#prices"><Tags/>أسعار التركيب والمواصلات حسب المنطقة<ArrowLeft/></a>
          <a href="#settings/release"><FileCheck2/>تقرير الإصدار الثاني والاختبارات<ArrowLeft/></a>
          <a href="/interface-review.pdf" download="تقرير تحديث الواجهة والتنقل.pdf"><FileCheck2/>تقرير تحديث الواجهة والتنقل<Download/></a>
        </section>
      </div>
      <div className="preference-stack">
        <section className="panel pref-panel"><h2><FileSpreadsheet/>بيانات Excel</h2>
          <p>صدّر سجل جميع المحلات، أو أضف أعمالًا جديدة بعد مراجعتها. <button className="text-link" disabled={docs.busy} onClick={() => void docs.excel('jobs', [], true)}>تنزيل قالب الاستيراد</button></p>
          <div className="file-buttons"><button className="btn secondary" onClick={() => setImporting(true)}><Upload/>استيراد Excel</button><button className="btn secondary" disabled={docs.busy} onClick={() => void docs.excel('jobs', ledger.jobs)}><Download/>تصدير Excel</button></div>
        </section>
        <Backups {...props}/>
      </div>
    </div>
    {importing && <ImportDialog {...props} close={() => setImporting(false)}/>}
  </>
}
