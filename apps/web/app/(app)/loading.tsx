import { getI18n } from '@/lib/i18n/server';

export default async function Loading() {
  const { messages } = await getI18n();

  return (
    <div className="stack" aria-busy="true" aria-live="polite">
      <span className="sr-only">{messages.common.loading}</span>
      <div className="skeleton skeleton-head" />
      <div className="kpi-grid">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="skeleton skeleton-card" />
        ))}
      </div>
      <div className="skeleton skeleton-table" />
    </div>
  );
}
