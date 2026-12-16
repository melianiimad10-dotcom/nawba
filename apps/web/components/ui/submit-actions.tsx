import type { ReactNode } from 'react';
import { Button } from './button';
import { FormFeedback } from './form-feedback';
import type { useJsonForm } from '@/lib/use-json-form';

/** Keep the progress label, disabled state and result in sync for drawer forms. */
export function SubmitActions({
  submit,
  saving,
  label,
  disabled = false,
  size = 'sm',
}: {
  submit: ReturnType<typeof useJsonForm>;
  saving: string;
  label: string;
  disabled?: boolean;
  size?: 'sm' | 'md';
}) {
  return (
    <>
      <div className="form-actions">
        <Button
          type="submit"
          variant="primary"
          size={size}
          loading={submit.pending}
          disabled={submit.pending || disabled}
        >
          {submit.pending ? saving : label}
        </Button>
      </div>
      <FormFeedback error={submit.error} success={submit.success} />
    </>
  );
}

/** Self-service drawers keep their draft while the server refreshes the page. */
export function DrawerForm({
  submit,
  saving,
  label,
  children,
}: {
  submit: ReturnType<typeof useJsonForm>;
  saving: string;
  label: string;
  children: ReactNode;
}) {
  return (
    <form className="form" onSubmit={submit.onSubmit}>
      {children}
      <SubmitActions submit={submit} saving={saving} label={label} />
    </form>
  );
}
