'use client';

import { usePathname } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { AuthenticatedUser } from '@workforce/shared';
import { CommandPalette } from '@/components/command-palette';
import { Menu, Search } from '@/components/icons';
import { LanguageSwitcher } from '@/components/language-switcher';
import { UserMenu } from '@/components/user-menu';
import { useI18n } from '@/lib/i18n/client';
import {
  buildNavItems,
  findCurrentNavItem,
} from '@/lib/navigation';

export function Topbar({
  user,
  roleName,
  navOpen,
  onOpenNav,
}: {
  user: AuthenticatedUser;
  roleName: string;
  navOpen: boolean;
  onOpenNav: (trigger: HTMLButtonElement) => void;
}) {
  const pathname = usePathname();
  const { messages } = useI18n();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const closePalette = useCallback(
    () => setPaletteOpen(false),
    [],
  );

  const items = useMemo(
    () => buildNavItems(user, messages.nav),
    [user, messages.nav],
  );
  const current = findCurrentNavItem(pathname, items);
  const pageTitle = current?.label ?? messages.common.appName;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 'k'
      ) {
        event.preventDefault();
        if (!navOpen) setPaletteOpen((open) => !open);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navOpen]);

  return (
    <>
      <header className="topbar">
        <div className="topbar-leading">
          <button
            type="button"
            className="topbar-menu"
            onClick={(event) => onOpenNav(event.currentTarget)}
            aria-label={messages.common.openNavigation}
            aria-controls="app-sidebar"
            aria-expanded={navOpen}
          >
            <Menu size={20} aria-hidden="true" />
          </button>

          <div className="topbar-context">
            <p className="topbar-kicker">
              {messages.common.appName}
            </p>
            <p className="topbar-title">{pageTitle}</p>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="command-trigger"
            onClick={() => setPaletteOpen(true)}
            aria-haspopup="dialog"
            aria-label={messages.commandPalette.open}
          >
            <Search size={17} aria-hidden="true" />
            <span className="command-trigger-label">
              {messages.commandPalette.open}
            </span>
            <kbd>{messages.commandPalette.shortcut}</kbd>
          </button>

          <LanguageSwitcher variant="inline" />
          <UserMenu user={user} roleName={roleName} />
        </div>
      </header>

      <CommandPalette
        user={user}
        open={paletteOpen}
        onClose={closePalette}
      />
    </>
  );
}
