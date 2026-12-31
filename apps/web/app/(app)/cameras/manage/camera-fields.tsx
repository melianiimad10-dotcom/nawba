import { useId } from 'react';
import {
  CAMERA_SOURCES,
  CAMERA_ZONES,
  type BranchListItem,
  type CameraSource,
  type CameraZone,
} from '@nawba/shared';
import { BranchOptions } from '@/components/ui/branch-options';
import { Field } from '@/components/ui/field';
import type { CameraCopy } from '../copy';
import type { CameraDraft } from './camera-draft';

interface FieldsProps {
  draft: CameraDraft;
  onChange: (change: Partial<CameraDraft>) => void;
  /** Given only for a new camera: branch and source are then fixed. */
  branches?: BranchListItem[];
  addressError?: string;
  t: CameraCopy;
}

type PartProps = FieldsProps & { id: string };

/** Everything an administrator may state about a camera. */
export function CameraFields(props: FieldsProps) {
  const { draft, onChange, branches, t } = props;
  const id = useId();
  const m = t.manage;
  return (
    <>
      <Field id={`${id}-name`} label={m.name} required>
        {(control) => (
          <input
            {...control}
            value={draft.name}
            minLength={2}
            maxLength={120}
            required
            onChange={(event) => onChange({ name: event.target.value })}
          />
        )}
      </Field>
      <Field id={`${id}-zone`} label={m.zone} hint={m.zoneHint}>
        {(control) => (
          <select
            {...control}
            value={draft.zone}
            onChange={(event) => onChange({ zone: event.target.value as CameraZone })}
          >
            {CAMERA_ZONES.map((zone) => (
              <option key={zone} value={zone}>
                {t.zones[zone]}
              </option>
            ))}
          </select>
        )}
      </Field>
      {branches ? <OriginFields {...props} id={id} /> : null}
      {draft.source === 'rtsp' ? <AddressField {...props} id={id} /> : null}
      <ConsentFields {...props} id={id} />
    </>
  );
}

function OriginFields({ draft, onChange, branches = [], t, id }: PartProps) {
  return (
    <>
      <Field id={`${id}-branch`} label={t.manage.branch} required>
        {(control) => (
          <select
            {...control}
            value={draft.branchId}
            required
            onChange={(event) => onChange({ branchId: event.target.value })}
          >
            <BranchOptions branches={branches} />
          </select>
        )}
      </Field>
      <Field id={`${id}-source`} label={t.manage.source}>
        {(control) => (
          <select
            {...control}
            value={draft.source}
            onChange={(event) =>
              onChange({ source: event.target.value as CameraSource, url: '' })
            }
          >
            {CAMERA_SOURCES.map((source) => (
              <option key={source} value={source}>
                {t.sources[source]}
              </option>
            ))}
          </select>
        )}
      </Field>
    </>
  );
}

function AddressField({ draft, onChange, branches, addressError, t, id }: PartProps) {
  const isNew = Boolean(branches);
  return (
    <Field
      id={`${id}-url`}
      label={t.manage.address}
      hint={isNew ? t.manage.addressHint : t.manage.addressKeep}
      error={addressError}
      required={isNew}
    >
      {(control) => (
        <input
          {...control}
          dir="ltr"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          maxLength={500}
          required={isNew}
          value={draft.url}
          onChange={(event) => onChange({ url: event.target.value })}
        />
      )}
    </Field>
  );
}

function CheckField({
  id,
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="cam-check">
      <input
        type="checkbox"
        id={id}
        aria-describedby={`${id}-hint`}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <label htmlFor={id}>{label}</label>
      <p id={`${id}-hint`}>{hint}</p>
    </div>
  );
}

/** No picture without information: the second box follows the first one. */
function ConsentFields({ draft, onChange, t, id }: PartProps) {
  const m = t.manage;
  const { noticePosted, enabled } = draft;
  return (
    <>
      <CheckField
        id={`${id}-notice`}
        label={m.noticeLabel}
        hint={m.noticeHint}
        checked={noticePosted}
        onChange={(checked) =>
          onChange({ noticePosted: checked, enabled: checked && enabled })
        }
      />
      <CheckField
        id={`${id}-enabled`}
        label={m.enabledLabel}
        hint={m.enabledHint}
        checked={enabled}
        disabled={!noticePosted}
        onChange={(checked) => onChange({ enabled: checked })}
      />
    </>
  );
}
