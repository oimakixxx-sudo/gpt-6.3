import { ArrowUpLeft, Info, MapPin, Pencil, Plus, Tags, Trash2 } from 'lucide-react'
import { groupBy, num, type Estimate, type Job, type Ledger, type Rate, type RateKind } from '../lib/model'
import { Metrics, TypeChip } from './Primitives'
import { ExportButton, type Documents } from './Documents'
import { Calculator } from './Calculator'
import { Comparison, DateRange, Filters, ShopPicker, type ScopeProps } from './Scope'

interface PageProps { ledger: Ledger; docs: Documents; scope: ScopeProps }
interface PricingProps extends PageProps {
  open: (kind: 'rate' | 'remove-rate', group: RateKind, item?: Rate) => void
  create: (quote: Estimate) => void
}
export function Pricing({ ledger, docs, open, create, scope }: PricingProps) {
  const shop = ledger.shops.find(s => s.id === scope.shopKey)
  const list = (group: RateKind) => {
    const types = group === 'types'
    const items = ledger[group]
    return <section className="panel rate-panel">
      <div className="subhead"><h2>{types ? <Tags/> : <MapPin/>}{types ? 'أنواع الستائر' : 'مواصلات المناطق'}<span className="count-badge">{num(items.length)}</span></h2>
        {!shop && <button className="btn mint-btn" onClick={() => open('rate', group)}><Plus/>{types ? 'إضافة نوع' : 'إضافة منطقة'}</button>}
      </div>
      {items.length ? <table><thead><tr><th>{types ? 'النوع' : 'المنطقة'}</th><th>{types ? 'سعر المتر' : 'المواصلات'}</th><th><span className="sr-only">الخيارات</span></th></tr></thead>
        <tbody>{items.map(item => <tr key={item.id}>
          <td>{types ? <TypeChip type={item}/> : item.name}</td><td>{num(item.price)}{shop && <small className={'price-source ' + (item.override_revision ? 'custom' : '')}>{item.override_revision ? 'خاص' : 'مشترك'}</small>}</td><td><div className="flex justify-end gap-1">
            <button className="icon-btn" disabled={shop && !shop.active} aria-label={(shop ? 'تخصيص ' : 'تعديل ') + item.name} title={shop ? 'تخصيص السعر' : 'تعديل'} onClick={() => open('rate', group, item)}><Pencil/></button>
            {!shop && <button className="icon-btn remove" aria-label={'حذف ' + item.name} title="حذف" onClick={() => open('remove-rate', group, item)}><Trash2/></button>}
          </div></td>
        </tr>)}</tbody></table> : <div className="empty-state">{types ? 'لم تُضف أنواع بعد' : 'لم تُضف مناطق بعد'}</div>}
    </section>
  }
  return <>
    <div className="page-heading guide-heading"><h1>دليل الأسعار</h1><ShopPicker shops={ledger.shops} selected={scope.shopKey} change={scope.setShop} pricing/><ExportButton docs={docs} section="prices" jobs={ledger.jobs}/></div>
    <div className="info-strip"><Info/>{shop ? shop.active ? `خصّص أسعار «${shop.name}» من زر التعديل. يسري السعر المشترك على البنود غير المخصصة.` : 'هذا المحل متوقف، أسعاره متاحة للعرض فقط.' : 'هذه الأسعار مشتركة بين المحلات. اختر محلًا لتخصيص أسعاره.'} لا تتغيّر مبالغ الأعمال السابقة.</div>
    <div className="split-panels price-guide">
      <div className="rate-stack">{list('types')}{(!shop || shop.active) && <Calculator ledger={ledger} create={create}/>}</div>
      {list('areas')}
    </div>
  </>
}

