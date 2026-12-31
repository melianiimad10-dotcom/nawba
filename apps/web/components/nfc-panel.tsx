'use client';

import { Nfc } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/client';

interface Reader {
  scan(options: { signal: AbortSignal }): Promise<void>;
  onreading: (event: { serialNumber: string }) => void;
  onreadingerror: () => void;
}
type NfcWindow = Window & { NDEFReader?: new () => Reader };
const labels = {
  ar: {
    pair: 'ربط بادج NFC',
    tap: 'تسجيل الحضور بـ NFC',
    hold: 'قرّب الهاتف من بادج الفرع',
    cancel: 'إلغاء',
    unlink: 'فصل البادج',
    confirm: 'تبديل أو فصل بادج الفرع؟',
    paired: 'تم ربط البادج',
    removed: 'تم فصل البادج',
    unsupported: 'استعمل Chrome على Android مع NFC أو امسح QR.',
    denied: 'تأكد من تشغيل NFC والسماح بالقراءة ووجود رقم ثابت للبادج.',
    unknown: 'البادج غير مربوط بفرعك.',
    entered: 'تم تسجيل الدخول',
    exited: 'تم تسجيل الخروج',
    failed: 'تعذر التأكد من التسجيل. راجع الحضور قبل المحاولة مجددا.',
    conflict: 'البادج مربوط بفرع آخر.',
  },
  fr: {
    pair: 'Associer un badge NFC',
    tap: 'Pointer par NFC',
    hold: 'Approchez le téléphone du badge de l’agence',
    cancel: 'Annuler',
    unlink: 'Dissocier',
    confirm: 'Remplacer ou dissocier le badge de cette agence ?',
    paired: 'Badge associé',
    removed: 'Badge dissocié',
    unsupported: 'Utilisez Chrome sur Android avec NFC ou le QR.',
    denied: 'Activez le NFC, autorisez la lecture et utilisez un badge à identifiant fixe.',
    unknown: 'Badge non associé à votre agence.',
    entered: 'Entrée enregistrée',
    exited: 'Sortie enregistrée',
    failed: 'Action non confirmée. Vérifiez votre présence avant de réessayer.',
    conflict: 'Badge lié à une autre agence.',
  },
  en: {
    pair: 'Pair NFC tag',
    tap: 'Clock in or out with NFC',
    hold: 'Hold your phone near the branch tag',
    cancel: 'Cancel',
    unlink: 'Unpair',
    confirm: 'Replace or remove the tag for this branch?',
    paired: 'Tag paired',
    removed: 'Tag removed',
    unsupported: 'Use Chrome on Android with NFC or use QR.',
    denied: 'Enable NFC, allow scanning and use a tag with a stable serial number.',
    unknown: 'Tag not paired with your branch.',
    entered: 'Checked in',
    exited: 'Checked out',
    failed: 'Action not confirmed. Check attendance before retrying.',
    conflict: 'Tag already paired elsewhere.',
  },
};

function useNfcReader({ branchId }: { branchId?: string }) {
  const { locale, messages } = useI18n();
  const t = labels[locale];
  const [notice, setNotice] = useState('');
  const [phase, setPhase] = useState<'idle' | 'reading' | 'saving'>('idle');
  const [success, setSuccess] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const [supported, setSupported] = useState<boolean | null>(null);
  useEffect(() => {
    setSupported(Boolean((window as NfcWindow).NDEFReader));
    return () => controller.current?.abort();
  }, []);
  function stop(message = '') {
    controller.current?.abort();
    controller.current = null;
    setPhase('idle');
    setNotice(message);
    setSuccess(false);
  }
  return {
    stop,
    t,
    branchId,
    controller,
    setPhase,
    phase,
    supported,
    notice,
    success,
    setSuccess,
    setNotice,
    messages,
    locale,
  };
}

