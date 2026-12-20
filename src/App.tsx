import { useEffect, useRef, useState } from 'react'
import { CircleAlert, CircleCheck, LoaderCircle, RotateCcw, X } from 'lucide-react'
import { useLedger } from './lib/store'
import type { Estimate, Job, Ledger, Rate, RateKind, Section, Shop } from './lib/model'
import { allTime, forShop, inPeriod, periodLabel, type ShopKey } from './lib/scope'
import { useDocuments } from './lib/documents'
import { Navigation } from './components/Navigation'
import { Dashboard } from './components/Dashboard'
import { Bedrooms } from './components/Bedrooms'
import { Decor } from './components/Decor'
import { Pricing, Reports } from './components/Sections'
import { DeleteDialog, JobDetails, JobEditor, RateEditor } from './components/Editors'
import { PrintDocument } from './components/Documents'
import { Assignment, ShopEditor, Shops } from './components/Shops'
import { ProgramSettings } from './components/ProgramSettings'
import { UpgradeReport } from './components/UpgradeReport'
import './v2.css'
import './workspace.css'

type Panel = { kind: 'edit' | 'copy' | 'view' | 'delete'; job: Job } | { kind: 'new'; estimate?: Estimate } |
  { kind: 'shop'; shop?: Shop; toggle?: boolean } | { kind: 'assign'; jobs: Job[]; individual?: boolean } |
  { kind: 'rate' | 'remove-rate'; group: RateKind; rate?: Rate }

const profileId = () => /^#shops\/\d+$/.test(location.hash) ? Number(location.hash.split('/')[1]) : null
const routeShop = (): ShopKey => {
  const match = /^#(dashboard|jobs|prices|reports)\?shop=(\d+)$/.exec(location.hash)
  if (!match) return profileId()
  return match[1] === 'prices' && !Number(match[2]) ? null : Number(match[2])
}
const currentSection = (): Section => {
  if (profileId()) return 'profile'
  if (location.hash === '#settings/release') return 'release'
  const key = location.hash.slice(1).split('?')[0]
  return key === 'jobs' || key === 'bedrooms' || key === 'decor' || key === 'shops' || key === 'reports' || key === 'settings' || key === 'prices' ? key : 'dashboard'
}

