'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import type { AuthenticatedUser } from '@workforce/shared';
import { ChevronDown, UserRound } from '@/components/icons';
import { LogoutButton } from '@/components/logout-button';
import { Avatar } from '@/components/ui/avatar';
import { useI18n } from '@/lib/i18n/client';

export function UserMenu({
  user,
  roleName,
}: {
  user: AuthenticatedUser;
  roleName: string;
}) {
  const { messages } = useI18n();
  const pathname = usePathname();
  const detailsRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    detailsRef.current?.removeAttribute('open');
  }, [pathname]);

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      const details = detailsRef.current;

      if (
        details?.open &&
        event.target instanceof Node &&
        !details.contains(event.target)
      ) {
        details.removeAttribute('open');
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        detailsRef.current?.removeAttribute('open');
      }
    }

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return (
    <details className="user-menu" ref={detailsRef}>
      <summary className="user-menu-trigger">
        <Avatar name={user.fullName} size="sm" />
        <span className="user-menu-identity">
          <span className="user-menu-name">{user.fullName}</span>
          <span className="user-menu-role">{roleName}</span>
        </span>
        <ChevronDown
          className="user-menu-chevron"
          size={15}
          aria-hidden="true"
        />
      </summary>

      <div className="user-menu-panel">
        <div className="user-menu-profile">
          <Avatar name={user.fullName} size="md" />
          <div>
            <p className="user-menu-name">{user.fullName}</p>
            <p className="user-menu-email">{user.email}</p>
            <p className="user-menu-role">{roleName}</p>
          </div>
        </div>

        {user.employeeId ? (
          <Link
            className="user-menu-link"
            href="/me"
            onClick={() =>
              detailsRef.current?.removeAttribute('open')
            }
          >
            <UserRound size={16} aria-hidden="true" />
            {messages.nav.me}
          </Link>
        ) : null}

        <div className="user-menu-footer">
          <LogoutButton />
        </div>
      </div>
    </details>
  );
}
