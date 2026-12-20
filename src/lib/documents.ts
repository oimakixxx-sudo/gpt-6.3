import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { groupBy, sum, type Job, type Ledger, type Section } from './model'
import { comparison, type ShopKey } from './scope'

type Cell = string | number
interface Sheet {
  name: string
  labels: string[]
  values: Cell[][]
  widths: number[]
  totals?: Cell[]
  jobs?: boolean
}
export type Printable = { title: string; sheets: Sheet[]; prices?: boolean; context?: string }
interface DocumentScope { shopKey: ShopKey; label: string }

function documentFor(section: Section, rows: Job[], ledger: Ledger, shopKey: ShopKey, single = false): Printable {
  if (section === 'prices') return {
    title: 'دليل الأسعار', prices: true,
    sheets: [
      { name: 'أنواع الستائر', labels: ['النوع', 'سعر المتر'], widths: [32, 20], values: ledger.types.map(t => [t.name, t.price]) },
      { name: 'المناطق', labels: ['المنطقة', 'المواصلات'], widths: [32, 20], values: ledger.areas.map(a => [a.name, a.price]) },
    ],
  }
  const s = sum(rows)
  if (section === 'reports') {
    const summary = (by: 'type' | 'area'): Sheet => ({
      name: by === 'type' ? 'حسب النوع' : 'حسب المنطقة',
      labels: [by === 'type' ? 'النوع' : 'المنطقة', 'عدد الأعمال', 'عدد الأمتار', 'قيمة التركيب', 'المواصلات', 'الإجمالي', 'الإضافي'],
      widths: [26, 17, 17, 17, 17, 17, 17],
      values: groupBy(rows, by).map(t => [t.name, t.count, t.meters, t.work, t.transport, t.amount, t.extra]),
      totals: ['المجموع', s.count, s.meters, s.work, s.transport, s.amount, s.extra],
    })
    const shops: Sheet = {
      ...summary('type'), name: 'مقارنة المحلات',
      labels: ['المحل أو الجهة', 'عدد الأعمال', 'عدد الأمتار', 'قيمة التركيب', 'المواصلات', 'الإجمالي', 'الإضافي'],
      values: comparison(ledger.shops, rows, shopKey).map(s => [s.name, s.count, s.meters, s.work, s.transport, s.amount, s.extra]),
    }
    return { title: 'تقارير الأعمال', sheets: [shops, summary('type'), summary('area')] }
  }
  const jobs: Sheet = {
    name: 'أعمال تركيب الستائر', jobs: true,
    labels: ['الاسم', 'عدد الأمتار', 'النوع', 'سعر المتر', 'المنطقة', 'المواصلات', 'الإجمالي', 'الملاحظات', 'الإضافي', 'ملاحظات الإضافي', 'المحل أو الجهة', 'تاريخ العمل', 'رقم السجل'],
    values: rows.map(r => [r.name, r.meters, r.type.name, r.meter_price, r.area?.name ?? '—', r.transport, r.total, r.notes, r.extra, r.extra_notes, r.shop?.name ?? 'غير محدد', r.work_date ?? '', r.id]),
    totals: ['المجموع', s.meters, '', '', '', s.transport, s.amount, '', s.extra, '', '', '', ''],
    widths: [34, 15, 21, 15, 23, 16, 18, 32, 15, 32, 26, 21, 14],
  }
  if (single && rows.length === 1) return {
    title: 'تفاصيل عمل تركيب الستائر',
    sheets: [{ name: rows[0].name, labels: ['البيان', 'التفاصيل'], values: jobs.labels.map((l, i) => [l, jobs.values[0][i]]), widths: [24, 34] }],
  }
  return { title: jobs.name, sheets: [jobs] }
}

