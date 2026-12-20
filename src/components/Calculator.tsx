import { useState } from 'react'
import { Calculator as CalculatorIcon, Plus, RotateCcw } from 'lucide-react'
import { checkNumber, decimal, num, total, type Estimate, type Ledger } from '../lib/model'
import { Select } from './Primitives'

export function Calculator({ ledger, create }: { ledger: Ledger; create: (quote: Estimate) => void }) {
  const [raw, setRaw] = useState('')
  const [typeId, setType] = useState('')
  const [areaId, setArea] = useState('')
  const issue = raw ? checkNumber(raw, true, 99999.99) : ''
  const type = ledger.types.find(t => String(t.id) === typeId)
  const area = ledger.areas.find(a => String(a.id) === areaId)
  const meters = issue ? 0 : Number(decimal(raw))
  const fee = area?.price ?? 0
  const price = type?.price ?? 0
  const ready = type && meters > 0
  return <section className="panel estimate">
    <div className="subhead">
      <h2><CalculatorIcon/>حاسبة التركيب</h2>
      <button className="icon-btn" type="button" title="مسح الحاسبة" aria-label="مسح الحاسبة" onClick={() => { setArea(''); setType(''); setRaw('') }}><RotateCcw/></button>
    </div>
    <form onSubmit={e => {
      e.preventDefault()
      if (ready) create({ type_id: type.id, area_id: area?.id ?? null, meters, meter_price: price, transport: fee })
    }}>
      <div className="estimate-fields">
        <label className={'control' + (issue ? ' has-error' : '')}>
          <span>عدد الأمتار</span>
          <input className="field" type="text" inputMode="decimal" autoComplete="off" value={raw} onChange={e => setRaw(e.target.value)} maxLength={17} placeholder="0.00"/>
        </label>
        <label className="control"><span>نوع الستارة</span>
          <Select label="نوع الستارة" value={type ? typeId : ''} onChange={setType}>
            <option value="">اختر النوع</option>
            {ledger.types.map(t => <option value={t.id} key={t.id}>{t.name}</option>)}
          </Select>
        </label>
        <label className="control"><span>المنطقة</span>
          <Select label="المنطقة" value={area ? areaId : ''} onChange={setArea}>
            <option value="">دون منطقة</option>
            {ledger.areas.map(a => <option value={a.id} key={a.id}>{a.name}</option>)}
          </Select>
        </label>
        {issue && <small role="alert" className="wide destructive">{issue}</small>}
      </div>
      <dl className="estimate-parts">
        <div><dt>سعر المتر</dt><dd>{type ? num(price) : '—'}</dd></div>
        <div><dt>قيمة التركيب</dt><dd>{ready ? num(total(meters, price, 0)) : '—'}</dd></div>
        <div><dt>المواصلات</dt><dd>{num(fee)}</dd></div>
      </dl>
      <div className="estimate-total">
        <div>الإجمالي {ledger.settings.currency} <bdi aria-live="polite" dir="ltr">{ready ? num(total(meters, price, fee)) : '—'}</bdi></div>
        <button className="btn primary" type="submit" disabled={!ready}><Plus/>تسجيل كعمل</button>
      </div>
    </form>
  </section>
}
