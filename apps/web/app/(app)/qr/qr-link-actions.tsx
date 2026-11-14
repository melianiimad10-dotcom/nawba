'use client';

import { useState } from 'react';
import { Copy, Download } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { useI18n } from '@/lib/i18n/client';

export function QrLinkActions({
  scanUrl,
  svg,
  fileName,
}: {
  scanUrl: string | null;
  svg: string | null;
  fileName: string;
}) {
  const { messages } = useI18n();
  const t = messages.qr;
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const dataUri = svg
    ? `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
    : null;

  async function copy() {
    if (!scanUrl) return;

    setNotice(null);
    setError(null);

    try {
      await navigator.clipboard.writeText(scanUrl);
      setNotice(t.linkCopied);
    } catch {
      setError(t.copyError);
    }
  }

  return (
    <div className="qr-link-actions">
      <div className="form-actions">
        {scanUrl ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            leadingIcon={<Copy size={16} aria-hidden="true" />}
            onClick={copy}
          >
            {t.copyLink}
          </Button>
        ) : null}
        {dataUri ? (
          <ButtonLink
            href={dataUri}
            download={fileName}
            variant="secondary"
            size="sm"
            leadingIcon={
              <Download size={16} aria-hidden="true" />
            }
          >
            {t.download}
          </ButtonLink>
        ) : null}
      </div>

      {notice ? (
        <p className="alert alert-success" role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="alert alert-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
