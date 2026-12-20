import { useEffect, useRef, useState } from 'react'
import { BedDouble, CalendarDays, ChartColumn, ChevronDown, ClipboardList, LayoutDashboard, Menu, Moon, PaintRoller, PanelRightClose, PanelRightOpen, Settings, Store, Sun, Tags, X } from 'lucide-react'
import { today, type Section, type Shop } from '../lib/model'
import type { ShopKey } from '../lib/scope'

interface NavProps { section: Section; shops: Shop[]; shopKey: ShopKey }
const smallScreen = '(max-width: 980px)'

function saved(key: string, value: string) {
  try { return localStorage.getItem(key) === value } catch { return false }
}

function Brand() {
  return <a href="#dashboard" className="app-brand" aria-label="بن همام، لوحة التحكم">
    <img src="/favicon.svg" width="44" height="44" alt=""/>
    <span>بن همام<small>أعمال تركيب الستائر</small></span>
  </a>
}

export function Navigation({ section, shops, shopKey }: NavProps) {
  const [dark, setDark] = useState(() => saved('sitar-appearance', 'dark'))
  const [compact, setCompact] = useState(() => saved('sitar-nav-compact', 'true'))
  const [expanded, setExpanded] = useState(true)
  const [mobile, setMobile] = useState(() => matchMedia(smallScreen).matches)
  const [open, setOpen] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const menuTrigger = useRef<HTMLButtonElement>(null)
  const folded = !mobile && compact
  const scoped = shopKey === null ? '' : `?shop=${shopKey}`
  const current = (key: Section) => section === key ? 'page' : undefined
  useEffect(() => {
    document.documentElement.dataset.mode = dark ? 'dark' : 'light'
    try { localStorage.setItem('sitar-appearance', dark ? 'dark' : 'light') } catch { /* Private storage */ }
  }, [dark])
  useEffect(() => {
    try { localStorage.setItem('sitar-nav-compact', String(compact)) } catch { /* Private storage */ }
  }, [compact])
  useEffect(() => {
    const media = matchMedia(smallScreen)
    const resize = () => { setOpen(false); setMobile(media.matches) }
    const navigate = () => {
      setOpen(false)
      if (location.hash.startsWith('#shops/')) setExpanded(true)
    }
    media.addEventListener('change', resize)
    window.addEventListener('hashchange', navigate)
    return () => { media.removeEventListener('change', resize); window.removeEventListener('hashchange', navigate) }
  }, [])
  useEffect(() => {
    const drawer = dialog.current
    const trigger = menuTrigger.current
    if (!open || !drawer) return
    drawer.showModal()
    return () => { drawer.close(); trigger?.focus({ preventScroll: true }) }
  }, [open])
  const toggleLabel = mobile ? 'إغلاق القائمة' : folded ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'
  const toggleShops = expanded ? 'طي قائمة المحلات' : 'توسيع قائمة المحلات'
  const contents = <div className="rail-body" onClick={event => {
    if (mobile && !event.defaultPrevented && (event.target as Element).closest('a')) setOpen(false)
  }}>
    <div className="rail-head">
      <Brand/>
      <button className="icon-btn rail-toggle" title={toggleLabel} aria-label={toggleLabel} aria-expanded={mobile ? open : !compact} onClick={() => mobile ? setOpen(false) : setCompact(!compact)}>
        {mobile ? <X/> : folded ? <PanelRightOpen/> : <PanelRightClose/>}
      </button>
    </div>
    <nav className="rail-nav" aria-label="التنقل الرئيسي">
      <a className="nav-entry" href="#dashboard" aria-current={current('dashboard')} title="لوحة التحكم"><LayoutDashboard/><span>لوحة التحكم</span></a>
      <div className="nav-shops">
        <div className={'shop-entry' + (section === 'profile' ? ' viewing-shop' : '')}>
          <a className="nav-entry" href="#shops" title="المحلات والجهات" aria-current={section === 'profile' && (folded || !expanded) ? 'page' : current('shops')}
            onClick={event => {
              if (section === 'shops' && !folded) { event.preventDefault(); setExpanded(!expanded); return }
              if (folded) setCompact(false)
              setExpanded(true)
            }}>
            <Store/><span>المحلات والجهات</span>
          </a>
          {!folded && <button className="shop-disclosure" aria-label={toggleShops} title={toggleShops} aria-expanded={expanded} aria-controls="nav-shops" onClick={() => setExpanded(!expanded)}><ChevronDown/></button>}
        </div>
        <ul id="nav-shops" hidden={folded || !expanded}>
          {shops.map(shop => <li key={shop.id}>
            <a href={`#shops/${shop.id}`} title={shop.name} aria-current={!folded && expanded && section === 'profile' && shopKey === shop.id ? 'page' : undefined} className={shopKey === shop.id ? 'scoped-shop' : ''}>
              <span>{shop.name}</span>{!shop.active && <small>متوقف</small>}
            </a>
          </li>)}
        </ul>
      </div>
      <a className="nav-entry" href={'#jobs' + scoped} aria-current={current('jobs')} title="سجل العمليات"><ClipboardList/><span>سجل العمليات</span></a>
      <a className="nav-entry" href="#bedrooms" aria-current={current('bedrooms')} title="تشطيب غرف النوم"><BedDouble/><span>تشطيب غرف النوم</span></a>
      <a className="nav-entry" href="#decor" aria-current={current('decor')} title="أعمال الديكورات"><PaintRoller/><span>أعمال الديكورات</span></a>
      <a className="nav-entry" href={'#prices' + (shopKey ? scoped : '')} aria-current={current('prices')} title="دليل الأسعار"><Tags/><span>دليل الأسعار</span></a>
      <a className="nav-entry" href={'#reports' + scoped} aria-current={current('reports')} title="التقارير"><ChartColumn/><span>التقارير</span></a>
      <a className="nav-entry" href="#settings" aria-current={current('settings')} title="الإعدادات"><Settings/><span>الإعدادات</span></a>
    </nav>
    <div className="rail-foot">
      <button type="button" role="switch" aria-checked={dark} aria-label="المظهر الداكن" className="nav-entry theme-btn" title={dark ? 'تفعيل المظهر الفاتح' : 'تفعيل المظهر الداكن'} onClick={() => setDark(!dark)}>
        {folded && dark ? <Sun/> : <Moon/>}<span>المظهر الداكن</span><i aria-hidden="true"/>
      </button>
    </div>
  </div>
  return mobile ? <>
    <header className="mobile-bar">
      <button ref={menuTrigger} className="icon-btn menu-trigger" aria-label="فتح القائمة الرئيسية" aria-controls={open ? 'mobile-drawer' : undefined} aria-expanded={open} onClick={() => setOpen(true)}><Menu/></button>
      <Brand/><time><CalendarDays/>{today()}</time>
    </header>
    {open && <dialog id="mobile-drawer" ref={dialog} className="erp-rail drawer" aria-label="القائمة الرئيسية" onCancel={event => { event.preventDefault(); setOpen(false) }} onClick={event => {
      if (event.target === event.currentTarget && event.clientX < event.currentTarget.getBoundingClientRect().left) setOpen(false)
    }}>{contents}</dialog>}
  </> : <aside className="erp-rail" data-compact={compact}>{contents}</aside>
}
