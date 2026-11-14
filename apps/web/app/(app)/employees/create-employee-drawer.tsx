'use client';

import { useState } from 'react';
import type { BranchListItem } from '@workforce/shared';
import { Plus } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { useI18n } from '@/lib/i18n/client';
import { CreateEmployeeForm } from './create-employee-form';

export function CreateEmployeeDrawer({
  branches,
}: {
  branches: BranchListItem[];
}) {
  const { messages } = useI18n();
  const t = messages.employees;
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="primary"
        leadingIcon={<Plus size={16} aria-hidden="true" />}
        onClick={() => setOpen(true)}
      >
        {t.addButton}
      </Button>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={t.addTitle}
        description={t.addHint}
        closeLabel={messages.common.close}
      >
        <CreateEmployeeForm
          branches={branches}
          onSaved={() => setOpen(false)}
        />
      </Drawer>
    </>
  );
}
