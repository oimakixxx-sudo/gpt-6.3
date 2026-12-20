import { useEffect } from 'react'
import { ChevronDown, Download, FileSpreadsheet, FileText, LoaderCircle, Printer } from 'lucide-react'
import { num, today, type Job, type Section } from '../lib/model'
import type { Documents, Printable } from '../lib/documents'
import { Popup } from './Primitives'

export type { Documents }

export function ExportButton({ docs, section, jobs }: { docs: Documents; section: Section; jobs: Job[] }) {
  useEffect(() => {
    const prepare = () => docs.prepare(section, jobs)
    window.addEventListener('beforeprint', prepare)
    return () => window.removeEventListener('beforeprint', prepare)
  }, [docs, section, jobs])

  return <Popup className="btn secondary export-btn" aria-label="تصدير" disabled={docs.busy || (!jobs.length && section === 'jobs')}
    trigger={<>{docs.busy ? <LoaderCircle className="animate-spin"/> : <Download/>}<span>تصدير</span><ChevronDown className="down"/></>}>
    {close => <>
      <button onClick={() => { close(); void docs.excel(section, jobs) }}><FileSpreadsheet/>تصدير Excel</button>
      <button onClick={() => { close(); void docs.pdf(section, jobs) }}><FileText/>تصدير PDF</button>
      <button onClick={() => { close(); docs.print(section, jobs) }}><Printer/>طباعة أو حفظ PDF</button>
    </>}
  </Popup>
}

export function PrintDocument({ title, sheets, prices, context }: Printable) {
  return <div className="print-content" dir="rtl">
    <div className="print-top"><h1>بن همام | {title}</h1><span>{today()}</span></div>
    <p>{context}</p>
    {sheets.map(sheet => <section key={sheet.name}>
      {sheet.name !== title && <h2>{sheet.name}</h2>}
      <table>
        <thead><tr>{sheet.labels.map(label => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>
          {sheet.values.map((row, i) => <tr key={i}>{row.map((v, j) => <td key={j}>{typeof v === 'number' ? num(v) : v || '—'}</td>)}</tr>)}
          {sheet.totals && <tr>{sheet.totals.map((v, i) => <th key={i}>{typeof v === 'number' ? num(v) : v}</th>)}</tr>}
        </tbody>
      </table>
    </section>)}
    {!prices && <p>الإجمالي = عدد الأمتار × سعر المتر + المواصلات. المبلغ الإضافي منفصل عن الإجمالي.</p>}
  </div>
}
