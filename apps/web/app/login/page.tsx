import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BrandMark, BrandWordmark } from '@/components/brand';
import { LanguageSelect } from '@/components/language-switcher';
import { getI18n } from '@/lib/i18n/server';
import { hasActiveSession } from '@/lib/session';
import { aboutCopy } from '../nawba/copy';
import { LoginForm } from './login-form';

/**
 * Resolve session and locale on the server. Keep the public page outside
 * the dashboard translation provider so the initial HTML only transports
 * the login strings and language label needed for hydration.
 */
export default async function LoginPage() {
  const [active, { messages, locale }] = await Promise.all([hasActiveSession(), getI18n()]);
  if (active) redirect('/dashboard');
  const t = messages.login;

  return (
    <main className="welcome">
      <section className="welcome-desk">
        <header>
          <div className="welcome-logo">
            <BrandMark />
            <BrandWordmark name={messages.common.appName} />
          </div>
          <LanguageSelect locale={locale} label={messages.language.label} variant="inline" />
        </header>
        <div className="signin">
          <h1>{t.title}</h1>
          <p>{t.subtitle}</p>
          <LoginForm t={t} />
          <div className="signin-discover">
            <Link href="/nawba">{aboutCopy[locale].title}</Link>
            <Link href="/decouvrir" prefetch={false}>{({ fr: "Démo sans compte", en: "Try the demo", ar: "تجربة دون حساب" })[locale]}</Link>
          </div>
        </div>
      </section>
      <aside className="welcome-view">
        <Image className="welcome-clock" src="/glass-clock.webp" alt="" fill priority unoptimized />
        <div className="welcome-caption">
          <h2>{t.storyTitle}</h2>
          <p>{t.storyLead}</p>
        </div>
      </aside>
    </main>
  );
}
