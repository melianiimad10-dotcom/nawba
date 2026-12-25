import type { ReactNode } from 'react';
import Link from 'next/link';
import { BrandMark, BrandWordmark } from '@/components/brand';
import { LanguageSelect } from '@/components/language-switcher';
import { ButtonLink } from '@/components/ui/button-link';
import { getI18n } from '@/lib/i18n/server';
import { aboutCopy, type AboutCopy } from './copy';
import '../ops.css';
import '../decouvrir/discover.css';
import './about.css';

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}

const Pairs = ({ items }: { items: AboutCopy['words'] }) => (
  <dl className="about-pairs">
    {items.map(([title, text]) => (
      <div key={title}>
        <dt>{title}</dt>
        <dd>{text}</dd>
      </div>
    ))}
  </dl>
);

/** Public page: Nawba in plain words, for somebody who has never heard of it. */
export default async function AboutPage() {
  const { locale, messages } = await getI18n();
  const t = aboutCopy[locale];
  const name = messages.common.appName;
  return (
    <main className="ops discover about">
      <header>
        <Link href="/login" className="discover-logo">
          <BrandMark />
          <BrandWordmark name={name} />
        </Link>
        <LanguageSelect locale={locale} label={messages.language.label} variant="inline" />
      </header>
      <h1>{t.title}</h1>
      <p className="discover-lead">{t.lead}</p>
      <Section id="about-day" title={t.dayTitle}>
        <ol className="about-day">
          {t.day.map(([when, title, text]) => (
            <li key={when}>
              <span className="about-when">{when}</span>
              <div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>
      <Section id="about-why" title={t.whyTitle}>
        <table className="about-why">
          <thead>
            <tr>
              <th scope="col">{t.question}</th>
              <th scope="col">{t.notebook}</th>
              <th scope="col">{name}</th>
            </tr>
          </thead>
          <tbody>
            {t.why.map(([question, notebook, nawba]) => (
              <tr key={question}>
                <th scope="row">{question}</th>
                <td>{notebook}</td>
                <td>{nawba}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Section id="about-for" title={t.forTitle}>
        <Pairs items={t.kinds} />
      </Section>
      <Section id="about-words" title={t.wordsTitle}>
        <Pairs items={t.words} />
      </Section>
      <Section id="about-limit" title={t.limitTitle}>
        <p>{t.limit}</p>
        <div className="about-actions">
          <ButtonLink href="/decouvrir" variant="primary">
            {t.tryIt}
          </ButtonLink>
          <ButtonLink href="/login">{t.signIn}</ButtonLink>
        </div>
      </Section>
    </main>
  );
}
