import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { LanguageSelect } from '@/components/language-switcher';
import { LiveTouch } from '@/components/live-touch';
import { ServiceWorkerRegister } from '@/components/service-worker-register';
import { getI18n } from '@/lib/i18n/server';
import './globals.css';
import './glass.css';
import './motion.css';
import './charts.css';
import './theme.css';
import './ui.css';
import './shell.css';
import './qr.css';
import './dashboard.css';
import './admin.css';
import './account.css';
import './workday.css';
import './nawba.css';
import './ops.css';

const inter = localFont({
  src: './fonts/inter-latin-variable.woff2',
  weight: '100 900',
  style: 'normal',
  variable: '--font-inter',
  display: 'swap',
});

const notoSansArabic = localFont({
  src: './fonts/noto-sans-arabic-variable.woff2',
  weight: '100 900',
  style: 'normal',
  variable: '--font-noto-arabic',
  display: 'swap',
});

const spaceGrotesk = localFont({
  src: './fonts/space-grotesk-latin-variable.woff2',
  weight: '300 700',
  style: 'normal',
  variable: '--font-space-grotesk',
  display: 'swap',
});

const ibmPlexMono = localFont({
  preload: false,
  src: [
    {
      path: './fonts/ibm-plex-mono-400-latin.woff2',
      weight: '400',
      style: 'normal',
    },
    {
      path: './fonts/ibm-plex-mono-500-latin.woff2',
      weight: '500',
      style: 'normal',
    },
    {
      path: './fonts/ibm-plex-mono-600-latin.woff2',
      weight: '600',
      style: 'normal',
    },
  ],
  variable: '--font-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Nawba',
  icons: { icon: '/icons/icon-192.svg' },
  description: 'Nawba — workforce management platform',
};

export const viewport: Viewport = {
  themeColor: '#005850',
  colorScheme: 'light',
};

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const { locale, dir, messages } = await getI18n();

  return (
    <html
      lang={locale}
      dir={dir}
      className={`${inter.variable} ${notoSansArabic.variable} ${spaceGrotesk.variable} ${ibmPlexMono.variable}`}
    >
      <body>
        <ServiceWorkerRegister />
        <LiveTouch />
        {children}
        <LanguageSelect locale={locale} label={messages.language.label} />
      </body>
    </html>
  );
}
