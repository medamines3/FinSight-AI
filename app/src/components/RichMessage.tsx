import { tr } from '@/lib/i18n';
import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { ExternalLink } from 'lucide-react';
import {
  parseMarkdownBlocks,
  tokenizeInline,
  extractSources,
  type ResearchPayload,
} from '@/lib/markdown';
import { fmt } from '@/lib/finance';
import { useChartFocus } from '@/hooks/useChartFocus';

function InlineContent({ text }: { text: string }) {
  const tokens = tokenizeInline(text);
  return (
    <>
      {tokens.map((tok, idx) => {
        if (tok.type === 'bold') {
          return (
            <strong key={idx} className="font-semibold text-[var(--fs-ink)]">
              {tok.value}
            </strong>
          );
        }
        if (tok.type === 'link') {
          let host = tok.text;
          try {
            host = new URL(tok.href).hostname.replace(/^www\./, '');
          } catch {
            // keep raw
          }
          return (
            <a
              key={idx}
              href={tok.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-1 underline decoration-[var(--fs-accent)]/50 underline-offset-2 text-[var(--fs-accent)] hover:opacity-85 break-all"
            >
              <span>{host}</span>
              <ExternalLink className="w-3 h-3 shrink-0 inline fs-ext-arrow transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </a>
          );
        }
        return <React.Fragment key={idx}>{tok.value}</React.Fragment>;
      })}
    </>
  );
}

interface RichMessageProps {
  text: string;
  structuredData?: ResearchPayload | null;
  showSourcesFooter?: boolean;
  compact?: boolean;
}

export function RichMessage({
  text,
  structuredData,
  showSourcesFooter = true,
  compact = false,
}: RichMessageProps) {
  const chartFocus = useChartFocus<'Aktuell' | 'Vorperiode'>();
  const blocks = parseMarkdownBlocks(text);
  const sources = showSourcesFooter ? extractSources(text) : [];
  const chartableRows =
    structuredData?.rows.filter((r) => r.current !== null && Number.isFinite(r.current)) ?? [];

  return (
    <div className="space-y-3 text-[13.5px] leading-relaxed text-[var(--fs-ink-2)]">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          return (
            <h4
              key={idx}
              className="font-display font-semibold text-[var(--fs-ink)] text-[14.5px] pt-1"
            >
              <InlineContent text={block.text} />
            </h4>
          );
        }
        if (block.type === 'paragraph') {
          return (
            <p key={idx} className="break-words">
              <InlineContent text={block.text} />
            </p>
          );
        }
        if (block.type === 'list') {
          return (
            <ul key={idx} className="space-y-1.5 pl-4 list-disc marker:text-[var(--fs-accent)]">
              {block.items.map((item, j) => (
                <li key={j} className="break-words">
                  <InlineContent text={item} />
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === 'table') {
          return (
            <div
              key={idx}
              className="overflow-x-auto rounded-lg border border-[var(--fs-line)] bg-[var(--fs-surface)]"
            >
              <table className="w-full text-[12.5px] border-collapse">
                <thead>
                  <tr className="bg-[var(--fs-surface-2)] border-b border-[var(--fs-line)]">
                    {block.headers.map((h, hi) => (
                      <th
                        key={hi}
                        className={[
                          'px-3 py-2 font-semibold text-[var(--fs-ink-3)] whitespace-nowrap',
                          hi === 0 ? 'text-left' : 'text-right',
                        ].join(' ')}
                      >
                        <InlineContent text={h} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, ri) => (
                    <tr
                      key={ri}
                      className="border-b last:border-b-0 border-[var(--fs-line)] hover:bg-[var(--fs-surface-2)]/60"
                    >
                      {row.map((cell, ci) => (
                        <td
                          key={ci}
                          className={[
                            'px-3 py-2 whitespace-nowrap tabular-nums',
                            ci === 0
                              ? 'text-left font-medium text-[var(--fs-ink)]'
                              : 'text-right text-[var(--fs-ink-2)]',
                          ].join(' ')}
                        >
                          <InlineContent text={cell} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return null;
      })}

      {/* Structured inline chart when valid numeric data exists */}
      {chartableRows.length > 0 && (
        <div className="pt-2 border-t border-[var(--fs-line)]">
          <div className="flex flex-col gap-2.5 text-[12px] text-[var(--fs-ink-3)] mb-2.5">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <span className="font-medium text-[var(--fs-ink)] truncate">
                {structuredData?.name || tr('Kennzahlenvergleich')}
              </span>
              {structuredData?.period && <span className="shrink-0">{structuredData.period}</span>}
            </div>
            <div
              className="grid grid-cols-2 items-stretch h-9 w-full p-1 rounded-xl bg-[var(--fs-surface-2)] border border-[var(--fs-line)] gap-0.5 text-[11.5px] text-[var(--fs-ink-2)]"
              onMouseLeave={chartFocus.clearHover}
            >
              {(
                [
                  { key: 'Aktuell', colorVar: 'var(--fs-chart-total)' },
                  { key: 'Vorperiode', colorVar: 'var(--fs-lavender)' },
                ] as const
              ).map((leg) => {
                const isActive = chartFocus.isActive(leg.key);
                const isPinned = chartFocus.isPinned(leg.key);
                const isDimmed = chartFocus.isDimmed(leg.key);
                return (
                  <button
                    key={leg.key}
                    type="button"
                    aria-pressed={isPinned}
                    title={isPinned ? tr('Auswahl lösen', 'Clear selection') : tr('Klicken zum Fixieren', 'Click to pin')}
                    onClick={() => chartFocus.toggle(leg.key)}
                    onMouseEnter={() => chartFocus.setHovered(leg.key)}
                    onMouseLeave={chartFocus.clearHover}
                    onFocus={() => chartFocus.setHovered(leg.key)}
                    onBlur={chartFocus.clearHover}
                    className={[
                      'inline-flex items-center justify-center gap-1.5 h-full px-2 rounded-lg whitespace-nowrap cursor-pointer transition-all duration-200 min-w-0',
                      isPinned
                        ? 'bg-[var(--fs-surface)] text-[var(--fs-ink)] font-semibold ring-1 ring-[var(--fs-accent)]/65 shadow-sm'
                        : isActive
                        ? 'bg-[var(--fs-surface)]/90 text-[var(--fs-ink)] font-semibold shadow-sm'
                        : isDimmed
                        ? 'opacity-40 hover:opacity-75'
                        : 'font-medium hover:bg-[var(--fs-surface)]/65 hover:text-[var(--fs-ink)]',
                    ].join(' ')}
                  >
                    <span
                      className={[
                        'w-2.5 h-2.5 rounded-[3px] shrink-0 transition-transform duration-200',
                        isActive ? 'scale-115' : '',
                      ].join(' ')}
                      style={{ backgroundColor: leg.colorVar }}
                    />
                    <span className="truncate">{tr(leg.key)}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className={compact ? 'h-44 w-full' : 'h-56 w-full'}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartableRows.map((r) => ({
                  name: r.label,
                  Aktuell: r.current,
                  Vorperiode: r.previous,
                  unit: r.unit,
                }))}
                margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--fs-chart-grid)" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: 'var(--fs-ink-3)', fontSize: 11 }}
                  axisLine={{ stroke: 'var(--fs-chart-grid)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'var(--fs-ink-3)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={54}
                  tickFormatter={(val) => fmt(Number(val), 0)}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--fs-surface)',
                    borderColor: 'var(--fs-line-strong)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: 'var(--fs-ink)',
                  }}
                  labelStyle={{ color: 'var(--fs-ink)', fontWeight: 600 }}
                  itemStyle={{ color: 'var(--fs-ink-2)' }}
                  formatter={(value: unknown, name: unknown, props: { payload?: { unit?: string } }) => {
                    const num = typeof value === 'number' ? value : Number(value);
                    const unit = props?.payload?.unit ?? '';
                    return [Number.isFinite(num) ? `${fmt(num, 2)} ${unit}` : tr('Nicht verfügbar'), String(name)];
                  }}
                />
                <Bar
                  dataKey="Aktuell"
                  name={tr("Aktuell")}
                  fill="var(--fs-chart-total)"
                  fillOpacity={chartFocus.isDimmed('Aktuell') ? 0.18 : 1}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                  onClick={() => chartFocus.toggle('Aktuell')}
                  onMouseEnter={() => chartFocus.setHovered('Aktuell')}
                  onMouseLeave={chartFocus.clearHover}
                  style={{
                    transition: 'fill-opacity 220ms ease, filter 220ms ease',
                    filter: chartFocus.isActive('Aktuell') ? 'brightness(1.12) saturate(1.2)' : 'none',
                    cursor: 'pointer',
                  }}
                />
                <Bar
                  dataKey="Vorperiode"
                  name={tr("Vorperiode")}
                  fill="var(--fs-lavender)"
                  fillOpacity={chartFocus.isDimmed('Vorperiode') ? 0.16 : 0.78}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                  onClick={() => chartFocus.toggle('Vorperiode')}
                  onMouseEnter={() => chartFocus.setHovered('Vorperiode')}
                  onMouseLeave={chartFocus.clearHover}
                  style={{
                    transition: 'fill-opacity 220ms ease, filter 220ms ease',
                    filter: chartFocus.isActive('Vorperiode') ? 'brightness(1.12) saturate(1.2)' : 'none',
                    cursor: 'pointer',
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Clickable sources list */}
      {sources.length > 0 && (
        <div className="pt-2 border-t border-[var(--fs-line)] space-y-1.5">
          <div className="text-[11.5px] font-medium text-[var(--fs-ink-3)]">
            {tr("Quellenverweise (")}{sources.length})
          </div>
          <div className="flex flex-col gap-1">
            {sources.map((src, idx) => {
              let label = src;
              try {
                const u = new URL(src);
                label = `${u.hostname.replace(/^www\./, '')}${u.pathname !== '/' ? u.pathname : ''}`;
              } catch {
                // fallback raw
              }
              return (
                <a
                  key={idx}
                  href={src}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group inline-flex items-center gap-1.5 text-[12px] text-[var(--fs-accent)] hover:underline truncate"
                >
                  <ExternalLink className="w-3 h-3 shrink-0 fs-ext-arrow transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  <span className="truncate">{label}</span>
                </a>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
