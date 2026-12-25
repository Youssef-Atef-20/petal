import { Check, Copy, ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiFetch, type ApiPublicSettings } from '../api/client';
import { Price } from './Price';

let settingsPromise: Promise<ApiPublicSettings> | null = null;

function loadSettings(): Promise<ApiPublicSettings> {
  settingsPromise ??= apiFetch<{ settings: ApiPublicSettings }>('/api/settings')
    .then((res) => res.settings)
    .catch((error: unknown) => {
      settingsPromise = null;
      throw error;
    });
  return settingsPromise;
}

interface InstapayPayButtonProps {
  /** مبلغ العربون المطلوب دفعه الآن. */
  amount: number;
  /** بيانات إنستاباي إن كانت متوفرة عند المستدعي، وإلا تجلب من الإعدادات. */
  details?: string;
}

/**
 * زرار دفع العربون على إنستاباي.
 * رابط إنستاباي الشخصي بيملأ بيانات المستلم فقط ولا يقبل تمرير مبلغ،
 * فبنعرض المبلغ بوضوح مع زرار نسخ علشان الزبون يكتبه من غير غلطة.
 */
export function InstapayPayButton({ amount, details }: InstapayPayButtonProps) {
  const [fetchedDetails, setFetchedDetails] = useState<string | undefined>(undefined);
  const [copied, setCopied] = useState(false);

  const hasExplicitDetails = Boolean(details && details.trim().length > 0);

  useEffect(() => {
    if (hasExplicitDetails) return;
    let active = true;
    loadSettings()
      .then((settings) => {
        if (active) setFetchedDetails(settings.instapayDetails ?? '');
      })
      .catch(() => {
        if (active) setFetchedDetails('');
      });
    return () => {
      active = false;
    };
  }, [hasExplicitDetails]);

  const value = (hasExplicitDetails ? (details ?? '') : (fetchedDetails ?? '')).trim();
  if (!value) return null;

  const url = value.match(/https?:\/\/\S+/)?.[0];

  const copyAmount = async () => {
    try {
      await navigator.clipboard.writeText(String(amount));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // النسخ إضافة مساعدة، المبلغ ظاهر أصلا.
    }
  };

  if (!url) {
    return (
      <p className="rounded-[12px] border border-blush bg-surface-blush p-3 text-sm font-medium text-ink">
        بيانات إنستاباي: <span dir="ltr" className="font-bold">{value}</span>
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-[16px] bg-[#5b2d8e] px-5 text-base font-bold text-white hover:bg-[#4a2375]"
        >
          <ExternalLink className="h-5 w-5" aria-hidden="true" />
          <span>
            ادفع العربون على إنستاباي (<Price amount={amount} className="text-white" />)
          </span>
        </a>
        <button
          type="button"
          onClick={() => void copyAmount()}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[16px] border border-border-strong bg-surface px-4 text-sm font-bold text-ink hover:border-maroon"
        >
          {copied ? (
            <Check className="h-4 w-4 text-success" aria-hidden="true" />
          ) : (
            <Copy className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{copied ? 'اتنسخ المبلغ' : 'نسخ المبلغ'}</span>
        </button>
      </div>
      <p className="text-xs leading-relaxed text-muted">
        الزرار هيفتح إنستاباي على حساب Petal جاهز، اكتب المبلغ{' '}
        <Price amount={amount} className="text-ink" /> وابعت صورة التحويل على واتساب علشان نأكد
        العربون ونبدأ التنفيذ.
      </p>
    </div>
  );
}
