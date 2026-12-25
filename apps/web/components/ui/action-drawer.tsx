'use client';

import { useState, type ReactNode } from 'react';
import { Button } from './button';
import { Drawer, type DrawerProps } from './drawer';

type ActionDrawerProps = Omit<DrawerProps, 'open' | 'onClose'> & {
  trigger: ReactNode;
  /** The main action of the page. */
  main?: boolean;
};

/** Visibility belongs to the trigger. Drafts stay in the parent across closes. */
export function ActionDrawer({ trigger, main = false, ...props }: ActionDrawerProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant={main ? 'primary' : 'secondary'}
        size="sm"
        onClick={() => setOpen(true)}
      >
        {trigger}
      </Button>
      <Drawer {...props} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
