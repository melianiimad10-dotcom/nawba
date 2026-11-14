export type DonutTone =
  | 'success'
  | 'warning'
  | 'danger'
  | 'neutral';

export interface DonutItem {
  label: string;
  value: number;
  tone: DonutTone;
}

export function AttendanceDonut({
  items,
  title,
  centerValue,
  centerLabel,
}: {
  items: DonutItem[];
  title: string;
  centerValue: string;
  centerLabel: string;
}) {
  const total = items.reduce(
    (sum, item) => sum + Math.max(item.value, 0),
    0,
  );
  const radius = 78;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const ariaLabel = `${title}: ${items
    .map((item) => `${item.label} ${item.value}`)
    .join(', ')}`;

  return (
    <div className="attendance-donut">
      <svg
        className="donut-svg"
        viewBox="0 0 200 200"
        role="img"
        aria-label={ariaLabel}
      >
        <title>{ariaLabel}</title>
        <circle
          className="donut-track"
          cx="100"
          cy="100"
          r={radius}
        />
        <g transform="rotate(-90 100 100)">
          {items.map((item) => {
            const value = Math.max(item.value, 0);
            const length =
              total > 0
                ? (value / total) * circumference
                : 0;

            if (length <= 0) return null;

            const gap = Math.min(2, length / 2);
            const dash = Math.max(length - gap, 0);
            const dashOffset = -offset;
            offset += length;

            return (
              <circle
                key={item.label}
                className={`donut-segment tone-${item.tone}`}
                cx="100"
                cy="100"
                r={radius}
                strokeDasharray={`${dash} ${
                  circumference - dash
                }`}
                strokeDashoffset={dashOffset}
              />
            );
          })}
        </g>
        <text
          className="donut-value"
          x="100"
          y="96"
          textAnchor="middle"
        >
          {centerValue}
        </text>
        <text
          className="donut-label"
          x="100"
          y="118"
          textAnchor="middle"
        >
          {centerLabel}
        </text>
      </svg>

      <ul className="donut-legend">
        {items.map((item) => (
          <li className="donut-legend-item" key={item.label}>
            <span
              className={`donut-dot tone-${item.tone}`}
              aria-hidden="true"
            />
            <span>{item.label}</span>
            <strong className="donut-legend-value">
              {item.value}
            </strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
