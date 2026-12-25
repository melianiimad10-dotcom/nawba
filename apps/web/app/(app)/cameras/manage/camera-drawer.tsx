'use client';

import { useState, type FormEvent } from 'react';
import type { BranchListItem, CameraDto } from '@nawba/shared';
import { Pencil, Plus } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { SubmitActions } from '@/components/ui/submit-actions';
import { useI18n } from '@/lib/i18n/client';
import { useJsonForm } from '@/lib/use-json-form';
import { cameraCopy } from '../copy';
import {
  createPayload,
  draftOf,
  hasValidAddress,
  updatePayload,
  type CameraDraft,
} from './camera-draft';
import { CameraFields } from './camera-fields';

type DrawerTarget =
  | { camera: CameraDto; branches?: undefined }
  | { camera?: undefined; branches: BranchListItem[] };

/** Add a camera, or change one. The saved address is never displayed. */
export function CameraDrawer({ camera, branches }: DrawerTarget) {
  const { locale, messages } = useI18n();
  const t = cameraCopy[locale];
  const m = t.manage;
  const initial = () => draftOf(camera, branches?.[0]?.id ?? '');
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<CameraDraft>(initial);
  const [addressError, setAddressError] = useState<string>();
  const Icon = camera ? Pencil : Plus;

  const submit = useJsonForm({
    path: camera ? `/api/cameras/${camera.id}` : '/api/cameras',
    method: camera ? 'PATCH' : 'POST',
    payload: () => (camera ? updatePayload(draft) : createPayload(draft)),
    failure: m.saveError,
    network: messages.errors.network,
    confirmation: m.saved,
    onSaved: () => setOpen(false),
  });

  function show() {
    setDraft(initial());
    setAddressError(undefined);
    setOpen(true);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const valid = hasValidAddress(draft, Boolean(camera));
    setAddressError(valid ? undefined : m.addressInvalid);
    if (valid) return submit.onSubmit(event);
    event.preventDefault();
  }

  return (
    <>
      <Button
        size={camera ? 'sm' : 'md'}
        variant={camera ? 'secondary' : 'primary'}
        leadingIcon={<Icon size={15} aria-hidden="true" />}
        onClick={show}
      >
        {camera ? m.edit : m.add}
      </Button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={camera?.name ?? m.add}
        closeLabel={m.close}
      >
        {open ? (
          <form className="form" onSubmit={onSubmit} autoComplete="off">
            <CameraFields
              draft={draft}
              onChange={(change) => setDraft((current) => ({ ...current, ...change }))}
              branches={branches}
              addressError={addressError}
              t={t}
            />
            <SubmitActions submit={submit} saving={m.saving} label={m.save} />
          </form>
        ) : null}
      </Drawer>
    </>
  );
}
