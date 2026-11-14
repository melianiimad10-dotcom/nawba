'use client';

import { useState } from 'react';
import type {
  BranchListItem,
  EmployeeListItem,
} from '@workforce/shared';
import { UserPlus } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { useI18n } from '@/lib/i18n/client';
import { CreateUserForm } from './create-user-form';

export function CreateUserDrawer({
  branches,
  employees,
}: {
  branches: BranchListItem[];
  employees: EmployeeListItem[];
}) {
  const { messages } = useI18n();
  const t = messages.users;
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="primary"
        leadingIcon={<UserPlus size={16} aria-hidden="true" />}
        onClick={() => setOpen(true)}
      >
        {t.createButton}
      </Button>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={t.addTitle}
        description={t.addHint}
        closeLabel={messages.common.close}
      >
        <CreateUserForm
          branches={branches}
          employees={employees}
        />
      </Drawer>
    </>
  );
}
