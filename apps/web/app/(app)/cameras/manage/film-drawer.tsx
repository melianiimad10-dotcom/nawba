'use client';

import { useEffect, useState } from 'react';
import type { CameraDto } from '@nawba/shared';
import { Copy, QrCode } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { Drawer } from '@/components/ui/drawer';
import { useI18n } from '@/lib/i18n/client';
import { cameraCopy } from '../copy';

/** Address of the filming page and its QR code, drawn in this browser. */
function useFilmAddress(path: string, open: boolean) {
  const [address, setAddress] = useState(path);
  const [image, setImage] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    let ended = false;
    const full = window.location.origin + path;
    setAddress(full);
    import('qrcode')
      .then(({ toDataURL }) => toDataURL(full, { width: 480, margin: 2 }))
      .then(
        (next) => !ended && setImage(next),
        // The written link stays usable without its picture.
        () => !ended && setImage(null),
      );
    return () => {
      ended = true;
    };
  }, [path, open]);
  return { address, image };
}

/** Link and QR code that turn the device opening them into this camera. */
export function FilmDrawer({ camera }: { camera: CameraDto }) {
  const { locale } = useI18n();
  const m = cameraCopy[locale].manage;
  const path = `/cameras/${camera.id}/publish`;
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const { address, image } = useFilmAddress(path, open);

  async function copy() {
    try {
      // The clipboard is unavailable on plain http pages of a local network.
      await navigator.clipboard.writeText(address);
      setNotice(m.copied);
    } catch {
      setNotice(m.copyFailed);
    }
  }

  return (
    <>
      <Button
        size="sm"
        leadingIcon={<QrCode size={15} aria-hidden="true" />}
        onClick={() => {
          setNotice('');
          setOpen(true);
        }}
      >
        {m.film}
      </Button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={camera.name}
        description={m.filmHint}
        closeLabel={m.close}
      >
        <div className="form">
          {image ? (
            <img
              className="cam-qr"
              src={image}
              alt={m.qrLabel}
              width={260}
              height={260}
            />
          ) : null}
          <code className="cam-address" dir="ltr">
            {address}
          </code>
          <div className="form-actions">
            <Button leadingIcon={<Copy size={15} aria-hidden="true" />} onClick={copy}>
              {m.copyLink}
            </Button>
            <ButtonLink variant="primary" href={path}>
              {m.filmHere}
            </ButtonLink>
          </div>
          <p role="status">{notice}</p>
        </div>
      </Drawer>
    </>
  );
}
