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
          <div className="flex items-center justify-between text-[12px] text-[var(--fs-ink-3)] mb-2">
            <span className="font-medium text-[var(--fs-ink)]">
              {structuredData?.name || tr('Kennzahlenvergleich')}
            </span>
            {structuredData?.period && <span>{structuredData.period}</span>}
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
                  formatter={(value: unknown, name: unknown, props: { payload?: { unit?: string } }) => {
                    const num = typeof value === 'number' ? value : Number(value);
                    const unit = props?.payload?.unit ?? '';
                    return [Number.isFinite(num) ? `${fmt(num, 2)} ${unit}` : tr('Nicht verfügbar'), String(name)];
                  }}
                />
                <Bar dataKey="Aktuell" name={tr("Aktuell")} fill="var(--fs-chart-total)" radius={[4, 4, 0, 0]} maxBarSize={36} />
                <Bar dataKey="Vorperiode" name={tr("Vorperiode")} fill="var(--fs-lavender)" radius={[4, 4, 0, 0]} maxBarSize={36} opacity={0.75} />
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
