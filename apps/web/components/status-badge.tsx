'use client';

import type { AttendanceStatus } from '@workforce/shared';
import { Badge } from '@/components/ui/badge';
import { useI18n } from '@/lib/i18n/client';
import { statusTones } from '@/lib/format';

export function StatusBadge({
  status,
}: {
  status: AttendanceStatus;
}) {
  const { messages } = useI18n();

  return (
    <Badge tone={statusTones[status]} dot>
      {messages.status[status]}
    </Badge>
  );
}
