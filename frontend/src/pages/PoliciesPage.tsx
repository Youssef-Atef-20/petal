import { STORE_CONFIG } from '../data/seed';

const POLICY_SECTIONS = [
  {
    title: 'الصنع عند الطلب (Made to Order)',
    body: 'كل منتجات Petal تُصنع يدويًا بعد تأكيد الطلب واستلام العربون. لا يوجد مخزون جاهز للتسليم الفوري، وقد تظهر فروق طفيفة طبيعية تميّز القطع اليدوية ولا تُعد عيبًا.',
  },
  {
    title: 'الدفع والعربون',
    body: 'العربون ٥٠٪ من قيمة الطلب يُحوّل عبر إنستاباي فقط قبل بدء التصنيع، ويُدفع المبلغ المتبقي عند الاستلام. لا يبدأ التنفيذ إلا بعد تأكيد استلام التحويل فعليًا.',
  },
  {
    title: 'الإلغاء والاسترداد',
    body: 'يمكنك الإلغاء واسترداد العربون كاملًا قبل بدء التنفيذ. بعد بدء التنفيذ يكون العربون غير قابل للاسترداد، باستثناء الحالات الناتجة عن خطأ من جهة المتجر.',
  },
  {
    title: 'المرتجعات والعيوب والكسر',
    body: 'يتاح الإصلاح أو الاستبدال فقط في حالة وجود عيب صناعة أو كسر عند التسليم أو استلام منتج خاطئ. لا يتوفر استرجاع لمجرد تغيير الرأي في المنتجات المصنوعة عند الطلب أو المعدلة.',
  },
  {
    title: 'التوصيل داخل المنصورة فقط',
    body: 'التوصيل منزلي داخل مدينة المنصورة فقط، برسوم حسب الحي أو المنطقة تظهر بوضوح قبل تأكيد الطلب. لا يتوفر استلام شخصي في الإطلاق الأول.',
  },
  {
    title: 'الخصوصية وحماية البيانات',
    body: 'نجمع فقط البيانات اللازمة لتجهيز الطلب والتواصل والتوصيل. لا ننشر أي صورة أو رأي لعميلة دون موافقتها، ولا نعرض العنوان الكامل في صفحة تتبع الطلب.',
  },
];

export function PoliciesPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-6 space-y-2">
        <h1 className="text-3xl font-extrabold text-ink">السياسات وطريقة الطلب</h1>
        <p className="text-sm text-muted">إصدار المسودة: {STORE_CONFIG.policyVersion}</p>
      </div>

      <div className="space-y-4">
        {POLICY_SECTIONS.map((section) => (
          <section
            key={section.title}
            className="rounded-[18px] border border-border bg-surface p-5 shadow-[var(--shadow-card)]"
          >
            <h2 className="text-lg font-bold text-maroon">{section.title}</h2>
            <p className="mt-2 text-base leading-relaxed text-ink/90">{section.body}</p>
          </section>
        ))}
      </div>
    </div>
  );
}
