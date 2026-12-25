import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BrandMark, BrandWordmark } from '@/components/brand';
import { LanguageSelect } from '@/components/language-switcher';
import { getI18n } from '@/lib/i18n/server';
import { hasActiveSession } from '@/lib/session';
import { discoverCopy } from '../decouvrir/copy';
import { LiveWelcome } from './live-welcome';
import { LoginForm } from './login-form';

/**
 * Resolve session and locale on the server. Keep the public page outside
 * the dashboard translation provider so the initial HTML only transports
 * the login strings and language label needed for hydration.
 */
export default async function LoginPage() {
  if (await hasActiveSession()) redirect('/dashboard');
  const { messages, locale } = await getI18n();
  const t = messages.login;

  return (
    <main className="welcome">
      <section className="welcome-desk">
        <header>
          <div className="welcome-logo">
            <BrandMark />
            <BrandWordmark name={messages.common.appName} />
          </div>
          <LanguageSelect
            locale={locale}
            label={messages.language.label}
            variant="inline"
          />
        </header>
        <div className="signin">
          <h1>
            {t.title}
          </h1>
          <p>{t.subtitle}</p>
          <LoginForm t={t} />
          <p className="signin-discover">
            <Link href="/decouvrir">{discoverCopy[locale].link}</Link>
          </p>
        </div>
      </section>
      <aside className="welcome-view">
        <Image src="/clock-in.webp" alt="" priority unoptimized fill />
        <LiveWelcome locale={locale} label={t.storyLead} />
        <h2>{t.storyTitle}</h2>
        <p>{t.storyLead}</p>
      </aside>
    </main>
  );
}
