'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { AuthenticatedUser } from '@nawba/shared';
import { OfflineSync } from '@/components/offline-sync';
import { Topbar } from '@/components/topbar';
import { useI18n } from '@/lib/i18n/client';
import { Sidebar } from './sidebar';

export function AppShell({
  user,
  roleName,
  settingUp,
  unread,
  children,
}: {
  user: AuthenticatedUser;
  roleName: string;
  settingUp: boolean;
  /** null: the figure could not be read. */
  unread: number | null;
  children: ReactNode;
}) {
  const { messages } = useI18n();
  const [navOpen, setNavOpen] = useState(false);
  const navTrigger = useRef<HTMLButtonElement | null>(null);
  const openNav = useCallback((trigger: HTMLButtonElement) => {
    navTrigger.current = trigger;
    setNavOpen(true);
  }, []);
  const closeNav = useCallback(() => setNavOpen(false), []);

  useEffect(() => {
    if (navOpen || !navTrigger.current) return;
    if (navTrigger.current.getClientRects().length) {
      navTrigger.current.focus({ preventScroll: true });
    }
    navTrigger.current = null;
  }, [navOpen]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 901px)');
    function closeOnDesktop() {
      if (desktop.matches) closeNav();
    }
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, [closeNav]);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content" tabIndex={navOpen ? -1 : undefined}>
        {messages.common.skipToContent}
      </a>

      <Sidebar
        user={user}
        roleName={roleName}
        settingUp={settingUp}
        open={navOpen}
        onClose={closeNav}
      />

      <div className="app-main" inert={navOpen}>
        {user.employeeId && <OfflineSync key={[user.id, user.organizationId, user.employeeId].join('.')} owner={{ userId: user.id, employeeId: user.employeeId, organizationId: user.organizationId }} />}
        <Topbar
          user={user}
          roleName={roleName}
          unread={unread}
          navOpen={navOpen}
          onOpenNav={openNav}
        />
        <main id="main-content" className="content">
          {children}
        </main>
      </div>
    </div>
  );
}
