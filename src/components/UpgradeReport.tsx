import { useCallback, useEffect, useState } from 'react'
import { ChevronRight, ClipboardCheck, DatabaseBackup, Info, LoaderCircle, Printer, Store } from 'lucide-react'
import { messageOf, num, sum, total, type RecordRow } from '../lib/model'
import { request } from '../lib/store'
import { Problem } from './Primitives'

type AuditRow = Pick<RecordRow, 'meters' | 'meter_price' | 'transport' | 'extra' | 'created_at'>
interface Original { captured: string; sha256: string; types: number; areas: number; jobs: AuditRow[] }

function Balance({ title, stats }: { title: string; stats: ReturnType<typeof sum> }) {
  return <tr><td>{title}</td><td data-label="عدد الأعمال">{num(stats.count)}</td><td data-label="الأمتار">{num(stats.meters)}</td>
    <td data-label="التركيب">{num(stats.work)}</td><td data-label="المواصلات">{num(stats.transport)}</td>
    <td className="total-col" data-label="الإجمالي">{num(stats.amount)}</td><td data-label="الإضافي">{num(stats.extra)}</td></tr>
}

function OriginalBalances({ original }: { original: Original }) {
  const records = original.jobs.map(r => ({ ...r, total: total(r.meters, r.meter_price, r.transport) }))
  const first = records[0]?.created_at
  const added = sum(records.filter(r => r.created_at !== first))
  return <>
    <p>حفظنا نسخة من جداول الأعمال والأنواع والمناطق قبل تعديل بنية قاعدة البيانات، في <bdi>{new Date(original.captured).toLocaleString('ar-EG-u-ca-gregory-nu-latn', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' })}</bdi> بالتوقيت العالمي. يعرض الجدول أرقام تلك النسخة، لا الأرصدة المتغيرة اليوم.</p>
    <div className="breakdown"><div className="table-scroll"><table><thead><tr><th>مصدر الأعمال</th><th>عدد الأعمال</th><th>الأمتار</th><th>التركيب</th><th>المواصلات</th><th>الإجمالي</th><th>الإضافي</th></tr></thead>
      <tbody><Balance title="الجدول الأول" stats={sum(records.filter(r => r.created_at === first))}/><Balance title="أُضيف قبل الترقية" stats={added}/><Balance title="عند الترقية" stats={sum(records)}/></tbody>
    </table></div></div>
    <p>الفرق عن الجدول الأول يعود إلى عمل كان محفوظًا بالفعل بقيمة <bdi>{num(added.amount)}</bdi> وإضافي منفصل قدره <bdi>{num(added.extra)}</bdi>. وجدنا كذلك {original.types} أنواع تركيب و{original.areas} منطقة. لم نُعد استيراد الجدول الأصلي، ولم نفترض عملة.</p>
    <p>قارنا جميع حقول الجداول الثلاثة بالنسخة بعد الترقية، بما فيها المعرّفات والأسماء والأسعار والمواصلات والملاحظات وملاحظات الإضافي. تطابقت القيم. كما طابق ملف النسخة المنزّل البيانات الأصلية.</p>
    <div className="audit-digest"><strong>بصمة النسخة قبل الترقية</strong> <code dir="ltr">SHA-256: {original.sha256}</code></div>
  </>
}

export function UpgradeReport() {
  const [original, setOriginal] = useState<Original | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    try { setOriginal(await request<Original>('archives?release=2')); setError('') }
    catch (e) { setError(messageOf(e)) }
  }, [])
  useEffect(() => { const timer = setTimeout(load, 0); return () => clearTimeout(timer) }, [load])
  return <article className="upgrade-report">
    <div className="profile-return"><a href="#settings"><ChevronRight/>إعدادات البرنامج</a><button className="btn secondary" disabled={!original} onClick={() => window.print()}><Printer/>طباعة أو حفظ PDF</button></div>
    <h1>بن همام | تقرير الإصدار الثاني والاختبارات</h1>
    <section className="panel"><h2><DatabaseBackup/>ما كان محفوظًا قبل الترقية</h2>
      {original ? <OriginalBalances original={original}/> : error ? <><Problem text={error}/><button className="text-link" onClick={load}>إعادة المحاولة</button></> : <div role="status" className="loading-message"><LoaderCircle className="animate-spin"/>جارٍ التحقق من النسخة…</div>}
    </section>
    <section className="panel"><h2><Store/>ربط المحلات وحماية الحسابات</h2>
      <p>طوّرنا المشروع وقاعدة Supabase نفسيهما، مع إبقاء سجل الأعمال ودليل الأسعار والحاسبة والبحث والفرز والتكرار والطباعة والمظهرين الفاتح والداكن. أُضيفت جداول منفصلة للمحلات وروابط الأعمال والأسعار الخاصة والإعدادات والنسخ، دون حذف أو إعادة تسمية أي حقل قديم.</p>
      <p><strong>المحلات والجهات:</strong> أُضيفت أسماء باوزير وبن همام وباشنتوف فقط. العمل الجديد يتطلب محلًا نشطًا واسم عميل مستقلًا. لا يُحذف المحل؛ إيقافه يمنع الأعمال الجديدة ويحفظ تاريخه وأسعاره.</p>
      <p><strong>الأعمال السابقة:</strong> بقيت «غير محدد» في السجل العام. من «المحلات والجهات» اختر «مراجعة الأعمال»، حدّد الجهة والأعمال ثم راجع القائمة وأكّد. يضيف التعيين رابطًا فقط، دون إعادة التسعير. لا يُستخدم وقت إدخال السجل كتاريخ تركيب.</p>
      <p><strong>الإجمالي = عدد الأمتار × سعر المتر + المواصلات.</strong> لم يتغيّر الحساب، والإضافي خارج الإجمالي. تسري الأسعار المشتركة ما لم يُخصَّص سعر للنوع أو المنطقة. تبقى التكاليف المعتمدة محفوظة داخل العمل نفسه. العملة تسمية عرض فقط.</p>
      <p><strong>لوحة التحكم والتقارير:</strong> يمكن عرض كل المحلات أو محل واحد ومقارنة المبالغ والأمتار والإضافات. تتبع النتائج والتصديرات الفترة المحددة. تظهر الأعمال التي لا تاريخ لها في «كل الفترات» أو «دون تاريخ» فقط.</p>
    </section>
    <section className="panel audit-tests"><h2><ClipboardCheck/>نتائج الاختبارات العملية</h2>
      <p>استُخدم متصفح Chromium مع نسخة البناء ومعالجات الخادم الفعلية. وُجّهت اختبارات الكتابة إلى جداول اختبار منفصلة في Supabase. الأرقام التالية تخص الاختبار وحده ولم تُضف إلى سجل النشاط.</p>
      <dl>
        <div><dt>المحلات</dt><dd>نجحت إضافة محل وتغيير اسمه وإيقاف محل مرتبط ثم تفعيله. رُفض حذف المحل وإدخال عمل دون جهة أو لجهة موقوفة، وبقيت الأعمال متاحة.</dd></div>
        <div><dt>عزل الحسابات</dt><dd>باوزير: <bdi dir="ltr">6 × 1,350 + 2,400 = 10,500</bdi> وإضافي 250. بن همام: <bdi dir="ltr">2.5 × 1,200 + 2,000 = 5,000</bdi> وإضافي 80. ظهر كل عمل في ملفه وحده. بلغ مجموع العملين <bdi>15,500</bdi> والإضافي 330.</dd></div>
        <div><dt>الأسعار والتعيين</dt><dd>بعد رفع سعر باوزير إلى <bdi>1,400</bdi> والمواصلات إلى <bdi>2,700</bdi> بقي عمله <bdi>10,500</bdi>. لم يغيّر تعديل الملاحظات أو العودة للسعر المشترك المبلغ. عُيّن عمل منفردًا وعملان معًا، وتطابقت كل حقول الأعمال الأصلية قبل التعيين وبعده.</dd></div>
        <div><dt>البحث والتصفية</dt><dd>أظهر البحث بالعربية وتصفية المنطقة النتائج المتوقعة. في ديسمبر 2026 ظهر لباوزير <bdi>10,500</bdi> ولبن همام صفر لأن عمله كان في نوفمبر. لم تدخل الأعمال غير المؤرخة في الفترة.</dd></div>
        <div><dt>التصدير والدقة</dt><dd>فُتح ملف Excel وفُحص اتجاهه ومجاميعه ونطاق التصفية، وفُتحت ملفات PDF وعُرضت صفحاتها. في اختبار الكسور طابقت نتيجة <bdi>65,390.6938</bdi> حسابًا عشريًا مستقلًا ومجموع Excel لأحد عشر عملًا.</dd></div>
        <div><dt>استمرار الحفظ</dt><dd>بعد إغلاق المتصفح وبدء متصفح وعمليات خادم جديدة، بقيت بيانات المحلات والأسعار والملاحظات والإعدادات. تطابقت حصتا المحلين بعد التعيين: <bdi dir="ltr">14,100 + 7,250 = 21,350</bdi>.</dd></div>
        <div><dt>الاستيراد والاستعادة</dt><dd>رُفض إجمالي مخالف للمعادلة، ثم استُورد عملان لجهتين وتوقف تكرارهما. رُفض ملف نسخة معدّل. أُرشف عمل ثم استُعيد بنفس بياناته، واستُعيد بند سعر مفقود دون استبدال بقية البنود. رُفض تعديل قديم وتأكيد استعادة لا يطابق المعاينة.</dd></div>
      </dl>
    </section>
    <section className="panel"><h2><Info/>المشكلات والحدود</h2>
      <p>أُلغي أول تنزيل مباشر للنسخة في بيئة الاختبار. عُدّل التنزيل ليتحقق المتصفح من استجابة الخادم قبل حفظ الملف، ثم نجح التنزيل وفحص البصمة والاستعادة. لم نغيّر المعادلة عند اختلاف أحد توقعات الاختبار؛ حسمها حساب عشري مستقل.</p>
      <p>الاستعادة تدمج الناقص وتعيد المؤرشف بآخر قيمه. لا تستبدل تعديلات أحدث ولا تعيد إنشاء قاعدة مفقودة. يجب أن يطابق ملف JSON نسخة محفوظة في المشروع. يُدعَم استيراد XLSX حتى 250 عملًا و3 ميغابايت في الدفعة. يحفظ التنزيل المباشر لـ PDF الصفحات بصريًا؛ استخدم Excel للبحث والتحرير.</p>
      <p>النظام لإدارة موحّدة؛ الفصل بين المحلات في العرض والحسابات لا يمنح كل محل حساب دخول خاصًا. لا تشارك وصول الإدارة مع من لا يحق له رؤية الجميع. لم نختبر انقطاع الخادم أثناء عملية متعددة الجداول، أو أحمالًا كبيرة، أو أجهزة فعلية بجميع المتصفحات. اختُبر التخطيط بعروض من 320 إلى 1440 بكسل.</p>
    </section>
  </article>
}