function Workspace({ ledger, refresh, change }: { ledger: Ledger; refresh: () => Promise<void>; change: ReturnType<typeof useLedger>['change'] }) {
  const [section, setSection] = useState(currentSection)
  const [shopKey, setShop] = useState<ShopKey>(routeShop)
  const [period, setPeriod] = useState(allTime)
  const [panel, show] = useState<Panel | null>(null)
  const [session, setSession] = useState(0)
  const [notice, setNotice] = useState<{ message: string; danger: boolean } | null>(null)
  const timer = useRef(0)
  const notify = (message: string, danger = false) => {
    window.clearTimeout(timer.current)
    setNotice({ message, danger })
    timer.current = window.setTimeout(() => setNotice(null), 3800)
  }
  const selected = ledger.shops.find(s => s.id === shopKey)
  const shopRows = shopKey === null ? ledger.jobs : ledger.jobs.filter(j => (j.shop_id ?? 0) === shopKey)
  const chooseShop = (id: ShopKey) => {
    setShop(id)
    history.replaceState(history.state, '', `#${section}${id === null ? '' : `?shop=${id}`}`)
  }
  const scope = { shopKey, setShop: chooseShop, period, setPeriod, undated: shopRows.filter(j => !j.work_date).length }
  const visible = { ...ledger, jobs: shopRows.filter(j => inPeriod(j, period)) }
  const guide = forShop(ledger, shopKey)
  const scopeName = selected?.name ?? (shopKey === 0 ? 'غير محدد' : 'جميع المحلات')
  const docs = useDocuments(section === 'prices' ? guide : ledger, notify, {
    shopKey: section === 'settings' ? null : shopKey,
    label: section === 'prices' ? selected?.name || 'الأسعار المشتركة' : section === 'settings' ? 'جميع المحلات · كل الفترات' : `${scopeName} · ${periodLabel(period)}`,
  })
  useEffect(() => {
    const navigate = () => {
      const next = currentSection()
      setSection(next)
      setShop(routeShop())
      if (next === 'profile' || next === 'shops' || next === 'settings' || next === 'dashboard' || next === 'jobs') {
        setPeriod(allTime)
      }
      show(null)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', navigate)
    return () => {
      window.removeEventListener('hashchange', navigate)
      window.clearTimeout(timer.current)
    }
  }, [])
  const close = () => show(null)
  const done = (message: string) => { close(); notify(message) }
  const openJob = (kind: 'view' | 'edit' | 'copy' | 'delete', job: Job) => show({ kind, job })
  const openRate = (kind: 'rate' | 'remove-rate', group: RateKind, rate?: Rate) => show({ kind, group, rate })
  const create = (estimate?: Estimate) => show({ kind: 'new', estimate })
  return <>
    <div className="workspace">
      <Navigation section={section === 'release' ? 'settings' : section} shops={ledger.shops} shopKey={selected?.id ?? (shopKey === 0 ? 0 : null)}/>
      <main className="shell main-content">
        {shopKey !== null && shopKey !== 0 && !selected ? <div className="panel empty-state">المحل غير موجود<a className="btn secondary" href="#shops">العودة للمحلات</a></div> : <>
          {(section === 'dashboard' || section === 'jobs' || section === 'profile') &&
            <Dashboard key={`${section}-${section === 'profile' ? shopKey : ''}-${session}`} ledger={visible} docs={docs} scope={scope} section={section} create={() => create()} open={openJob} assign={(jobs, individual) => show({ kind: 'assign', jobs, individual })}/>}
          {section === 'shops' && <Shops ledger={ledger} edit={(shop, toggle) => show({ kind: 'shop', shop, toggle })} assign={jobs => show({ kind: 'assign', jobs })}/>}
          {section === 'bedrooms' && <Bedrooms shops={ledger.shops} notify={notify}/>}
          {section === 'decor' && <Decor notify={notify}/>}
          {section === 'prices' && <Pricing ledger={guide} docs={docs} open={openRate} create={create} scope={scope}/>}
          {section === 'reports' && <Reports ledger={visible} docs={docs} scope={scope}/>}
          {section === 'settings' && <ProgramSettings ledger={ledger} change={change} docs={docs} notify={notify}/>}
          {section === 'release' && <UpgradeReport/>}
        </>}
      </main>
      {panel?.kind === 'shop' && <ShopEditor shop={panel.shop} toggle={panel.toggle} close={close} save={async values => {
        await change('shops', panel.shop ? 'PUT' : 'POST', { ...values, id: panel.shop?.id, revision: panel.shop?.revision })
        done(panel.shop ? 'تم تحديث المحل' : 'تمت إضافة المحل')
      }}/>}
      {panel?.kind === 'assign' && <Assignment shops={ledger.shops} jobs={panel.jobs} individual={panel.individual} close={close} save={async (shop_id, selectedJobs) => {
        await change('installations', 'PUT', { shop_id, assign: selectedJobs.map(({ id, revision, link_revision }) => ({ id, revision, link_revision })) })
        done(`تم تعيين الأعمال (${selectedJobs.length}) دون تغيير مبالغها`)
      }}/>}
      {(panel?.kind === 'new' || panel?.kind === 'edit' || panel?.kind === 'copy') && <JobEditor
        ledger={ledger} initial={panel.kind === 'new' ? { ...panel.estimate, shop_id: selected?.active ? selected.id : null } : panel.job} mode={panel.kind} close={close}
        save={async draft => {
          const editing = panel.kind === 'edit'
          await change('installations', editing ? 'PUT' : 'POST', editing ? { ...draft, id: panel.job.id, revision: panel.job.revision, link_revision: panel.job.link_revision } : draft)
          if (!editing) {
            if (section === 'prices' || (section === 'profile' && draft.shop_id !== shopKey)) {
              window.location.hash = shopKey && shopKey === draft.shop_id ? `jobs?shop=${shopKey}` : 'jobs'
            } else if (shopKey !== null && shopKey !== draft.shop_id) chooseShop(null)
            setPeriod(allTime)
            setSession(n => n + 1)
            window.scrollTo(0, 0)
          }
          done(editing ? 'تم حفظ التعديلات' : 'تمت إضافة العمل إلى السجل')
        }}/>}
      {panel?.kind === 'view' && <JobDetails job={panel.job} currency={ledger.settings.currency} close={close} open={openJob} print={() => docs.print('jobs', [panel.job], true)}/>}
      {panel?.kind === 'delete' && <DeleteDialog recoverable close={close} title="حذف العمل" name={panel.job.name} action={async () => {
        await change('installations', 'DELETE', { id: panel.job.id, revision: panel.job.revision, link_revision: panel.job.link_revision })
        done('تم حذف العمل')
      }}/>}
      {panel?.kind === 'rate' && <RateEditor group={panel.group} item={panel.rate} shop={selected} linked={!!panel.rate && ledger.jobs.some(j => (panel.group === 'types' ? j.type_id : j.area_id) === panel.rate?.id)} close={close} save={async (draft, reset) => {
        await change('pricing', reset ? 'DELETE' : panel.rate ? 'PUT' : 'POST', { group: panel.group, ...draft, id: panel.rate?.id, shop_id: selected?.id, revision: selected ? panel.rate?.override_revision : panel.rate?.revision })
        if (reset) return done('تم الرجوع للسعر المشترك')
        done(panel.rate ? 'تم تحديث بيانات التسعير' : 'تمت الإضافة إلى دليل الأسعار')
      }}/>}
      {panel?.kind === 'remove-rate' && panel.rate && <DeleteDialog close={close} title={panel.group === 'types' ? 'حذف النوع' : 'حذف المنطقة'} name={panel.rate.name} action={async () => {
        await change('pricing', 'DELETE', { group: panel.group, id: panel.rate?.id, revision: panel.rate?.revision })
        done('تم الحذف من دليل الأسعار')
      }}/>}
      {notice && <div className={'toast ' + (notice.danger ? 'bad' : '')} role="status">{notice.danger ? <CircleAlert/> : <CircleCheck/>}{notice.message}<button aria-label="إغلاق الإشعار" onClick={() => setNotice(null)}><X size={17}/></button></div>}
      {ledger.refreshError && <div className="refresh-error" role="alert">تعذّر تحديث السجل. <button onClick={refresh}>إعادة التحميل</button></div>}
    </div>
    {docs.printable && <PrintDocument {...docs.printable}/>}
  </>
}

export default function App() {
  const { ledger, error, refresh, change } = useLedger()
  if (!ledger) return <div className="status-page">
    <img src="/favicon.svg" alt="بن همام" width={62} height={62}/>
    {error ? <><h1>تعذّر تحميل الأعمال</h1><p>{error}</p><button className="btn primary" onClick={refresh}><RotateCcw/>إعادة المحاولة</button></> : <div className="loading-message" role="status"><LoaderCircle className="animate-spin"/>جارٍ تحميل السجل…</div>}
  </div>
  return <Workspace ledger={ledger} refresh={refresh} change={change}/>
}
