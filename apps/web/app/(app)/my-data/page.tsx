import { MY_DATA_PARTS, MY_DATA_TEXT } from '@nawba/shared';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui/page-header';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import { getI18n } from '@/lib/i18n/server';
import { requireUser } from '@/lib/session';
import { myDataCopy } from './copy';
import { ExportPanel } from './export-panel';
import './my-data.css';

/** Copy of everything Nawba stores about the signed-in employee. */
export default async function MyDataPage() {
  const [user, { locale }] = await Promise.all([requireUser(), getI18n()]);
  if (!user.employeeId) redirect('/dashboard');
  const t = myDataCopy[locale];
  return (
    <div className="stack">
      <PageHeader title={t.title} description={t.intro} />
      <ExportPanel locale={locale} t={t} />
      <Panel>
        <PanelHeader title={t.contents} />
        <PanelBody>
          <dl className="my-data-parts">
            {MY_DATA_PARTS.map((name) => {
              const [title, description] = MY_DATA_TEXT[locale][name];
              return (
                <div key={name}>
                  <dt>{title}</dt>
                  <dd>{description}</dd>
                </div>
              );
            })}
          </dl>
        </PanelBody>
      </Panel>
      <Panel>
        <PanelHeader title={t.limits} />
        <PanelBody>
          <ul className="my-data-limits">
            {t.limitItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </PanelBody>
      </Panel>
    </div>
  );
}
