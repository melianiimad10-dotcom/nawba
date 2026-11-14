import { redirect } from 'next/navigation';
import { BrandMark, BrandWordmark } from '@/components/brand';
import {
  Building2,
  CalendarCheck2,
  ShieldCheck,
} from '@/components/icons';
import { getI18n } from '@/lib/i18n/server';
import { getSessionToken } from '@/lib/session';
import { LoginForm } from './login-form';

export default async function LoginPage() {
  const token = await getSessionToken();
  if (token) {
    redirect('/dashboard');
  }

  const { messages } = await getI18n();
  const t = messages.login;

  return (
    <main className="login-page">
      <section
        className="login-story"
        aria-label={messages.common.appName}
      >
        <div className="login-brand">
          <BrandMark />
          <BrandWordmark name={messages.common.appName} />
        </div>

        <div className="login-reader" aria-hidden="true" />
        <h1>{t.storyTitle}</h1>
        <p className="lead">{t.storyLead}</p>

        <div className="story-points login-story-points">
          <span>
            <CalendarCheck2 size={16} aria-hidden="true" />
            {t.pointLive}
          </span>
          <span>
            <Building2 size={16} aria-hidden="true" />
            {t.pointBranches}
          </span>
          <span>
            <ShieldCheck size={16} aria-hidden="true" />
            {t.pointPermissions}
          </span>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <h2>{t.title}</h2>
          <p className="muted">{t.subtitle}</p>
          <LoginForm />
        </div>
      </section>
    </main>
  );
}
