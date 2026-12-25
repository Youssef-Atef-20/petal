import { CheckCircle2, ImagePlus, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError, apiFetch, uploadToCloudinarySigned } from '../api/client';
import { CopyOrderCode } from '../components/CopyOrderCode';
import { FormField } from '../components/FormField';
import { clearAuthSession } from '../store/authSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { fieldInputClass, isValidEgyptianMobile } from '../utils/format';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const CUSTOM_DRAFT_KEY = 'petal_custom_draft';

interface CustomDesignDraft {
  name: string;
  phone: string;
  idea: string;
  uploadedImageId?: string;
  uploadedFileName?: string;
}

function readCustomDraft(): CustomDesignDraft | null {
  try {
    const raw = window.sessionStorage.getItem(CUSTOM_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as CustomDesignDraft) : null;
  } catch {
    return null;
  }
}

export function CustomDesignPage() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { role, customer, initialized } = useAppSelector((state) => state.auth);
  const [initialDraft] = useState<CustomDesignDraft | null>(() => readCustomDraft());

  const [nameOverride, setName] = useState<string | null>(
    () => initialDraft?.name ?? null,
  );
  const [phoneOverride, setPhone] = useState<string | null>(
    () => initialDraft?.phone ?? null,
  );
  const name = nameOverride ?? (role === 'customer' ? (customer?.name ?? '') : '');
  const phone = phoneOverride ?? (role === 'customer' ? (customer?.mobile ?? '') : '');
  const [idea, setIdea] = useState(() => initialDraft?.idea ?? '');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadedImageId, setUploadedImageId] = useState<string | null>(
    () => initialDraft?.uploadedImageId ?? null,
  );
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(
    () => initialDraft?.uploadedFileName ?? null,
  );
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
    setUploadedImageId(null);
    setUploadedFileName(null);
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
    setUploadedImageId(null);
    setUploadedFileName(file.name);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const saveDraftAndRedirect = (imageId?: string, fileName?: string) => {
    try {
      window.sessionStorage.setItem(
        CUSTOM_DRAFT_KEY,
        JSON.stringify({
          name,
          phone,
          idea,
          uploadedImageId: imageId ?? uploadedImageId ?? undefined,
          uploadedFileName: fileName ?? uploadedFileName ?? undefined,
        }),
      );
    } catch {
      // Ignore session storage errors
    }
    dispatch(clearAuthSession());
    navigate('/login?tab=login&next=/custom-design&reason=session_expired', { replace: true });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const next: { name?: string; phone?: string; idea?: string } = {};
    if (name.trim().length < 2) next.name = 'يرجى كتابة الاسم.';
    if (!isValidEgyptianMobile(phone)) next.phone = 'يرجى إدخال رقم موبايل مصري صحيح.';
    if (idea.trim().length < 15) next.idea = 'يرجى توضيح الفكرة أو التخصيص المطلوب (١٥ حرفا على الأقل).';
    setErrors(next);

    if (!selectedFile && !uploadedImageId) {
      setFileError('لازم ترفع صورة مرجعية للتصميم المطلوب.');
      if (Object.keys(next).length === 0) {
        uploadAreaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        uploadAreaRef.current?.focus();
      }
      return;
    }

    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    let currentImageId = uploadedImageId;
    const currentFileName = selectedFile?.name ?? uploadedFileName ?? undefined;
    try {
      if (!currentImageId && selectedFile) {
        try {
          const uploaded = await uploadToCloudinarySigned(
            selectedFile,
            '/api/uploads/custom-reference',
            'custom_reference',
          );
          currentImageId = uploaded.publicId;
          setUploadedImageId(uploaded.publicId);
        } catch (uploadErr) {
          if (
            uploadErr instanceof ApiError &&
            (uploadErr.status === 401 || uploadErr.code === 'AUTH_REQUIRED')
          ) {
            saveDraftAndRedirect();
            return;
          }
          if (uploadErr instanceof ApiError && uploadErr.code === 'UPLOAD_NOT_CONFIGURED') {
            setSubmitError(uploadErr.message);
            setSubmitting(false);
            return;
          }
          throw uploadErr;
        }
      }

      if (!currentImageId) {
        setFileError('لازم ترفع صورة مرجعية للتصميم المطلوب.');
        setSubmitting(false);
        return;
      }

      const res = await apiFetch<{ request: { requestCode?: string; message: string } }>(
        '/api/custom-requests',
        {
          method: 'POST',
          body: JSON.stringify({
            customerName: name.trim(),
            mobile: phone.trim(),
            description: idea.trim(),
            referenceImageIds: [currentImageId],
          }),
        },
      );
      try {
        window.sessionStorage.removeItem(CUSTOM_DRAFT_KEY);
      } catch {
        // Ignore session storage errors
      }
      setSubmittedRequestCode(res.request.requestCode ?? null);
      setSubmittedMessage(res.request.message);
      setSubmitted(true);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.code === 'AUTH_REQUIRED')) {
        saveDraftAndRedirect(currentImageId ?? undefined, currentFileName);
        return;
      }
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
            <Link
              to="/account?tab=custom"
              className="inline-flex min-h-12 items-center justify-center rounded-[16px] bg-maroon px-6 text-base font-bold text-white hover:bg-maroon-dark"
            >
              متابعة طلبي في حسابي
            </Link>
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
          عند وجود فكرة أو صورة مرجعية لقطعة يدوية أو هدية بمواصفات خاصة، يمكن مشاركة التفاصيل
          لمراجعتها وتحديد السعر ومدة التنفيذ في المنصورة.
        </p>
      </div>

      {!initialized ? (
        <div className="rounded-[18px] border border-border bg-surface p-8 text-center text-sm font-semibold text-muted shadow-[var(--shadow-card)]">
          جار التحقق من الجلسة...
        </div>
      ) : role !== 'customer' ? (
        <section
          aria-label="تسجيل الدخول مطلوب"
          className="space-y-4 rounded-[18px] border border-blush bg-surface p-5 shadow-[var(--shadow-card)] sm:p-7"
        >
          <h2 className="text-lg font-extrabold text-maroon">
            يلزم إنشاء حساب أو تسجيل الدخول لإرسال طلب تصميم خاص
          </h2>
          <p className="text-sm leading-relaxed text-muted">
            يرتبط طلب التصميم الخاص بحسابك لتصلك تفاصيل السعر المقترح ومدة التنفيذ في
            الإشعارات وحسابك، وتتمكن من الموافقة ودفع العربون عبر إنستاباي ومتابعة التنفيذ خطوة
            بخطوة.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link
              to="/login?tab=signup&next=/custom-design&reason=auth_required"
              className="inline-flex min-h-12 flex-1 items-center justify-center rounded-[16px] bg-maroon px-5 text-base font-bold text-white hover:bg-maroon-dark"
            >
              إنشاء حساب جديد
            </Link>
            <Link
              to="/login?tab=login&next=/custom-design&reason=auth_required"
              className="inline-flex min-h-12 flex-1 items-center justify-center rounded-[16px] border border-border-strong bg-cream px-5 text-base font-semibold text-ink hover:border-maroon hover:bg-surface-blush"
            >
              تسجيل الدخول
            </Link>
          </div>
        </section>
      ) : (
        <>
          <div className="mb-4 rounded-[16px] border border-success/25 bg-success-bg p-4 text-sm font-semibold text-success">
            سيتم ربط الطلب بحسابك مباشرة، وسيصلك السعر المقترح في الإشعارات وحسابك.
          </div>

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

              {(previewUrl && selectedFile) || uploadedImageId ? (
                <div className="flex flex-wrap items-center gap-3 rounded-[16px] border border-border-strong bg-cream p-3">
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt="معاينة الصورة المرجعية"
                      className="h-20 w-20 shrink-0 rounded-[12px] border border-border object-cover"
                    />
                  ) : (
                    <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-[12px] border border-border bg-surface-blush text-maroon">
                      <ImagePlus className="h-6 w-6" aria-hidden="true" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="truncate text-sm font-semibold text-ink">
                      {selectedFile?.name ?? uploadedFileName ?? 'تم حفظ الصورة المرجعية'}
                    </p>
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
        </>
      )}
    </div>
  );
}
