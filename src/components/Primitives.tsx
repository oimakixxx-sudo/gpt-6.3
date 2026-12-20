import { useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUpDown, ChevronDown, CircleAlert, LoaderCircle, Wallet, BriefcaseBusiness, Ruler, Truck, BadgePlus, Layers, X, type LucideIcon } from 'lucide-react'
import { num, sum, type Job, type Rate } from '../lib/model'

export function TypeChip({ type }: { type: Pick<Rate, 'name' | 'tone'> }) {
  return <span className={'type-chip tone-' + (type.tone || 'mint')}><i/>{type.name}</span>
}

interface PopupProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  trigger: ReactNode
  children: (dismiss: () => void) => ReactNode
  boxClass?: string
}
export function Popup({ trigger, children, boxClass = '', ...buttonProps }: PopupProps) {
  const [visible, setVisible] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  const id = useId()
  const close = () => setVisible(false)
  useLayoutEffect(() => {
    if (!visible) return
    const anchor = triggerRef.current!, box = popupRef.current!
    const locate = () => {
      const rect = anchor.getBoundingClientRect()
      if (rect.bottom < 0 || rect.top > window.innerHeight) { close(); return }
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - box.offsetWidth - 12))
      const below = window.innerHeight - rect.bottom
      const above = rect.top
      const top = below < box.offsetHeight + 16 && above > below ? rect.top - box.offsetHeight - 8 : rect.bottom + 8
      box.style.left = left + 'px'
      box.style.top = Math.max(10, Math.min(top, window.innerHeight - box.offsetHeight - 10)) + 'px'
    }
    locate()
    if (anchor.matches(':focus-visible')) box.querySelector<HTMLElement>('select,button')?.focus({ preventScroll: true })
    const outside = (event: Event) => {
      if (!box.contains(event.target as Node) && !anchor.contains(event.target as Node)) close()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { close(); anchor.focus() }
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
      const options = Array.from(box.querySelectorAll<HTMLButtonElement>(':scope > button'))
      if (!options.length) return
      event.preventDefault()
      const index = options.indexOf(document.activeElement as HTMLButtonElement)
      const delta = event.key === 'ArrowDown' ? 1 : -1
      options[(index + delta + options.length) % options.length].focus()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    document.addEventListener('focusin', outside)
    window.addEventListener('resize', locate)
    window.addEventListener('scroll', locate, true)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
      document.removeEventListener('focusin', outside)
      window.removeEventListener('resize', locate)
      window.removeEventListener('scroll', locate, true)
    }
  }, [visible])
  return <>
    <button type="button" {...buttonProps} ref={triggerRef} aria-expanded={visible} aria-controls={visible ? id : undefined}
      onClick={e => { e.stopPropagation(); setVisible(v => !v) }}>{trigger}</button>
    {visible && createPortal(<div className={'popup ' + boxClass} id={id} ref={popupRef} onClick={e => e.stopPropagation()}>{children(close)}</div>, document.body)}
  </>
}

export function Select({ value, onChange, children, label, id, invalid }: { value: string; onChange: (v: string) => void; children: ReactNode; label: string; id?: string; invalid?: boolean }) {
  return <span className="select-wrap"><select id={id} className="field" value={value} aria-label={label} aria-invalid={invalid || undefined} onChange={e => onChange(e.target.value)}>{children}</select><ChevronDown/></span>
}
export function Modal({ title, close, children, busy, className = '', icon: Icon }: { title: string; close: () => void; children: ReactNode; busy?: boolean; className?: string; icon?: LucideIcon }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const modal = ref.current!
    modal.showModal()
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    modal.querySelector<HTMLElement>('[data-initial]')?.focus({ preventScroll: true })
    return () => { document.body.style.overflow = prev; modal.close() }
  }, [])
  return <dialog ref={ref} className={'modal ' + className} aria-labelledby={id} onCancel={e => { e.preventDefault(); if (!busy) close() }} onClick={e => {
    if (e.target !== e.currentTarget || busy) return
    const box = e.currentTarget.getBoundingClientRect()
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) close()
  }}>
    <div className="modal-heading"><h2 id={id}>{Icon && <span><Icon/></span>}{title}</h2><button type="button" className="icon-btn" aria-label="إغلاق" disabled={busy} onClick={close}><X/></button></div>
    {children}
  </dialog>
}
export function Problem({ text }: { text: string }) {
  return text ? <p className="problem" role="alert"><CircleAlert size={18}/>{text}</p> : null
}
export function SaveButton({ busy, label, danger }: { busy: boolean; label: string; danger?: boolean }) {
  return <button type="submit" className={'btn ' + (danger ? 'danger' : 'primary')} disabled={busy}>{busy && <LoaderCircle className="animate-spin"/>}{label}</button>
}
function Metric({ label, value, icon: Icon, variant, unit, children }: { label: string; value: number; icon: LucideIcon; variant: string; unit?: string; children?: ReactNode }) {
  const number = num(value)
  const fontSize = number.length > 8 ? `clamp(13px, ${(unit ? 117 : 140) / number.length}cqi, 1em)` : undefined
  return <div className={'metric ' + variant} title={variant === 'feature' ? 'الإجمالي يشمل المواصلات ولا يشمل الإضافي' : undefined}>
    {variant !== 'feature' && <svg className="pleats" viewBox="0 0 140 105" fill="none" aria-hidden="true">
      {Array.from({ length: 14 }, (_, i) => <path key={i} d={`M-4 ${4 + i * 6} C${16 + i * 3} ${74 + i * 2} ${91 - i * 4} ${30 + i * 5} ${136 - i * 8} 109`} stroke="currentColor" strokeWidth="1.15"/>)}
    </svg>}
    <div className="metric-head"><span className="metric-symbol"><Icon/></span>{label}</div>
    <div className="metric-value"><bdi dir="ltr" style={{ fontSize }}>{number}</bdi>{unit && <span>{unit}</span>}</div>
    {children}
  </div>
}
export function Metrics({ jobs, currency, filtered = false, chart }: { jobs: Job[]; currency: string; filtered?: boolean; chart?: ReactNode }) {
  const summary = sum(jobs)
  const costs = <>
    <Metric variant="purple" icon={Layers} label="قيمة التركيب" value={summary.work}/>
    <Metric variant="orange" icon={Truck} label="المواصلات" value={summary.transport}/>
  </>
  return <section className={chart ? 'metrics overview' : 'metrics'} aria-label="ملخص الأعمال">
    <Metric variant="feature" icon={Wallet} label={filtered ? 'إجمالي النتائج' : 'الإجمالي العام'} value={summary.amount} unit={currency}>
      {chart && <div className="amount-parts">{costs}</div>}
    </Metric>
    <Metric variant="green" icon={BriefcaseBusiness} label="عدد الأعمال" value={summary.count}/>
    <Metric variant="blue" icon={Ruler} label="إجمالي الأمتار" value={summary.meters} unit="متر"/>
    {!chart && costs}
    <Metric variant="rose" icon={BadgePlus} label="الإضافي" value={summary.extra}/>
    {chart}
  </section>
}
export function SortGlyph() { return <ArrowUpDown className="sort-glyph"/> }
