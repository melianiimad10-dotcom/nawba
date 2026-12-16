'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import type { AuthenticatedUser } from '@nawba/shared';
import { BrandMark, BrandWordmark } from '@/components/brand';
import { X } from '@/components/icons';
import { NavIcon } from '@/components/nav-icon';
import type { Messages } from '@/lib/i18n/types';
import { useI18n } from '@/lib/i18n/client';
import {
  buildNavItems,
  navGroupLabel,
  navGroupOrder,
  type NavItem,
} from '@/lib/navigation';

function SidebarNav({
  items,
  pathname,
  navMessages,
  mainNavigationLabel,
}: {
  items: NavItem[];
  pathname: string;
  navMessages: Messages['nav'];
  mainNavigationLabel: string;
}) {
  return (
    <nav className="nav" aria-label={mainNavigationLabel}>
      {navGroupOrder.map((group) => {
        const groupItems = items.filter((item) => item.group === group);
        if (groupItems.length === 0) return null;
        return (
          <div className="nav-group" key={group}>
            <p className="nav-group-label">{navGroupLabel(group, navMessages)}</p>
            {groupItems.map((item) => {
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              const navClass = active ? 'nav-link is-active' : 'nav-link';
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.hint}
                  className={navClass}
                  aria-current={active ? 'page' : undefined}
                >
                  <NavIcon name={item.icon} />
                  <span className="nav-link-copy">
                    <span className="nav-link-label">{item.label}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}

/** Closes the drawer on navigation and traps focus while it is open. */
function useSidebarEffects(
  pathname: string,
  open: boolean,
  onClose: () => void,
  closeRef: RefObject<HTMLButtonElement | null>,
) {
  const previousPath = useRef(pathname);

  useEffect(() => {
    if (previousPath.current !== pathname) {
      previousPath.current = pathname;
      onClose();
    }
  }, [pathname, onClose]);

  useEffect(() => {
    if (!open) return;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'Tab') {
        const links = closeRef.current
          ?.closest('aside')
          ?.querySelectorAll<HTMLElement>('nav a[href]');
        const last = links?.[links.length - 1] ?? closeRef.current;
        if (event.shiftKey && document.activeElement === closeRef.current) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          closeRef.current?.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.documentElement.style.overflow = previous;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);
}

/** Brand row with the mobile close button. */
function SidebarBrand({
  messages,
  closeRef,
  onClose,
}: {
  messages: Messages;
  closeRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
}) {
  return (
    <div className="sidebar-brand">
      <BrandMark />
      <div className="brand-copy">
        <p className="brand-name">
          <BrandWordmark name={messages.common.appName} />
        </p>
        <p className="brand-sub">{messages.common.companyName}</p>
      </div>
      <button
        ref={closeRef}
        type="button"
        className="sidebar-close"
        onClick={onClose}
        aria-label={messages.common.closeNavigation}
      >
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  );
}

/** Responsive role-filtered application navigation sidebar and mobile drawer. */
export function Sidebar({
  user,
  roleName,
  open,
  onClose,
}: {
  user: AuthenticatedUser;
  roleName: string;
  open: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const { messages } = useI18n();
  const closeRef = useRef<HTMLButtonElement>(null);
  const items = useMemo(
    () => buildNavItems(user, messages.nav),
    [user, messages.nav],
  );

  useSidebarEffects(pathname, open, onClose, closeRef);

  return (
    <>
      <div
        className={`sidebar-overlay${open ? ' is-open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        id="app-sidebar"
        className={`sidebar${open ? ' is-open' : ''}`}
        role={open ? 'dialog' : undefined}
        aria-modal={open || undefined}
        aria-label={messages.common.mainNavigation}
      >
        <SidebarBrand
          messages={messages}
          closeRef={closeRef}
          onClose={onClose}
        />
        <SidebarNav
          items={items}
          pathname={pathname}
          navMessages={messages.nav}
          mainNavigationLabel={messages.common.mainNavigation}
        />
        <div className="sidebar-foot">
          <p className="sidebar-foot-label">{messages.common.currentSession}</p>
          <p className="sidebar-foot-value">{user.fullName}</p>
          <p className="sidebar-foot-meta">{roleName}</p>
        </div>
      </aside>
    </>
  );
}
