'use client';

import { useState } from 'react';
import { Copy } from '@/components/icons';
import { Button } from '@/components/ui/button';
import type { LedgerCopy } from './copy';

/** A technical value with a copy button; the full text stays selectable. */
export function CopyValue({
  value,
  shortened = false,
  t,
}: {
  value: string;
  shortened?: boolean;
  t: LedgerCopy;
}) {
  const [notice, setNotice] = useState('');

  async function copy() {
    try {
      // The clipboard is unavailable on plain http pages of a local network.
      await navigator.clipboard.writeText(value);
      setNotice(t.copied);
    } catch {
      setNotice(t.copyFailed);
    }
  }

  return (
    <span className="ledger-copy">
      <code dir="ltr" title={value}>
        {shortened ? `${value.slice(0, 10)}…${value.slice(-6)}` : value}
      </code>
      <Button
        size="sm"
        variant="ghost"
        leadingIcon={<Copy size={14} aria-hidden="true" />}
        onClick={copy}
      >
        {t.copy}
      </Button>
      <span role="status">{notice}</span>
    </span>
  );
}