function Breakdown({ ledger, field }: { ledger: Ledger; field: 'type' | 'area' }) {
  const groups = groupBy(ledger.jobs, field)
  return <section className="panel breakdown"><div className="subhead"><h2>{field === 'type' ? 'حسب نوع الستارة' : 'حسب المنطقة'}</h2></div>
    <div className="table-scroll"><table><thead><tr><th>{field === 'type' ? 'النوع' : 'المنطقة'}</th><th>عدد الأعمال</th><th>عدد الأمتار</th><th>قيمة التركيب</th><th>المواصلات</th><th>الإجمالي</th><th>الإضافي</th></tr></thead>
      <tbody>{groups.map(row => <tr key={row.id}>
        <td>{field === 'type' ? <TypeChip type={row}/> : row.name}</td>
        <td data-label="عدد الأعمال">{row.count}</td><td data-label="عدد الأمتار">{num(row.meters)}</td>
        <td data-label="قيمة التركيب">{num(row.work)}</td><td data-label="المواصلات">{num(row.transport)}</td>
        <td data-label="الإجمالي" className="total-col">{num(row.amount)}</td><td data-label="الإضافي">{num(row.extra)}</td>
      </tr>)}</tbody>
    </table></div>
  </section>
}
export function TypeDistribution({ jobs, reportLink }: { jobs: Job[]; reportLink?: string }) {
  const types = groupBy(jobs, 'type')
  const offsets: string[] = []
  let count = 0
  for (const group of types) {
    const start = 100 * count / jobs.length
    count += group.count
    const end = 100 * count / jobs.length
    const gap = reportLink && types.length > 1 ? Math.min(.65, (end - start) / 4) : 0
    offsets.push(`var(--chart-${group.tone}) ${start}% ${end - gap}%`)
    if (gap) offsets.push(`var(--surface) ${end - gap}% ${end}%`)
  }
  return <section className="panel graphic">
    <div className="graphic-top"><h2>توزيع الأعمال حسب النوع</h2>
      {reportLink && <a href={reportLink} aria-label="فتح تقارير الأعمال" title="فتح تقارير الأعمال"><ArrowUpLeft/></a>}
    </div>
    <div className="donut-row">
      <div className="donut" role="img" aria-label="توزيع الأعمال حسب نوع الستارة" style={{ background: offsets.length ? `conic-gradient(${offsets.join(',')})` : 'var(--line)' }}>
        <div><strong>{num(reportLink ? types.length : jobs.length)}</strong>{reportLink ? 'عدد الأنواع' : 'عدد الأعمال'}</div>
      </div>
      {types.length ? <ul>{types.map(t => <li key={t.id}><i style={{ background: `var(--chart-${t.tone})` }}/><span>{t.name}</span><bdi>{t.count}</bdi></li>)}</ul> : <p>لا توجد أعمال لعرضها</p>}
    </div>
  </section>
}
export function Reports({ ledger, docs, scope }: PageProps) {
  const areas = groupBy(ledger.jobs, 'area').filter(a => a.transport > 0)
  return <>
    <div className="page-heading scoped-heading"><h1>تقارير الأعمال</h1><Filters scope={scope} shops={ledger.shops}/><ExportButton docs={docs} section="reports" jobs={ledger.jobs}/></div>
    <DateRange scope={scope}/>
    <Metrics jobs={ledger.jobs} currency={ledger.settings.currency}/>
    <Comparison shops={ledger.shops} rows={ledger.jobs} selected={scope.shopKey}/>
    {!ledger.jobs.length ? <section className="panel empty-state">لا توجد أعمال لعرضها</section> : <>
      <div className="split-panels reports">
        <TypeDistribution jobs={ledger.jobs}/>
        <section className="panel graphic"><h2>تكاليف المواصلات حسب المنطقة</h2>
          {areas.length === 0 ? <p className="empty-state">لا توجد تكاليف مواصلات</p> : <div className="chart-bars">{areas.map(a => <div key={a.id}><span>{a.name}</span><div><i style={{ width: (100 * a.transport / areas[0].transport) + '%' }}/></div><bdi>{num(a.transport)}</bdi></div>)}</div>}
        </section>
      </div>
      <Breakdown ledger={ledger} field="type"/><Breakdown ledger={ledger} field="area"/>
    </>}
  </>
}
