import type { AdminOrder, ApiCustomRequest } from '../api/client';

function whatsappUrl(mobile: string, text: string): string {
  const digits = mobile.replace(/\D/g, '');
  const number = digits.startsWith('20') ? digits : `20${digits.replace(/^0/, '')}`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

/** رسالة واتساب للزبون تتغير حسب حالة الطلب العادي الحالية. */
export function orderWhatsappUrl(order: AdminOrder): string {
  const head = `مرحبا ${order.customerName}، بخصوص طلبك من Petal رقم ${order.orderCode}:`;
  const remainder = Math.max(0, order.total - order.depositPaid);
  let body: string;
  switch (order.status) {
    case 'pending_confirmation':
      body = `وصلنا طلبك وهو قيد التأكيد. الإجمالي ${order.total} ج.م. والعربون المطلوب ${order.depositDue} ج.م. عبر إنستاباي، وهنأكد الطلب معاك قبل بدء التنفيذ.`;
      break;
    case 'awaiting_deposit':
      body = `تم تأكيد طلبك وبانتظار العربون ${order.depositDue} ج.م. عبر إنستاباي علشان نبدأ التنفيذ. ابعت صورة التحويل هنا بعد الدفع.`;
      break;
    case 'deposit_confirmed':
      body = `تم استلام وتأكيد العربون ${order.depositPaid} ج.م.، شكرا لك. الخطوة التالية بدء تنفيذ طلبك، والمتبقي ${remainder} ج.م. عند الاستلام.`;
      break;
    case 'in_production':
      body = 'طلبك قيد التنفيذ الآن، وهنبلغك أول ما يجهز للتوصيل.';
      break;
    case 'ready':
      body = `طلبك جاهز للتوصيل إلى ${order.zoneSnapshot.name}. المتبقي عند الاستلام ${remainder} ج.م.، برجاء تأكيد أن العنوان والهاتف متاحين لاستلام الطلب.`;
      break;
    case 'out_for_delivery':
      body = `طلبك خرج للتوصيل وهو في الطريق إليك الآن. المتبقي عند الاستلام ${remainder} ج.م.، برجاء تجهيزه والرد على مكالمة التوصيل.`;
      break;
    case 'delivered':
      body = 'تم تسليم طلبك بنجاح، شكرا لطلبك من Petal. نتمنى يعجبك، ولو فيه أي ملحوظة ابعتلنا هنا.';
      break;
    case 'cancelled':
      body = 'تم إلغاء طلبك. لو الإلغاء مش منك أو عندك استفسار عن العربون، ابعتلنا هنا وهنراجع معاك.';
      break;
    default:
      body = `حالة طلبك الحالية: ${order.statusLabel}.`;
  }
  return whatsappUrl(order.mobile, `${head}\n${body}`);
}

/** رسالة واتساب للزبون تتغير حسب حالة طلب التصميم الخاص الحالية. */
export function customRequestWhatsappUrl(req: ApiCustomRequest): string {
  const codePart = req.requestCode ? ` رقم ${req.requestCode}` : '';
  const head = `مرحبا ${req.customerName}، بخصوص طلب التصميم الخاص من Petal${codePart}:`;
  const depositPaid = req.depositPaid ?? 0;
  const remainder =
    req.quotedPrice !== undefined ? Math.max(0, req.quotedPrice - depositPaid) : undefined;
  let body: string;
  switch (req.status) {
    case 'new':
      body = 'وصلنا طلب التصميم الخاص وهو قيد المراجعة. هنحدد السعر ومدة التنفيذ ونبلغك هنا.';
      break;
    case 'quoted':
      body = `السعر المقترح ${req.quotedPrice} ج.م.، والعربون ${req.quotedDeposit} ج.م. عبر إنستاباي، ومدة التنفيذ ${req.quotedLeadTime}.${req.quoteNote ? ` ${req.quoteNote}` : ''} برجاء تأكيد الموافقة على السعر علشان نكمل.`;
      break;
    case 'accepted':
      body = `تمت الموافقة على السعر ${req.quotedPrice} ج.م.، وبانتظار العربون ${req.quotedDeposit} ج.م. عبر إنستاباي علشان نبدأ التنفيذ. ابعت صورة التحويل هنا بعد الدفع.`;
      break;
    case 'deposit_confirmed':
      body = `تم استلام وتأكيد العربون ${depositPaid} ج.م.، شكرا لك. الخطوة التالية بدء تنفيذ التصميم، والمتبقي ${remainder} ج.م. عند الاستلام.`;
      break;
    case 'in_production':
      body = 'تصميمك الخاص قيد التنفيذ الآن، وهنبلغك أول ما يجهز للتوصيل.';
      break;
    case 'ready':
      body = `طلبك الخاص جاهز للتوصيل. المتبقي عند الاستلام ${remainder} ج.م.، برجاء تأكيد العنوان والهاتف المتاح لاستلام الطلب.`;
      break;
    case 'out_for_delivery':
      body = `طلبك الخاص خرج للتوصيل وهو في الطريق إليك الآن. المتبقي عند الاستلام ${remainder} ج.م.، برجاء تجهيزه والرد على مكالمة التوصيل.`;
      break;
    case 'delivered':
      body = 'تم تسليم طلبك الخاص بنجاح، شكرا لطلبك من Petal. نتمنى يعجبك، ولو فيه أي ملحوظة ابعتلنا هنا.';
      break;
    case 'rejected':
      body = 'بعد مراجعة طلب التصميم الخاص تعذر تنفيذه حاليا. لو حابب نبحث بديل قريب من فكرتك، ابعتلنا هنا.';
      break;
    case 'cancelled':
      body = 'تم إلغاء طلب التصميم الخاص. لو عندك استفسار عن العربون، ابعتلنا هنا وهنراجع معاك.';
      break;
    default:
      body = 'هنبلغك بأي تحديث على طلبك هنا.';
  }
  return whatsappUrl(req.mobile, `${head}\n${body}`);
}
