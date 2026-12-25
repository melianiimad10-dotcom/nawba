'use client';

import { usePathname } from 'next/navigation';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import type { AuthenticatedUser } from '@nawba/shared';
import { CommandPalette } from '@/components/command-palette';
import { Menu, Search } from '@/components/icons';
import { LanguageSwitcher } from '@/components/language-switcher';
import { UserMenu } from '@/components/user-menu';
import { useI18n } from '@/lib/i18n/client';
import type { Messages } from '@/lib/i18n/types';
import { buildNavItems, findCurrentNavItem } from '@/lib/navigation';

/** Toggles the command palette with Ctrl/Cmd+K when the mobile nav is closed. */
function usePaletteShortcut(
  navOpen: boolean,
  setPaletteOpen: Dispatch<SetStateAction<boolean>>,
) {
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
}

/** Menu trigger and current-page context block. */
function TopbarLeading({
  pageTitle,
  navOpen,
  onOpenNav,
  messages,
}: {
  pageTitle: string;
  navOpen: boolean;
  onOpenNav: (trigger: HTMLButtonElement) => void;
  messages: Messages;
}) {
  return (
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
        <p className="topbar-kicker">{messages.common.appName}</p>
        <p className="topbar-title">{pageTitle}</p>
      </div>
    </div>
  );
}

/** Command trigger, language switcher, and user menu. */
function TopbarActions({
  user,
  roleName,
  onOpenPalette,
  messages,
}: {
  user: AuthenticatedUser;
  roleName: string;
  onOpenPalette: () => void;
  messages: Messages;
}) {
  return (
    <div className="topbar-actions">
      <button
        type="button"
        className="command-trigger"
        onClick={onOpenPalette}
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
  );
}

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
  const { messages, locale } = useI18n();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const closePalette = useCallback(() => setPaletteOpen(false), []);

  const items = useMemo(
    () => buildNavItems(user, messages.nav, locale),
    [user, messages.nav, locale],
  );
  const current = findCurrentNavItem(pathname, items);
  const pageTitle = current?.label ?? messages.common.appName;

  usePaletteShortcut(navOpen, setPaletteOpen);

  return (
    <>
      <header className="topbar">
        <TopbarLeading
          pageTitle={pageTitle}
          navOpen={navOpen}
          onOpenNav={onOpenNav}
          messages={messages}
        />
        <TopbarActions
          user={user}
          roleName={roleName}
          onOpenPalette={() => setPaletteOpen(true)}
          messages={messages}
        />
      </header>

      <CommandPalette
        user={user}
        open={paletteOpen}
        onClose={closePalette}
      />
    </>
  );
}
