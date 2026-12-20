import { PDFDocument, PageSizes } from 'pdf-lib'
import { num, today } from './model'
import type { Printable } from './documents'

// Native canvas text layout preserves Arabic joining and bidirectional numbers
// even when the device opening the exported file has no Arabic fonts installed.
export async function savePdf(doc: Printable) {
  await document.fonts.ready
  const pdf = await PDFDocument.create()
  pdf.setTitle(doc.title)
  pdf.setCreator('بن همام')
  const w = 1684, h = 1190, pad = 54, usable = w - pad * 2
  const canvas = document.createElement('canvas')
  canvas.width = w * 1.5; canvas.height = h * 1.5
  const ctx = canvas.getContext('2d')!
  ctx.scale(1.5, 1.5); ctx.textBaseline = 'middle'; ctx.direction = 'rtl'
  const font = (size = 16, weight = 460) => { ctx.font = `${weight} ${size}px 'Inter Variable', 'Alexandria Variable', sans-serif` }
  const write = (str: string, x: number, y: number, width: number, color: string, align: CanvasTextAlign = 'right') => {
    ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(str, x, y, width)
  }
  let y = 0
  const start = () => {
    ctx.fillStyle = 'white'; ctx.fillRect(0, 0, w, h)
    font(31, 700); write(`بن همام  |  ${doc.title}`, w - pad, 61, usable * .7, '#085e51')
    font(18); write(today(), pad, 61, usable * .28, '#516268', 'left')
    write(doc.context || '', w - pad, 109, usable, '#475a5f')
    y = 145
  }
  const finish = async () => {
    font(15)
    write(String(pdf.getPageCount() + 1), pad, h - 35, 76, '#526569', 'left')
    if (!doc.prices) write('الإجمالي = عدد الأمتار × سعر المتر + المواصلات. الإضافي منفصل عن الإجمالي.', w - pad, h - 35, usable - 120, '#526569')
    const png = await pdf.embedPng(canvas.toDataURL('image/png'))
    const page = pdf.addPage([PageSizes.A4[1], PageSizes.A4[0]])
    page.drawImage(png, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() })
  }
  function split(text: string, width: number) {
    const output: string[] = []
    for (const paragraph of text.split('\n')) {
      let line = ''
      for (const word of paragraph.split(' ')) {
        const next = line ? line + ' ' + word : word
        if (line && ctx.measureText(next).width > width) { output.push(line); line = word }
        else line = next
        if (ctx.measureText(line).width > width) {
          let cut = ''
          for (const char of line) {
            if (ctx.measureText(cut + char).width > width) { output.push(cut); cut = '' }
            cut += char
          }
          line = cut
        }
      }
      output.push(line)
    }
    return output
  }
  start()
  for (const sheet of doc.sheets) {
    const weights = sheet.widths.map(n => Math.min(29, Math.max(n, 17)))
    const total = weights.reduce((a, b) => a + b, 0)
    const widths = weights.map(v => usable * v / total)
    const head = () => {
      font(21, 630); write(sheet.name, w - pad, y + 16, usable, '#1c3f38'); y += 47
      ctx.fillStyle = '#087864'; ctx.fillRect(pad, y, usable, 47)
      font(15, 580)
      let x = w - pad
      sheet.labels.forEach((label, i) => { write(label, x - widths[i] / 2, y + 23, widths[i] - 10, '#fff', 'center'); x -= widths[i] })
      y += 47
    }
    if (y > h - 265) { await finish(); start() }
    head()
    const rows = sheet.totals ? [...sheet.values, sheet.totals] : sheet.values
    for (const [i, row] of rows.entries()) {
      const final = sheet.totals && i === rows.length - 1
      font(16, final ? 680 : 460)
      const lines = row.map((v, j) => split(typeof v === 'number' ? num(v) : v, widths[j] - 16))
      const max = Math.max(...lines.map(arr => arr.length))
      for (let begin = 0; begin < max;) {
        if (y + 48 > h - 70) { await finish(); start(); head() }
        const n = Math.min(max - begin, Math.floor((h - 70 - y - 24) / 24))
        const height = 24 + n * 24
        ctx.fillStyle = final ? '#def5ee' : i % 2 ? '#f1f7f6' : '#fbfcfc'; ctx.fillRect(pad, y, usable, height)
        font(16, final ? 680 : 460)
        let x = w - pad
        lines.forEach((arr, j) => {
          const block = arr.slice(begin, begin + n)
          block.forEach((line, k) => write(line, x - widths[j] / 2, y + height / 2 + (k - (block.length - 1) / 2) * 24, widths[j] - 10, final ? '#065748' : '#263a40', 'center'))
          x -= widths[j]
        })
        begin += n; y += height
      }
    }
    y += 35
  }
  await finish()
  const data = await pdf.save()
  const url = URL.createObjectURL(new Blob([new Uint8Array(data)], { type: 'application/pdf' }))
  const link = document.createElement('a')
  link.href = url; link.download = `${doc.title} - ${new Date().toISOString().slice(0, 10)}.pdf`
  document.body.appendChild(link); link.click(); link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
