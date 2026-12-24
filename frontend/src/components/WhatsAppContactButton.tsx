import { MessageCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiFetch, type ApiPublicSettings } from '../api/client';

const FALLBACK_WHATSAPP = '201220959259';

let settingsPromise: Promise<string> | null = null;

function loadWhatsappNumber(): Promise<string> {
  if (!settingsPromise) {
    settingsPromise = apiFetch<{ settings: ApiPublicSettings }>('/api/settings')
      .then((res) => res.settings.whatsappNumber?.replace(/\D/g, '') || FALLBACK_WHATSAPP)
      .catch(() => FALLBACK_WHATSAPP);
  }
  return settingsPromise;
}

interface WhatsAppContactButtonProps {
  message: string;
  label?: string;
  className?: string;
}

export function WhatsAppContactButton({
  message,
  label = 'التواصل عبر واتساب',
  className = '',
}: WhatsAppContactButtonProps) {
  const [whatsappNumber, setWhatsappNumber] = useState(FALLBACK_WHATSAPP);

  useEffect(() => {
    let active = true;
    void loadWhatsappNumber().then((number) => {
      if (active) setWhatsappNumber(number);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <a
      href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`}
      target="_blank"
      rel="noreferrer"
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-[14px] border border-success/40 bg-success-bg px-4 text-sm font-bold text-success hover:border-success ${className}`}
    >
      <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </a>
  );
}
