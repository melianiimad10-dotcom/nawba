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

type DonutSegment = {
  item: DonutItem;
  length: number;
  dash: number;
  dashOffset: number;
};

/** Computes dash lengths and offsets for each donut segment. */
function buildDonutSegments(
  items: DonutItem[],
  circumference: number,
): DonutSegment[] {
  const total = items.reduce(
    (sum, item) => sum + Math.max(item.value, 0),
    0,
  );
  let offset = 0;
  return items.map((item) => {
    const value = Math.max(item.value, 0);
    const length = total > 0 ? (value / total) * circumference : 0;
    const gap = Math.min(2, length / 2);
    const dash = Math.max(length - gap, 0);
    const dashOffset = -offset;
    offset += length;
    return { item, length, dash, dashOffset };
  });
}

/** One colored donut arc. */
function DonutArc({
  segment,
  radius,
  circumference,
}: {
  segment: DonutSegment;
  radius: number;
  circumference: number;
}) {
  if (segment.length <= 0) return null;
  return (
    <circle
      className={`donut-segment tone-${segment.item.tone}`}
      cx="100"
      cy="100"
      r={radius}
      strokeDasharray={`${segment.dash} ${circumference - segment.dash}`}
      strokeDashoffset={segment.dashOffset}
    />
  );
}

/** Legend list for the donut chart. */
function DonutLegend({ items }: { items: DonutItem[] }) {
  return (
    <ul className="donut-legend">
      {items.map((item) => (
        <li className="donut-legend-item" key={item.label}>
          <span
            className={`donut-dot tone-${item.tone}`}
            aria-hidden="true"
          />
          <span>{item.label}</span>
          <strong className="donut-legend-value">{item.value}</strong>
        </li>
      ))}
    </ul>
  );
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
  const radius = 78;
  const circumference = 2 * Math.PI * radius;
  const segments = buildDonutSegments(items, circumference);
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
        <circle className="donut-track" cx="100" cy="100" r={radius} />
        <g transform="rotate(-90 100 100)">
          {segments.map((segment) => (
            <DonutArc
              key={segment.item.label}
              segment={segment}
              radius={radius}
              circumference={circumference}
            />
          ))}
        </g>
        <text className="donut-value" x="100" y="96" textAnchor="middle">
          {centerValue}
        </text>
        <text className="donut-label" x="100" y="118" textAnchor="middle">
          {centerLabel}
        </text>
      </svg>

      <DonutLegend items={items} />
    </div>
  );
}
