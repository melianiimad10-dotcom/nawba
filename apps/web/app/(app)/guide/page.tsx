import { guideCopy, guideTexts } from '@/lib/guide';
import { getI18n } from '@/lib/i18n/server';
import { buildNavItems } from '@/lib/navigation';
import { requireUser } from '@/lib/session';
import { GuideBrowser } from './guide-browser';
import './guide.css';

/** Every feature, with a link only to the pages this person can open. */
export default async function GuidePage() {
  const [user, { locale, messages }] = await Promise.all([requireUser(), getI18n()]);
  return (
    <GuideBrowser
      roles={user.roles}
      reachable={buildNavItems(user, messages.nav).map(({ href }) => href)}
      roleNames={messages.roles}
      texts={guideTexts[locale]}
      t={guideCopy[locale]}
    />
  );
}
