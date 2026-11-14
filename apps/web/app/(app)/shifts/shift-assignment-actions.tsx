'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { ShiftAssignmentDto } from '@workforce/shared';
import { Clock3 } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/client';

export function ShiftAssignmentActions({
  assignment,
}: {
  assignment: ShiftAssignmentDto;
}) {
  const router = useRouter();
  const { messages } = useI18n();
  const t = messages.shifts;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (assignment.effectiveTo) {
    return null;
  }

  async function endAssignment() {
    setPending(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/shifts/assignments/${assignment.id}/end`,
        { method: 'POST' },
      );

      if (!response.ok) {
        setError(
          response.status === 401
            ? messages.errors.unauthorized
            : response.status === 403
              ? messages.errors.forbidden
              : response.status === 400
                ? messages.errors.validation
                : t.endError,
        );
        return;
      }

      router.refresh();
    } catch {
      setError(t.endError);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="shift-assignment-actions">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        loading={pending}
        disabled={pending}
        leadingIcon={<Clock3 size={16} aria-hidden="true" />}
        onClick={endAssignment}
      >
        {pending ? t.ending : t.endAssignment}
      </Button>
      {error ? (
        <p className="alert alert-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
