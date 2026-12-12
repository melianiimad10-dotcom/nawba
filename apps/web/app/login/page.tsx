import { redirect } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { BrandMark, BrandWordmark } from '@/components/brand';
import { LanguageSwitcher } from '@/components/language-switcher';
import { getI18n } from '@/lib/i18n/server';
import { getSessionToken } from '@/lib/session';
import { LoginForm } from './login-form';

export default async function LoginPage() {
  if (await getSessionToken()) redirect('/dashboard');
  const { messages } = await getI18n();
  const t = messages.login;

  return (
    <main className="welcome">
      <section className="welcome-desk">
        <header>
          <div className="welcome-logo">
            <BrandMark />
            <BrandWordmark name={messages.common.appName} />
          </div>
          <LanguageSwitcher variant="inline" />
        </header>
        <div className="signin">
          <h1>{t.title}</h1>
          <p>{t.subtitle}</p>
          <LoginForm />
        </div>
        <footer>
          <ShieldCheck size={17} aria-hidden="true" />
          {t.workspace} <bdi>{messages.common.companyName}</bdi>
        </footer>
      </section>
      <aside className="welcome-view">
        <h2>{t.storyTitle}</h2>
        <p>{t.storyLead}</p>
      </aside>
    </main>
  );
}