export async function spreadsheet(doc: Printable) {
  // The spreadsheet engine is only downloaded when an export is requested.
  const { default: Excel } = await import('exceljs')
  const book = new Excel.Workbook()
  book.creator = 'بن همام'
  for (const data of doc.sheets) {
    const sheet = book.addWorksheet(data.name, {
      views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }],
      pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    })
    data.widths.forEach((width, i) => { sheet.getColumn(i + 1).width = width })
    sheet.addRow(data.labels)
    data.values.forEach(row => {
      const created = sheet.addRow(row)
      if (data.jobs) created.getCell(7).value = {
        formula: `B${created.number}*D${created.number}+F${created.number}`,
        result: Number(row[6]),
      }
    })
    if (data.totals) {
      const footer = sheet.addRow(data.totals)
      data.totals.forEach((cell, i) => {
        if (typeof cell !== 'number' || !data.values.length) return
        const col = sheet.getColumn(i + 1).letter
        footer.getCell(i + 1).value = { formula: `SUM(${col}2:${col}${footer.number - 1})`, result: cell }
      })
    }
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: data.values.length + 1, column: data.labels.length } }
    sheet.eachRow((row, i) => {
      const head = i === 1, total = !!data.totals && i === sheet.rowCount
      row.height = head ? 32 : 27
      row.eachCell((cell, column) => {
        cell.font = { name: 'Arial', bold: head || total || (data.jobs && column === 7), size: 12, color: { argb: head ? 'FFFFFFFF' : 'FF183D37' } }
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: head ? 'FF076C5B' : total ? 'FFD2F3E9' : i % 2 === 0 ? 'FFF3F8F7' : 'FFFFFFFF' } }
        if (typeof cell.value === 'string' && !head) {
          const count = cell.value.split('\n').reduce((n, text) => n + Math.max(1, Math.ceil(text.length / (data.widths[column - 1] - 4))), 0)
          row.height = Math.max(row.height, Math.min(390, count * 19))
        }
        const v = typeof cell.value === 'number' ? cell.value : cell.result
        if (typeof v === 'number') cell.numFmt = Number.isInteger(v) ? '#,##0' : '#,##0.00##'
      })
    })
  }
  if (doc.context) {
    const summary = book.addWorksheet('نطاق التصدير', { views: [{ rightToLeft: true }] })
    summary.getColumn(1).width = 78
    summary.addRow([doc.title])
    summary.addRow([doc.context])
    if (!doc.prices) summary.addRow(['الإجمالي = عدد الأمتار × سعر المتر + المواصلات. الإضافي منفصل.'])
  }
  const buffer = await book.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${doc.title} - ${new Date().toISOString().slice(0, 10)}.xlsx`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export function useDocuments(ledger: Ledger, notify: (message: string, danger?: boolean) => void, scope: DocumentScope) {
  const [printable, setPrintable] = useState<Printable | null>(null)
  const [busy, setBusy] = useState(false)
  const build = (section: Section, jobs: Job[], single = false) => ({
    ...documentFor(section, jobs, ledger, scope.shopKey, single),
    context: [ledger.settings.business, single ? jobs[0]?.shop?.name || 'غير محدد' : scope.label, ledger.settings.currency && `العملة: ${ledger.settings.currency}`].filter(Boolean).join(' · '),
  })
  useEffect(() => {
    const reset = () => setPrintable(null)
    window.addEventListener('afterprint', reset)
    return () => window.removeEventListener('afterprint', reset)
  }, [])
  const prepare = (section: Section, jobs: Job[]) => {
    flushSync(() => setPrintable(prev => prev ?? build(section, jobs)))
  }
  const print = (section: Section, jobs: Job[], single = false) => {
    flushSync(() => setPrintable(build(section, jobs, single)))
    window.print()
  }
  const excel = async (section: Section, jobs: Job[], blank = false) => {
    setBusy(true)
    try {
      const doc = build(section, jobs)
      if (blank) { doc.title = 'قالب استيراد الأعمال'; doc.sheets[0].totals = undefined; doc.context = '' }
      await spreadsheet(doc)
      notify('تم تجهيز ملف Excel للتنزيل')
    } catch {
      notify('تعذّر تجهيز الملف. أعد المحاولة.', true)
    } finally { setBusy(false) }
  }
  const pdf = async (section: Section, jobs: Job[]) => {
    setBusy(true)
    try {
      const { savePdf } = await import('./pdf')
      await savePdf(build(section, jobs))
      notify('تم تجهيز ملف PDF للتنزيل')
    } catch { notify('تعذّر تجهيز PDF. يمكنك استخدام أمر الطباعة.', true) }
    finally { setBusy(false) }
  }
  return { print, prepare, excel, pdf, busy, printable }
}
export type Documents = ReturnType<typeof useDocuments>
