import { BrandMark, BrandWordmark } from '@/components/brand';
import { passwordCopy } from '@/components/password/copy';
import { getI18n } from '@/lib/i18n/server';
import { ResetForm } from './reset-form';
import './reset.css';

/** Public page opened from the link an administrator hands over. */
export default async function ResetPasswordPage() {
  const { locale, messages } = await getI18n();
  const t = passwordCopy[locale];
  return (
    <main className="reset-page">
      <div className="reset-logo">
        <BrandMark />
        <BrandWordmark name={messages.common.appName} />
      </div>
      <h1>{t.resetTitle}</h1>
      <ResetForm t={t} />
    </main>
  );
}