function useNfcPanelState(props: Parameters<typeof useNfcReader>[0]) {
  const reader = useNfcReader(props);
  const { stop, t, branchId, setPhase, setSuccess, setNotice, messages, locale } = reader;
  async function save(digest: string | null) {
    setPhase('saving');
    setSuccess(false);
    setNotice('');
    try {
      const res = await fetch('/api/attendance/nfc/' + (branchId ? 'branch' : 'scan'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(branchId ? { branchId, digest } : { digest, requestId: crypto.randomUUID() }),
        signal: AbortSignal.timeout(18000),
      });
      if (res.status === 409 && branchId) return stop(t.conflict);
      if (!res.ok)
        return stop(
          res.status === 401
            ? messages.errors.unauthorized
            : res.status === 403
              ? messages.errors.forbidden
              : t.failed,
        );
      const data = await res.json();
      if (branchId) {
        setNotice(data.enabled ? t.paired : t.removed);
        setSuccess(true);
        return;
      }
      if (data.result !== 'success') {
        const errors = messages.qr.results;
        return stop(
          data.result === 'unknown'
            ? t.unknown
            : data.result === 'duplicate'
              ? errors.duplicate
              : data.result === 'off_shift'
                ? errors.off_shift
                : errors.invalid_sequence,
        );
      }
      setSuccess(true);
      setNotice(
        (data.action === 'check_in' ? t.entered : t.exited) +
          ' · ' +
          new Date(data.at).toLocaleTimeString(locale),
      );
      navigator.vibrate?.(100);
    } catch {
      stop(t.failed);
    } finally {
      setPhase('idle');
    }
  }
  return { ...reader, save };
}

export function NfcPanel(props: Parameters<typeof useNfcPanelState>[0]) {
  const model = useNfcPanelState(props);
  const { stop, t, branchId, save, phase, supported, notice, success } = model;
  return (
    <section className="stack" aria-label="NFC">
      <div className="form-actions">
        {phase === 'reading' ? (
          <Button onClick={() => stop()}>{t.cancel}</Button>
        ) : (
          <Button
            variant={branchId ? 'secondary' : 'primary'}
            loading={phase === 'saving'}
            disabled={supported === false}
            onClick={() => startReader(model)}
            leadingIcon={<Nfc size={18} aria-hidden />}
          >
            {branchId ? t.pair : t.tap}
          </Button>
        )}
        {branchId && phase === 'idle' ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              if (window.confirm(t.confirm)) void save(null);
            }}
          >
            {t.unlink}
          </Button>
        ) : null}
      </div>
      {supported === false ? <p className="muted">{t.unsupported}</p> : null}
      {phase === 'reading' ? <p role="status">{t.hold}</p> : null}
      {notice ? (
        <p
          className={success ? 'alert alert-success' : 'alert alert-danger'}
          role={success ? 'status' : 'alert'}
        >
          {notice}
        </p>
      ) : null}
    </section>
  );
}

async function startReader({
  stop,
  t,
  branchId,
  controller,
  setPhase,
  save,
}: ReturnType<typeof useNfcPanelState>) {
  const ReaderClass = (window as NfcWindow).NDEFReader;
  if (!ReaderClass) return stop(t.unsupported);
  if (branchId && !window.confirm(t.confirm)) return;
  stop();
  const readerControl = new AbortController();
  controller.current = readerControl;
  const { signal } = readerControl;
  setPhase('reading');
  const timer = setTimeout(() => stop(t.denied), 30000);
  signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  try {
    const reader = new ReaderClass();
    reader.onreadingerror = () => {
      if (!signal.aborted) stop(t.denied);
    };
    reader.onreading = async ({ serialNumber }) => {
      if (signal.aborted) return;
      readerControl.abort();
      setPhase('saving');
      const serial = serialNumber?.replace(/:/g, '').toLowerCase();
      if (!serial || !/^([a-f0-9]{2}){4,16}$/.test(serial)) return stop(t.denied);
      try {
        const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('nawba:nfc:' + serial));
        await save(Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join(''));
      } catch {
        stop(t.denied);
      }
    };
    await reader.scan({ signal });
  } catch {
    if (!signal.aborted) stop(t.denied);
  }
}
