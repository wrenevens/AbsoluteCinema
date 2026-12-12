import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card } from '@/admin/components/ui/card';
import { cn } from '@/admin/lib/utils';

/**
 * Khi số nhóm vượt ngưỡng này, biểu đồ cột trở nên khó đọc nên tự động chuyển
 * sang biểu đồ tròn để người dùng vẫn so sánh được tỷ trọng.
 */
export const MAXIMUM_ELEMENTS_IN_BAR_CHART = 5;

export const PIE_COLORS = [
  'var(--color-primary-600)',
  'var(--color-success)',
  'var(--color-warning)',
  'var(--color-primary-800)',
  'var(--color-neutral-400)',
  'var(--color-error)',
  'var(--color-neutral-600)',
];

/**
 * Màu được gán theo nhãn (không theo thứ tự sắp xếp của từng biểu đồ) để cả
 * ba pie chart dùng chung một bảng chú thích màu không bị lệch.
 */
export function buildPieColorMap(rows) {
  return Object.fromEntries(
    [...rows]
      .sort((left, right) => String(left.label).localeCompare(String(right.label), 'vi'))
      .map((row, index) => [row.label, PIE_COLORS[index % PIE_COLORS.length]]),
  );
}

/** Bảng chú thích màu dùng chung, đặt bên dưới nhóm 3 biểu đồ tròn. */
export function PieLegend({ items, colorMap, formatLabel }) {
  const labelOf = formatLabel ?? ((value) => value);

  return (
    <Card className="min-w-0 p-4 md:p-6" data-testid="shared-pie-legend">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-neutral-800">Chú thích màu sắc</h2>
        <p className="text-xs text-neutral-500">
          Dùng chung cho cả 3 biểu đồ tròn · sắp theo giá trị tăng dần, chiều kim đồng hồ
        </p>
      </div>
      <ul className="flex flex-wrap gap-x-5 gap-y-2">
        {items.map((item) => (
          <li key={item.label} className="flex items-center gap-2 text-xs text-neutral-600">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: colorMap[item.label] }}
              aria-hidden="true"
            />
            <span>{labelOf(item.label)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function EmptyChart() {
  return (
    <div className="flex h-60 items-center justify-center text-sm text-neutral-600">
      Không có dữ liệu trong khoảng thời gian đã chọn.
    </div>
  );
}

/**
 * Biểu đồ so sánh dùng chung cho mọi tiêu chí (cụm rạp, phim, định dạng,
 * trạng thái). Tự đổi sang PieChart khi data.length > MAXIMUM_ELEMENTS_IN_BAR_CHART.
 */
export function ComparisonChart({
  title,
  description,
  data,
  dataKey,
  color,
  formatValue,
  formatAxisTick,
  formatLabel,
  colorMap,
  sharedLabels,
  ratio = false,
}) {
  const usePie = data.length > MAXIMUM_ELEMENTS_IN_BAR_CHART;
  const total = data.reduce((sum, item) => sum + item[dataKey], 0);
  const labelOf = formatLabel ?? ((value) => value);
  const sortedPieData = usePie
    ? [...data].sort((left, right) => left[dataKey] - right[dataKey])
    : data;
  const localLegendData =
    usePie && sharedLabels
      ? sortedPieData.filter((item) => !sharedLabels.includes(item.label))
      : sortedPieData;

  const tooltipFormatter = (value, name) => {
    const formatted = formatValue(value);
    if (!usePie || !total) return [formatted, name];
    return [
      `${formatted} · ${((value / total) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`,
      name,
    ];
  };

  return (
    <Card
      className="min-w-0 p-4 md:p-6"
      data-testid="comparison-chart"
      data-chart-type={usePie ? 'pie' : 'bar'}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold tracking-[-0.025em] text-neutral-900">{title}</h2>
          {description ? <p className="mt-1 text-xs text-neutral-500">{description}</p> : null}
        </div>
        <span
          className={cn(
            'shrink-0 rounded-full px-2 py-1 text-[10px] font-medium',
            usePie ? 'bg-primary-50 text-primary-700' : 'bg-neutral-100 text-neutral-500',
          )}
          title={`Ngưỡng tối đa của biểu đồ cột: ${MAXIMUM_ELEMENTS_IN_BAR_CHART} nhóm`}
        >
          {usePie
            ? `Pie chart · ${data.length} > ${MAXIMUM_ELEMENTS_IN_BAR_CHART}`
            : `Bar chart · ${data.length}/${MAXIMUM_ELEMENTS_IN_BAR_CHART}`}
        </span>
      </div>

      {data.length === 0 ? (
        <EmptyChart />
      ) : (
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {usePie ? (
              <PieChart>
                <Pie
                  data={sortedPieData}
                  dataKey={dataKey}
                  nameKey="label"
                  cx="50%"
                  cy="50%"
                  innerRadius={42}
                  outerRadius={78}
                  startAngle={0}
                  endAngle={360}
                  paddingAngle={2}
                  stroke="var(--color-neutral-200)"
                >
                  {sortedPieData.map((item, index) => (
                    <Cell
                      key={item.key ?? item.label}
                      fill={colorMap?.[item.label] ?? PIE_COLORS[index % PIE_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip formatter={tooltipFormatter} />
                {localLegendData.length > 0 ? (
                  <Legend
                    payload={localLegendData.map((item, index) => ({
                      value: labelOf(item.label),
                      type: 'circle',
                      color: colorMap?.[item.label] ?? PIE_COLORS[index % PIE_COLORS.length],
                    }))}
                    iconSize={8}
                    wrapperStyle={{ fontSize: 11, lineHeight: '16px' }}
                  />
                ) : null}
              </PieChart>
            ) : ratio ? (
              <BarChart
                data={data}
                layout="vertical"
                margin={{ top: 8, right: 16, left: 8, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="var(--color-neutral-200)"
                  strokeDasharray="3 3"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  tickFormatter={formatAxisTick}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: 'var(--color-neutral-500)' }}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={112}
                  tickFormatter={labelOf}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: 'var(--color-neutral-500)' }}
                />
                <Tooltip formatter={tooltipFormatter} />
                <Bar dataKey={dataKey} name={title} fill={color} radius={[0, 4, 4, 0]} />
              </BarChart>
            ) : (
              <BarChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                <CartesianGrid
                  stroke="var(--color-neutral-200)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tickFormatter={labelOf}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: 'var(--color-neutral-500)' }}
                />
                <YAxis
                  tickFormatter={formatAxisTick}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11, fill: 'var(--color-neutral-500)' }}
                />
                <Tooltip formatter={tooltipFormatter} />
                <Bar dataKey={dataKey} name={title} fill={color} radius={[4, 4, 0, 0]} />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}
