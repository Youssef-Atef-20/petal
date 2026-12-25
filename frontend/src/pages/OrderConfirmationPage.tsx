import { CheckCircle2, MessageCircle, PackageSearch } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { CopyOrderCode } from '../components/CopyOrderCode';
import { InstapayPayButton } from '../components/InstapayPayButton';
import { Price } from '../components/Price';
import { StatusPill } from '../components/StatusPill';

interface StoredOrderConfirmation {
  orderCode: string;
  zoneName: string;
  total: number;
  depositDue: number;
  remainder: number;
  instapayDetails?: string;
  whatsappUrl?: string;
}

export function OrderConfirmationPage() {
  const { orderNumber } = useParams();

  let order: StoredOrderConfirmation | null = null;
  try {
    const raw = window.sessionStorage.getItem('petal_last_order');
    if (raw) {
      const parsed = JSON.parse(raw) as StoredOrderConfirmation;
      if (parsed.orderCode === orderNumber) {
        order = parsed;
      }
    }
  } catch {
    order = null;
  }

  const displayOrderNumber = orderNumber ?? '';
  const whatsappUrl =
    order?.whatsappUrl ??
    `https://wa.me/201220959259?text=${encodeURIComponent(
      `مرحبا Petal، طلب تأكيد الطلب رقم ${displayOrderNumber}`,
    )}`;

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="space-y-5 rounded-[20px] border border-border bg-surface p-5 text-center shadow-[var(--shadow-card)] sm:p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success-bg text-success">
          <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
        </div>

        <div className="space-y-2">
          <StatusPill label="بانتظار التأكيد" tone="info" />
          <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">
            تم حفظ الطلب بنجاح
          </h1>
          <p className="text-base text-muted">
            يرجى الاحتفاظ برقم الطلب التالي لمتابعة حالته وتأكيده عبر واتساب:
          </p>
          <div className="pt-1">
            <CopyOrderCode orderCode={displayOrderNumber} variant="prominent" />
          </div>
          <p className="text-sm text-muted">
            يرجى حفظ رقم الطلب لاستخدامه في متابعة حالة الطلب.
          </p>
        </div>

        {order && (
          <div className="space-y-2 rounded-[16px] border border-border bg-cream p-4 text-start text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">المنطقة</span>
              <span className="font-semibold text-ink">{order.zoneName}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">الإجمالي</span>
              <Price amount={order.total} className="text-ink" />
            </div>
            <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
              <span className="font-bold text-maroon">عربون ٥٠٪ عبر إنستاباي</span>
              <Price amount={order.depositDue} className="text-base text-maroon" />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">المتبقي عند الاستلام</span>
              <Price amount={Math.max(0, order.total - order.depositDue)} className="text-ink" />
            </div>
            <div className="mt-2">
              <InstapayPayButton
                amount={order.depositDue}
                details={order.instapayDetails || undefined}
              />
            </div>
            <div className="mt-2 rounded-[12px] border border-blush bg-surface-blush p-3 text-sm leading-relaxed text-ink">
              <p className="font-bold text-maroon">الخطوات التالية لبدء التنفيذ:</p>
              <ol className="mt-1 list-decimal space-y-0.5 ps-5 text-xs sm:text-sm">
                <li>تحويل مبلغ العربون عبر إنستاباي.</li>
                <li>إرسال صورة التحويل على واتساب عبر الزر بالأسفل.</li>
                <li>يبدأ تنفيذ القطعة فورا بعد تأكيد استلام العربون.</li>
              </ol>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-3 sm:flex-row">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-[16px] bg-maroon px-5 text-base font-bold text-white hover:bg-maroon-dark"
          >
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
            <span>تأكيد الطلب عبر واتساب</span>
          </a>

          <Link
            to="/track"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[16px] border border-border-strong bg-surface px-5 text-sm font-bold text-ink hover:border-maroon"
          >
            <PackageSearch className="h-4 w-4" aria-hidden="true" />
            <span>تتبع الطلب</span>
          </Link>
        </div>

        <p className="text-xs text-muted">
          الطلب محفوظ في لوحة التحكم حتى لو لم يتم فتح واتساب الآن.
        </p>
      </div>
    </div>
  );
}