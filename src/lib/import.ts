import { checkNumber, decimal, digits, num, searchText, total, type Fields, type Ledger } from './model'
import { forShop } from './scope'

export type ImportRow = { line: number; values: Map<string, string> }
export async function readWorkbook(file: File): Promise<ImportRow[]> {
  if (!/\.xlsx$/i.test(file.name) || file.size > 3000000) throw new Error('اختر ملف Excel بصيغة xlsx أصغر من ٣ ميغابايت.')
  const { default: Excel } = await import('exceljs')
  const workbook = new Excel.Workbook()
  try { await workbook.xlsx.load(await file.arrayBuffer()) } catch { throw new Error('تعذّرت قراءة ملف Excel. تحقق من الملف وصيغته.') }
  const sheet = workbook.getWorksheet('أعمال تركيب الستائر') ?? workbook.worksheets[0]
  if (!sheet || sheet.columnCount > 60 || sheet.rowCount > 252) throw new Error('اختر ورقة أعمال تحتوي على ٢٥٠ عملًا على الأكثر.')
  const headers = new Map<number, string>()
  sheet.getRow(1).eachCell((cell, col) => {
    const label = cell.text.trim()
    if (Array.from(headers.values()).includes(label)) throw new Error(`عنوان عمود مكرر: ${label}`)
    headers.set(col, label)
  })
  const labels = Array.from(headers.values())
  if (!(labels.includes('الاسم') || labels.includes('اسم العميل')) || !labels.includes('عدد الأمتار') || !labels.includes('النوع')) throw new Error('الأعمدة المطلوبة: الاسم، عدد الأمتار، النوع. يمكنك تنزيل قالب الاستيراد.')
  const rows: ImportRow[] = []
  sheet.eachRow((row, line) => {
    if (line === 1) return
    const values = new Map<string, string>()
    headers.forEach((label, col) => {
      const cell = row.getCell(col)
      if (cell.formula && cell.result == null) throw new Error(`الصف ${line}: احفظ الملف بعد حساب الصيغ في Excel.`)
      const value = cell.formula ? cell.result : cell.value
      if (value && typeof value === 'object' && 'error' in value) throw new Error(`الصف ${line}: قيمة غير صالحة في ${label}.`)
      const text = value instanceof Date ? value.toISOString().slice(0, 10) : cell.formula ? String(cell.result) : cell.text
      values.set(label, text.trim())
    })
    if (line === sheet.rowCount && values.get('الاسم') === 'المجموع' && !values.get('النوع')) return
    if (Array.from(values.values()).some(Boolean)) rows.push({ line, values })
  })
  if (!rows.length || rows.length > 250) throw new Error('اختر من ١ إلى ٢٥٠ عملًا للاستيراد.')
  return rows
}

const signature = (row: Fields) => JSON.stringify([row.name, row.meters, row.type_id, row.meter_price, row.area_id, row.transport, row.notes, row.extra, row.extra_notes, row.shop_id, row.work_date])
function matchName<T extends { name: string }>(items: T[], name: string) {
  if (!name) return undefined
  const exact = items.find(item => item.name === name)
  if (exact) return exact
  const matches = items.filter(item => searchText(item.name) === searchText(name))
  if (matches.length > 1) throw new Error(`الاسم «${name}» يطابق أكثر من بند. اكتب الاسم كما يظهر في البرنامج.`)
  return matches[0]
}
export function inspectRows(rows: ImportRow[], ledger: Ledger, fallback: string) {
  const entries: Fields[] = []
  const errors: string[] = []
  const known = new Set(ledger.jobs.map(signature))
  const books = new Map(ledger.shops.map(s => [s.id, forShop(ledger, s.id)]))
  let duplicates = 0
  for (const { line, values } of rows) {
    try {
      const read = (col: string) => values.get(col) ?? ''
      const name = read('الاسم') || read('اسم العميل')
      if (read('رقم السجل')) {
        const existing = ledger.jobs.find(j => j.id === Number(digits(read('رقم السجل'))))
        if (existing && existing.name === name) { duplicates++; continue }
        throw new Error('رقم سجل غير مطابق. اترك رقم السجل فارغًا للأعمال الجديدة.')
      }
      const shopText = read('المحل أو الجهة') || read('المحل')
      const shop = !shopText || shopText === 'غير محدد' || shopText === '—' ? ledger.shops.find(s => String(s.id) === fallback) : matchName(ledger.shops, shopText)
      if (!shop?.active) throw new Error('اختر محلًا نشطًا أو صحّح اسم المحل.')
      const book = books.get(shop.id)!
      const type = matchName(book.types, read('النوع'))
      const areaName = read('المنطقة')
      const area = matchName(book.areas, areaName)
      if (!name || name.length > 120) throw new Error('اسم العميل مفقود أو طويل.')
      if (!type) throw new Error('النوع غير موجود في دليل الأسعار.')
      if (!area && areaName && !['—', '-', 'دون منطقة'].includes(areaName)) throw new Error('المنطقة غير موجودة في الدليل.')
      const number = (col: string, fallback?: number) => {
        const raw = read(col) || String(fallback ?? '')
        const issue = checkNumber(raw, col === 'عدد الأمتار' || col === 'سعر المتر', col === 'عدد الأمتار' ? 99999.99 : undefined)
        if (issue) throw new Error(`${col}: ${issue}`)
        return Number(decimal(raw))
      }
      const meters = number('عدد الأمتار'), meter_price = number('سعر المتر', type.price)
      const transport = number('المواصلات', area?.price || 0), extra = number('الإضافي', 0)
      const calculated = total(meters, meter_price, transport)
      const supplied = read('الإجمالي')
      const amount = Number(decimal(supplied))
      if (supplied && (!Number.isFinite(amount) || Math.abs(amount - calculated) > 0.000001)) throw new Error(`الإجمالي ${supplied} لا يطابق ${num(calculated)}. راجع الأمتار والسعر والمواصلات قبل الاستيراد.`)
      const work_date = digits(read('تاريخ العمل')) || null
      if (work_date && (!/^\d{4}-\d\d-\d\d$/.test(work_date) || !Number.isFinite(Date.parse(work_date)) || new Date(work_date).toISOString().slice(0, 10) !== work_date)) throw new Error('استخدم تاريخًا صحيحًا بصيغة YYYY-MM-DD.')
      const notes = read('الملاحظات'), extra_notes = read('ملاحظات الإضافي')
      if (notes.length > 1500 || extra_notes.length > 1500) throw new Error('تجاوزت الملاحظات ١٥٠٠ حرف.')
      const row: Fields = { shop_id: shop.id, name, type_id: type.id, area_id: area?.id ?? null, meters, meter_price, transport, extra, work_date, notes, extra_notes }
      const hash = signature(row)
      if (known.has(hash)) duplicates++
      else { entries.push(row); known.add(hash) }
    } catch (e) { errors.push(`الصف ${line}: ${e instanceof Error ? e.message : 'بيانات غير صالحة'}`) }
  }
  return { entries, errors, duplicates }
}
