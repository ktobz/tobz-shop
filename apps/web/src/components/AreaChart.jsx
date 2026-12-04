import { useId } from 'react';

const WIDTH = 800;

function smoothPath(points) {
  if (!points.length) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let index = 1; index < points.length; index += 1) {
    const previous = points[index - 1];
    const current = points[index];
    const midX = (previous.x + current.x) / 2;
    path += ` C ${midX} ${previous.y}, ${midX} ${current.y}, ${current.x} ${current.y}`;
  }
  return path;
}

export default function AreaChart({
  data = [],
  xKey = 'date',
  yKey = 'revenue',
  height = 300,
  color = '#0D9488',
  formatValue = (value) => value,
  formatYTick,
  className,
}) {
  const gradientId = `area-${useId().replace(/[:]/g, '')}`;
  const padding = { top: 16, right: 16, bottom: 34, left: 52 };
  const innerWidth = WIDTH - padding.left - padding.right;
  const innerHeight = height - padding.top - padding.bottom;
  const values = data.map((row) => Number(row[yKey]) || 0);
  const maxValue = Math.max(...values, 1);

  const points = data.map((row, index) => {
    const value = Number(row[yKey]) || 0;
    const x =
      padding.left + (index / Math.max(1, data.length - 1)) * innerWidth;
    const y = padding.top + innerHeight - (value / maxValue) * innerHeight;
    return { x, y, value, row };
  });

  const line = smoothPath(points);
  const area = points.length
    ? `${line} L ${points[points.length - 1].x} ${padding.top + innerHeight} L ${points[0].x} ${padding.top + innerHeight} Z`
    : '';

  const tickCount = 4;
  const yTicks = Array.from({ length: tickCount + 1 }, (_, index) => {
    const value = (maxValue / tickCount) * index;
    return {
      value,
      y: padding.top + innerHeight - (value / maxValue) * innerHeight,
    };
  });
  const xTickIndexes = [...new Set([0, Math.floor((data.length - 1) / 3), Math.floor(((data.length - 1) * 2) / 3), data.length - 1])].filter(
    (index) => index >= 0,
  );

  const tickFormatter =
    formatYTick ??
    ((value) => {
      if (value >= 1000000) return `$${(value / 1000000).toFixed(1)}m`;
      if (value >= 1000) return `$${(value / 1000).toFixed(0)}k`;
      return `$${Math.round(value)}`;
    });

  if (!data.length) {
    return (
      <div
        style={{ height, display: 'grid', placeItems: 'center', color: 'var(--muted)', fontSize: 13 }}
      >
        No data for this period yet.
      </div>
    );
  }

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${height}`}
      width="100%"
      height={height}
      role="img"
      aria-label="Revenue trend"
      className={className}
      style={{ display: 'block', overflow: 'visible' }}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>

      {yTicks.map((tick) => (
        <g key={tick.y}>
          <line
            x1={padding.left}
            x2={WIDTH - padding.right}
            y1={tick.y}
            y2={tick.y}
            stroke="#eef2f6"
            strokeWidth="1"
          />
          <text
            x={padding.left - 10}
            y={tick.y + 3.5}
            textAnchor="end"
            fontSize="10"
            fill="#94a3b8"
          >
            {tickFormatter(tick.value)}
          </text>
        </g>
      ))}

      {xTickIndexes.map((index) => (
        <text
          key={`x-${index}`}
          x={points[index].x}
          y={height - 10}
          textAnchor={index === 0 ? 'start' : index === data.length - 1 ? 'end' : 'middle'}
          fontSize="10"
          fill="#94a3b8"
        >
          {points[index].row[xKey]}
        </text>
      ))}

      <path d={area} fill={`url(#${gradientId})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
      {points.map((point) => (
        <g key={`${point.row[xKey]}-${point.x}`}>
          <circle
            cx={point.x}
            cy={point.y}
            r="8"
            fill="transparent"
            style={{ cursor: 'pointer' }}
          >
            <title>
              {point.row[xKey]}: {formatValue(point.value)}
            </title>
          </circle>
          <circle cx={point.x} cy={point.y} r="2.4" fill="#fff" stroke={color} strokeWidth="1.6" />
        </g>
      ))}
      <circle
        cx={points[points.length - 1].x}
        cy={points[points.length - 1].y}
        r="4.5"
        fill={color}
        stroke="#fff"
        strokeWidth="2"
      />
    </svg>
  );
}
