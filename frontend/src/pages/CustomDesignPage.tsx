import { CheckCircle2, ImagePlus, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, apiFetch, uploadToCloudinarySigned } from '../api/client';
import { CopyOrderCode } from '../components/CopyOrderCode';
import { FormField } from '../components/FormField';
import { WhatsAppContactButton } from '../components/WhatsAppContactButton';
import { useAppSelector } from '../store/hooks';
import { fieldInputClass, isValidEgyptianMobile } from '../utils/format';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function CustomDesignPage() {
  const { role, customer, initialized } = useAppSelector((state) => state.auth);
  const [nameOverride, setName] = useState<string | null>(null);
  const [phoneOverride, setPhone] = useState<string | null>(null);
  const name = nameOverride ?? (role === 'customer' ? (customer?.name ?? '') : '');
  const phone = phoneOverride ?? (role === 'customer' ? (customer?.mobile ?? '') : '');
  const [idea, setIdea] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadAreaRef = useRef<HTMLDivElement>(null);
  const [errors, setErrors] = useState<{ name?: string; phone?: string; idea?: string }>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submittedMessage, setSubmittedMessage] = useState('');
  const [submittedRequestCode, setSubmittedRequestCode] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const clearSelectedFile = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
    setFileError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setFileError('نوع الصورة غير مدعوم. يرجى اختيار صورة بصيغة JPG أو PNG أو WebP.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setFileError('حجم الصورة كبير جدا. الحد الأقصى المسموح به هو ٥ ميجابايت.');
      e.target.value = '';
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFileError(null);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const next: { name?: string; phone?: string; idea?: string } = {};
    if (name.trim().length < 2) next.name = 'يرجى كتابة الاسم.';
    if (!isValidEgyptianMobile(phone)) next.phone = 'يرجى إدخال رقم موبايل مصري صحيح.';
    if (idea.trim().length < 15) next.idea = 'يرجى توضيح الفكرة أو التخصيص المطلوب (١٥ حرفا على الأقل).';
    setErrors(next);

    if (!selectedFile) {
      setFileError('لازم ترفع صورة مرجعية للتصميم المطلوب.');
      if (Object.keys(next).length === 0) {
        uploadAreaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        uploadAreaRef.current?.focus();
      }
      return;
    }

    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    try {
      const referenceImageIds: string[] = [];
      try {
        const uploaded = await uploadToCloudinarySigned(
          selectedFile,
          '/api/uploads/custom-reference',
          'custom_reference',
        );
        referenceImageIds.push(uploaded.publicId);
      } catch (uploadErr) {
        // If Cloudinary isn't configured yet, let the user know clearly instead of silently dropping
        if (uploadErr instanceof ApiError && uploadErr.code === 'UPLOAD_NOT_CONFIGURED') {
          setSubmitError(uploadErr.message);
          setSubmitting(false);
          return;
        }
        throw uploadErr;
      }

      const res = await apiFetch<{ request: { requestCode?: string; message: string } }>(
        '/api/custom-requests',
        {
          method: 'POST',
          body: JSON.stringify({
            customerName: name.trim(),
            mobile: phone.trim(),
            description: idea.trim(),
            referenceImageIds,
          }),
        },
      );
      setSubmittedRequestCode(res.request.requestCode ?? null);
      setSubmittedMessage(res.request.message);
      setSubmitted(true);
    } catch (err) {
      setSubmitError(
        err instanceof ApiError
          ? err.message
          : 'تعذر إرسال الطلب الآن، حاول مرة أخرى أو تواصل معنا عبر واتساب.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center sm:px-6">
        <div className="space-y-4 rounded-[20px] border border-border bg-surface p-6 shadow-[var(--shadow-card)] sm:p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success-bg text-success">
            <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-extrabold text-ink">تم استلام طلب التصميم بنجاح</h1>
          {submittedRequestCode && (
            <div className="space-y-1.5 pt-1">
              <p className="text-sm font-semibold text-ink">رقم طلب التصميم الخاص:</p>
              <CopyOrderCode orderCode={submittedRequestCode} variant="prominent" />
            </div>
          )}
          <p className="text-sm leading-relaxed text-muted sm:text-base">
            {submittedMessage}
          </p>
          <div className="flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            {role === 'customer' ? (
              <Link
                to="/account?tab=custom"
                className="inline-flex min-h-12 items-center justify-center rounded-[16px] bg-maroon px-6 text-base font-bold text-white hover:bg-maroon-dark"
              >
                متابعة طلبي في حسابي
              </Link>
            ) : (
              <WhatsAppContactButton
                className="min-h-12 rounded-[16px] px-5"
                label="متابعة الطلب عبر واتساب"
                message={`مرحبا Petal، تم إرسال طلب تصميم خاص${submittedRequestCode ? ` رقم ${submittedRequestCode}` : ''} باسم ${name.trim()} (${phone.trim()}).`}
              />
            )}
            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                setSubmittedRequestCode(null);
                setIdea('');
                clearSelectedFile();
              }}
              className="inline-flex min-h-12 items-center justify-center rounded-[16px] border border-border-strong bg-surface px-6 text-sm font-bold text-ink hover:border-maroon"
            >
              إرسال فكرة أخرى
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-6 space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-blush bg-surface-blush px-3 py-1 text-xs font-semibold text-maroon">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>تخصيص كامل • يسعر حالة بحالة</span>
        </span>
        <h1 className="text-3xl font-extrabold text-ink">طلب تصميم خاص</h1>
        <p className="text-sm leading-relaxed text-muted sm:text-base">
          عند وجود فكرة أو صورة مرجعية لإكسسوار أو مج مختلف، يمكن مشاركة التفاصيل لمراجعتها
          وتحديد السعر ومدة التنفيذ.
        </p>
      </div>

      {initialized && role !== 'customer' && (
        <div className="mb-4 rounded-[16px] border border-blush bg-surface-blush/70 p-4 text-sm leading-relaxed text-ink">
          <p className="font-bold">سجل دخول قبل إرسال الطلب علشان يوصلك السعر هنا.</p>
          <p className="mt-1 text-muted">
            لو بعت الطلب وانت مسجل دخول، السعر المقترح هيظهر في حسابك وهيوصلك إشعار، وتقدر توافق
            أو ترفض من الموقع. لو بعت كضيف، التواصل هيكون على واتساب بس.
          </p>
          <Link
            to="/login"
            state={{ from: '/custom-design' }}
            className="mt-3 inline-flex min-h-11 items-center rounded-[14px] bg-maroon px-4 font-bold text-white hover:bg-maroon-dark"
          >
            تسجيل الدخول أو إنشاء حساب
          </Link>
        </div>
      )}
      {initialized && role === 'customer' && (
        <div className="mb-4 rounded-[16px] border border-success/25 bg-success-bg p-4 text-sm font-semibold text-success">
          انت مسجل دخول، الطلب هيتربط بحسابك والسعر المقترح هيوصلك في الإشعارات وحسابك.
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-4 rounded-[18px] border border-border bg-surface p-5 shadow-[var(--shadow-card)] sm:p-6"
      >
        <FormField id="custom-name" label="الاسم" required error={errors.name}>
          <input
            id="custom-name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (errors.name) setErrors((p) => ({ ...p, name: undefined }));
            }}
            placeholder="مثال: هدى حسن"
            className={fieldInputClass(Boolean(errors.name))}
          />
        </FormField>

        <FormField id="custom-phone" label="رقم الموبايل (يفضل عليه واتساب)" required error={errors.phone}>
          <input
            id="custom-phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            dir="ltr"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              if (errors.phone) setErrors((p) => ({ ...p, phone: undefined }));
            }}
            placeholder="01012345678"
            className={`${fieldInputClass(Boolean(errors.phone))} text-start`}
          />
        </FormField>

        <FormField id="custom-idea" label="وصف الفكرة أو التصميم المطلوب" required error={errors.idea}>
          <textarea
            id="custom-idea"
            rows={4}
            value={idea}
            onChange={(e) => {
              setIdea(e.target.value);
              if (errors.idea) setErrors((p) => ({ ...p, idea: undefined }));
            }}
            placeholder="اذكر نوع القطعة، الألوان المفضلة، المقاس، أو المناسبة..."
            className={fieldInputClass(Boolean(errors.idea))}
          />
        </FormField>

        <div ref={uploadAreaRef} tabIndex={-1} className="space-y-2 focus:outline-none">
          <p className="text-sm font-semibold text-ink">
            صورة مرجعية
            <span className="ms-1 text-danger" aria-hidden="true">
              *
            </span>
          </p>
          <input
            ref={fileInputRef}
            id="custom-ref-image"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFile}
            className="sr-only"
          />

          {previewUrl && selectedFile ? (
            <div className="flex flex-wrap items-center gap-3 rounded-[16px] border border-border-strong bg-cream p-3">
              <img
                src={previewUrl}
                alt="معاينة الصورة المرجعية"
                className="h-20 w-20 shrink-0 rounded-[12px] border border-border object-cover"
              />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="truncate text-sm font-semibold text-ink">{selectedFile.name}</p>
                <div className="flex flex-wrap gap-2">
                  <label
                    htmlFor="custom-ref-image"
                    className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[12px] border border-maroon bg-surface px-3.5 text-sm font-bold text-maroon hover:bg-surface-blush"
                  >
                    تغيير الصورة
                  </label>
                  <button
                    type="button"
                    onClick={clearSelectedFile}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-[12px] border border-danger/30 bg-danger-bg px-3.5 text-sm font-bold text-danger hover:bg-danger/15"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    <span>إزالة</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <label
              htmlFor="custom-ref-image"
              className="flex min-h-20 cursor-pointer flex-col items-center justify-center gap-2 rounded-[16px] border border-dashed border-border-strong bg-cream px-4 py-4 text-center text-sm text-muted transition-colors hover:border-maroon hover:bg-surface-blush/50"
            >
              <ImagePlus className="h-6 w-6 text-maroon" aria-hidden="true" />
              <span className="inline-flex min-h-11 items-center justify-center rounded-[12px] border border-maroon bg-surface px-4 font-bold text-maroon">
                اختيار صورة مرجعية
              </span>
              <span className="text-xs">
                صيغ JPG أو PNG أو WebP بحد أقصى ٥ ميجابايت — تحفظ بشكل خاص للإدارة فقط.
              </span>
            </label>
          )}

          {fileError && (
            <p role="alert" className="text-sm font-medium text-danger">
              {fileError}
            </p>
          )}
        </div>

        {submitError && (
          <p
            role="alert"
            className="rounded-[14px] border border-danger/25 bg-danger-bg px-4 py-3 text-sm font-medium text-danger"
          >
            {submitError}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-12 w-full items-center justify-center rounded-[16px] bg-maroon px-6 text-base font-bold text-white hover:bg-maroon-dark disabled:opacity-60"
        >
          {submitting ? 'جار الإرسال...' : 'إرسال طلب التصميم الخاص'}
        </button>
      </form>
    </div>
  );
}
