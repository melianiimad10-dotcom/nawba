'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useI18n } from '@/lib/i18n/client';

export function DatePicker({ value }: { value: string }) {
  const router = useRouter();
  const { messages } = useI18n();
  const [date, setDate] = useState(value);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    router.push(
      date ? `/dashboard?date=${encodeURIComponent(date)}` : '/dashboard',
    );
  }

  return (
    <form className="date-picker" onSubmit={submit}>
      <label>
        <span className="sr-only">{messages.common.date}</span>
        <input
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
      </label>
      <button className="button button-ghost button-small" type="submit">
        {messages.common.show}
      </button>
    </form>
  );
}
