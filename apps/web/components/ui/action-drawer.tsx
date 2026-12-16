'use client';

import { useState, type ReactNode } from 'react';
import { Button } from './button';
import { Drawer, type DrawerProps } from './drawer';

type ActionDrawerProps = Omit<DrawerProps, 'open' | 'onClose'> & {
  trigger: ReactNode;
};

/** Visibility belongs to the trigger. Drafts stay in the parent across closes. */
export function ActionDrawer({ trigger, ...props }: ActionDrawerProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => setOpen(true)}
      >
        {trigger}
      </Button>
      <Drawer {...props} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
