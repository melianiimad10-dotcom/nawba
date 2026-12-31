import type { AuthenticatedUser } from '@nawba/shared';
import { ButtonLink } from '@/components/ui/button-link';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel } from '@/components/ui/panel';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Locale } from '@/lib/i18n/types';
import { canManageBranches, canViewEmployeeDirectory } from '@/lib/roles';
import { WORDS } from '@/lib/vocabulary';
import { todayCopy } from './copy';
import './today.css';

/** What to do first, in place of a page of zeros. */
export function NobodyYet({ user, locale }: { user: AuthenticatedUser; locale: Locale }) {
  const t = todayCopy[locale];
  const { people } = WORDS[user.organizationKind ?? 'company'][locale];
  const action = canManageBranches(user)
    ? { href: '/start', label: t.start }
    : canViewEmployeeDirectory(user)
      ? { href: '/employees', label: t.add }
      : null;
  return (
    <Panel className="today-empty">
      <EmptyState
        title={t.emptyTitle}
        hint={
          <>
            {interpolate(t.emptyText, { people })} {action ? null : t.ask}
          </>
        }
        action={
          action ? (
            <ButtonLink href={action.href} variant="primary" size="lg">
              {action.label}
            </ButtonLink>
          ) : undefined
        }
      />
    </Panel>
  );
}
