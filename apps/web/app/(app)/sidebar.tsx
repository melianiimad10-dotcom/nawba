'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  useEffect,
  useMemo,
  useRef,
} from 'react';
import type { AuthenticatedUser } from '@workforce/shared';
import { BrandMark, BrandWordmark } from '@/components/brand';
import { X } from '@/components/icons';
import { NavIcon } from '@/components/nav-icon';
import { useI18n } from '@/lib/i18n/client';
import {
  buildNavItems,
  navGroupLabel,
  navGroupOrder,
} from '@/lib/navigation';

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
  const previousPath = useRef(pathname);

  const items = useMemo(
    () => buildNavItems(user, messages.nav),
    [user, messages.nav],
  );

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

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'Tab') {
        const links = closeRef.current?.closest('aside')?.querySelectorAll<HTMLElement>('nav a[href]');
        const last = links?.[links.length - 1] ?? closeRef.current;
        if (event.shiftKey && document.activeElement === closeRef.current) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          closeRef.current?.focus();
        }
      }
    }

    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.documentElement.style.overflow = previous;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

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
        <div className="sidebar-brand">
          <BrandMark />
          <div className="brand-copy">
            <p className="brand-name">
              <BrandWordmark name={messages.common.appName} />
            </p>
            <p className="brand-sub">
              {messages.common.companyName}
            </p>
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

        <nav
          className="nav"
          aria-label={messages.common.mainNavigation}
        >
          {navGroupOrder.map((group) => {
            const groupItems = items.filter(
              (item) => item.group === group,
            );

            if (groupItems.length === 0) return null;

            return (
              <div className="nav-group" key={group}>
                <p className="nav-group-label">
                  {navGroupLabel(group, messages.nav)}
                </p>
                {groupItems.map((item) => {
                  const active =
                    pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={item.hint}
                      className={`nav-link${
                        active ? ' is-active' : ''
                      }`}
                      aria-current={active ? 'page' : undefined}
                    >
                      <NavIcon name={item.icon} />
                      <span className="nav-link-copy">
                        <span className="nav-link-label">
                          {item.label}
                        </span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="sidebar-foot">
          <p className="sidebar-foot-label">
            {messages.common.currentSession}
          </p>
          <p className="sidebar-foot-value">{user.fullName}</p>
          <p className="sidebar-foot-meta">{roleName}</p>
        </div>
      </aside>
    </>
  );
}
