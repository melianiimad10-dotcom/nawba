import Link from 'next/link';
import { BrandMark, BrandWordmark } from '@/components/brand';
import { LanguageSelect } from '@/components/language-switcher';
import { ButtonLink } from '@/components/ui/button-link';
import { getI18n } from '@/lib/i18n/server';
import { aboutCopy } from '../nawba/copy';
import { discoverCopy } from './copy';
import { Notebook } from './notebook';
import '../ops.css';
import './discover.css';

/** Public page: the idea of Nawba, to try with one's own hands. No account. */
export default async function DiscoverPage() {
  const { locale, messages } = await getI18n();
  const t = discoverCopy[locale];
  return (
    <main className="ops discover">
      <header>
        <Link href="/login" className="discover-logo">
          <BrandMark />
          <BrandWordmark name={messages.common.appName} />
        </Link>
        <LanguageSelect locale={locale} label={messages.language.label} variant="inline" />
      </header>
      <h1>{t.title}</h1>
      <p className="discover-lead">{t.intro}</p>
      <Notebook t={t} />
      <section className="discover-free">
        <h2>{t.free}</h2>
        <p>{t.freeText}</p>
        <div className="discover-actions">
          <ButtonLink href="/login" variant="primary">
            {t.signIn}
          </ButtonLink>
          <ButtonLink href="/nawba">{aboutCopy[locale].title}</ButtonLink>
        </div>
        <p className="discover-note">{t.note}</p>
      </section>
    </main>
  );
}
