'use client';

import { useState } from 'react';
import type { CameraDto } from '@nawba/shared';
import { Archive } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { FormFeedback } from '@/components/ui/form-feedback';
import { useI18n } from '@/lib/i18n/client';
import { interpolate } from '@/lib/i18n/interpolate';
import { useJsonForm } from '@/lib/use-json-form';
import { cameraCopy } from '../copy';

/** Archive after an explicit confirmation that states the consequences. */
export function ArchiveDrawer({ camera }: { camera: CameraDto }) {
  const { locale, messages } = useI18n();
  const m = cameraCopy[locale].manage;
  const [open, setOpen] = useState(false);
  const submit = useJsonForm({
    path: `/api/cameras/${camera.id}/archive`,
    method: 'POST',
    payload: () => ({}),
    failure: m.saveError,
    network: messages.errors.network,
    confirmation: m.saved,
    onSaved: () => setOpen(false),
  });
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        leadingIcon={<Archive size={15} aria-hidden="true" />}
        onClick={() => setOpen(true)}
      >
        {m.archive}
      </Button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={interpolate(m.archiveTitle, { name: camera.name })}
        description={m.archiveHint}
        closeLabel={m.close}
      >
        <form className="form" onSubmit={submit.onSubmit}>
          <div className="form-actions">
            <Button onClick={() => setOpen(false)}>{m.close}</Button>
            <Button type="submit" variant="danger" loading={submit.pending}>
              {submit.pending ? m.archiving : m.archive}
            </Button>
          </div>
          <FormFeedback error={submit.error} />
        </form>
      </Drawer>
    </>
  );
}
