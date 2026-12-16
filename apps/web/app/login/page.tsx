import Image from 'next/image';
import { redirect } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { BrandMark, BrandWordmark } from '@/components/brand';
import { LanguageSelect } from '@/components/language-switcher';
import { getI18n } from '@/lib/i18n/server';
import { getSessionToken } from '@/lib/session';
import { LoginForm } from './login-form';

/**
 * Resolve session and locale on the server. Keep the public page outside
 * the dashboard translation provider so the initial HTML only transports
 * the login strings and language label needed for hydration.
 */
export default async function LoginPage() {
  if (await getSessionToken()) redirect('/dashboard');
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
            <svg aria-hidden="true" viewBox="0 0 40 40" fill="none">
              <path
                d="M6 19 10 4M16 24 29 12M22 34 36 31"
                stroke="currentColor"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
            </svg>
          </h1>
          <p>{t.subtitle}</p>
          <LoginForm t={t} />
        </div>
        <footer>
          <ShieldCheck size={17} aria-hidden="true" />
          {t.workspace} <bdi>{messages.common.companyName}</bdi>
        </footer>
      </section>
      <aside className="welcome-view">
        <Image src="/clock-in.webp" alt="" priority unoptimized fill />
        <h2>{t.storyTitle}</h2>
        <p>{t.storyLead}</p>
      </aside>
    </main>
  );
}
