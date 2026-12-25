'use client';

import { Printer } from '@/components/icons';
import { Button } from '@/components/ui/button';

/** The browser prints on paper or into a PDF file, in Arabic as well. */
export function PrintButton({ label }: { label: string }) {
  return (
    <Button
      size="sm"
      leadingIcon={<Printer size={16} aria-hidden="true" />}
      onClick={() => window.print()}
    >
      {label}
    </Button>
  );
}
