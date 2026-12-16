'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { resolveApiErrorMessage } from './api-error';
import { useI18n } from './i18n/client';

interface FormOptions {
  path: string;
  method: 'POST' | 'PATCH';
  payload: () => object;
  failure: string;
  network: string;
  confirmation: string;
  reset?: () => void;
  onSaved?: () => void;
}

/**
 * Read the draft at submission time. Keep entered values on failure and
 * reset only the fields selected by the caller after an accepted write.
 * The ref covers a second submit before React disables the button.
 */
export function useJsonForm(options: FormOptions) {
  const router = useRouter();
  const { messages } = useI18n();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(options.path, {
        method: options.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(options.payload()),
      });
      if (!response.ok) {
        const message = resolveApiErrorMessage(response.status, messages.errors, options.failure);
        setError(message);
        return;
      }
      setSuccess(options.confirmation);
      options.reset?.();
      router.refresh();
      options.onSaved?.();
    } catch {
      setError(options.network);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return { pending, error, success, onSubmit };
}
