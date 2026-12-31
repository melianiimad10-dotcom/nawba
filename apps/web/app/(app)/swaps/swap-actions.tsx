'use client';

import type { SwapDto } from '@nawba/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, type ButtonVariant } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { FormFeedback } from '@/components/ui/form-feedback';
import type { SwapsCopy } from './copy';
import { swapRequest } from './request';

interface Action {
  key: string;
  label: string;
  path: string;
  body: object;
  variant: ButtonVariant;
  blocked?: boolean;
}

/** Only what the server says this person may do. It checks again on each click. */
function actionsFor(swap: SwapDto, note: string, t: SwapsCopy): Action[] {
  const blocked = swap.problems.length > 0;
  const actions: Action[] = [];
  if (swap.canAnswer) {
    const path = 'answer';
    actions.push(
      {
        key: 'accept',
        label: t.accept,
        path,
        body: { answer: 'accepted' },
        variant: 'primary',
        blocked,
      },
      { key: 'decline', label: t.decline, path, body: { answer: 'declined' }, variant: 'danger' },
    );
  }
  if (swap.canDecide) {
    const path = 'decision';
    const more = note.trim() ? { note: note.trim() } : {};
    actions.push(
      {
        key: 'approve',
        label: t.approve,
        path,
        body: { decision: 'approved', ...more },
        variant: 'primary',
        blocked,
      },
      {
        key: 'reject',
        label: t.reject,
        path,
        body: { decision: 'rejected', ...more },
        variant: 'danger',
      },
    );
  }
  if (swap.canCancel) {
    actions.push({
      key: 'cancel',
      label: t.cancel,
      path: 'cancel',
      body: {},
      variant: 'secondary',
    });
  }
  return actions;
}

export function SwapActions({ swap, t }: { swap: SwapDto; t: SwapsCopy }) {
  const router = useRouter();
  const [note, setNote] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const actions = actionsFor(swap, note, t);
  if (actions.length === 0) return null;

  async function run({ key, path, body }: Action) {
    setPending(key);
    setError(null);
    const result = await swapRequest<SwapDto>(`/${swap.id}/${path}`, body);
    if ('failure' in result) {
      const issue = result.failure;
      setError(
        issue === 'invalid' ? t.invalidAction : issue === 'failed' ? t.unconfirmed : t[issue],
      );
    }
    setPending(null);
    router.refresh();
  }

  return (
    <div className="swap-actions">
      {swap.canDecide ? (
        <Field id={`note-${swap.id}`} label={t.note}>
          {(props) => (
            <input
              {...props}
              disabled={pending !== null}
              maxLength={300}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          )}
        </Field>
      ) : null}
      <div className="swap-buttons">
        {actions.map((action) => (
          <Button
            key={action.key}
            variant={action.variant}
            loading={pending === action.key}
            disabled={pending !== null || action.blocked}
            onClick={() => run(action)}
          >
            {action.label}
          </Button>
        ))}
      </div>
      <FormFeedback error={error} />
    </div>
  );
}
