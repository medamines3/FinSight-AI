import { tr } from '@/lib/i18n';
import React, { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Cell,
  ComposedChart,
  Line,
} from 'recharts';
import { RotateCcw } from 'lucide-react';
import {
  LINE_NAMES,
  SCENARIO_TITLES,
  buildBreakEvenSeries,
  buildSensitivityMatrix,
  buildTornadoData,
  calc,
  fmt,
  isCustomRates,
  money,
  pct,
  signedMoney,
  type BaseTuple,
  type RatesTuple,
  type ScenarioIndex,
  pctUnit,
  ppUnit,
  kEur,
  mEurAxis,
} from '@/lib/finance';
import { ScenarioSwitch } from '@/components/ScenarioSwitch';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { useChartFocus } from '@/hooks/useChartFocus';

interface SensitivityPageProps {
  selectedScenario: ScenarioIndex;
  onSelectScenario: (idx: ScenarioIndex) => void;
  rates: RatesTuple;
  baseValues: BaseTuple;
}

const REV_DELTAS = [-10, -5, 0, 5, 10] as const;
const COST_DELTAS = [-10, -5, 0, 5, 10] as const;

export function SensitivityPage({
  selectedScenario,
  onSelectScenario,
  rates,
  baseValues,
}: SensitivityPageProps) {
  const [driverIdx, setDriverIdx] = useState(3); // Energie (original default)
  const [shiftPp, setShiftPp] = useState(10);    // +10 Pp. (original default)
  const [tornadoShock, setTornadoShock] = useState<1 | 5 | 10>(10);
  const tornadoFocus = useChartFocus<'negative' | 'positive'>();
  const breakFocus = useChartFocus<'revenue' | 'cost' | 'ebitda'>();

  const custom = isCustomRates(rates, selectedScenario);
  const plan = calc(rates, baseValues);
  const shiftedRates = rates.slice();
  shiftedRates[driverIdx] += shiftPp;
  const stress = calc(shiftedRates, baseValues);
  const ebitdaDiff = stress[6] - plan[6];

  const tornadoData = buildTornadoData(rates, tornadoShock, baseValues).map((d) => ({
    name: d.name,
    negative: d.low < 0 ? d.low : 0,
    positive: d.high > 0 ? d.high : 0,
    low: d.low,
    high: d.high,
    spread: d.spread,
    per1Pp: d.per1Pp,
    plusShock: d.plusShock,
    minusShock: d.minusShock,
  }));

  const matrix = buildSensitivityMatrix(plan, REV_DELTAS, COST_DELTAS);
  const allMatrixEbitdas = matrix.flatMap((row) => row.cells.map((c) => c.ebitda));
  const minMat = Math.min(...allMatrixEbitdas);
  const maxMat = Math.max(...allMatrixEbitdas);

  const breakEven = buildBreakEvenSeries(plan);

  const cellBackground = (ebitda: number) => {
    if (ebitda < 0) {
      const intensity = Math.min(1, Math.abs(ebitda) / Math.max(1, Math.abs(minMat)));
      return `rgba(209, 76, 56, ${0.14 + intensity * 0.34})`;
    }
    const intensity = Math.min(1, ebitda / Math.max(1, maxMat));
    return `rgba(13, 148, 136, ${0.08 + intensity * 0.34})`;
  };

  return (
    <div className="space-y-6 fs-view-enter">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-[clamp(24px,2.5vw,32px)] font-bold tracking-tight">
            {tr("Sensitivitätsanalyse")}
          </h1>
          <p className="text-[13.5px] text-[var(--fs-ink-3)] mt-1">
            {tr("Einflussstärke einzelner Treiber, Umsatz-Kosten-Matrix und Break-even-Verlauf ·")}{' '}
            {SCENARIO_TITLES[selectedScenario]}
            {custom ? ' (angepasst)' : ''}
          </p>
        </div>
        <ScenarioSwitch
          selected={selectedScenario}
          onSelect={onSelectScenario}
          fullWidth
          className="md:w-[332px] shrink-0"
        />
      </div>

      {/* Single-driver shock simulator + Stress summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <article className="lg:col-span-5 bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div>
              <h2 className="text-[16px] font-semibold">{tr("Einzeltreiber testen")}</h2>
              <p className="text-[12.5px] text-[var(--fs-ink-3)] mt-0.5">
                {tr("Simuliert eine isolierte Abweichung ohne den Plan zu verändern")}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShiftPp(0)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium text-[var(--fs-accent)] hover:bg-[var(--fs-accent-soft)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {tr("Auf 0")}
            </button>
          </div>

          <label className="text-[13px] font-medium text-[var(--fs-ink)] mb-1.5" htmlFor="sens-driver">
            {tr("Einflussgröße")}
          </label>
          <select
            id="sens-driver"
            value={driverIdx}
            onChange={(e) => setDriverIdx(Number(e.target.value))}
            className="w-full rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)] px-3 py-2 text-[13.5px] text-[var(--fs-ink)] mb-5"
          >
            {LINE_NAMES.map((name, idx) => (
              <option key={name} value={idx}>
                {name} {tr("(Basis 2026:")} {money(baseValues[idx])})
              </option>
            ))}
          </select>

          <div className="flex items-center justify-between text-[13px] mb-1">
            <label htmlFor="sens-shift" className="font-medium text-[var(--fs-ink)]">
              {tr("Zusätzliche Änderung")}
            </label>
            <span className="font-mono-num font-semibold text-[var(--fs-accent)]">
              {shiftPp > 0 ? '+' : ''}
              {fmt(shiftPp, 1)} {tr("Pp.")}
            </span>
          </div>
          <input
            id="sens-shift"
            type="range"
            min={-30}
            max={30}
            step={0.5}
            value={shiftPp}
            onChange={(e) => setShiftPp(Number(e.target.value))}
            style={
              {
                '--lo': `${((30 + Math.min(0, shiftPp)) / 60) * 100}%`,
                '--hi': `${((30 + Math.max(0, shiftPp)) / 60) * 100}%`,
              } as React.CSSProperties
            }
            className="fs-slider"
          />
          <div className="flex justify-between text-[11px] font-mono-num text-[var(--fs-ink-3)] mt-1">
            <span>{tr("−30 Pp.")}</span>
            <span>{tr("0 Pp.")}</span>
            <span>{tr("+30 Pp.")}</span>
          </div>

          <p className="mt-4 pt-3 border-t border-[var(--fs-line)] text-[13px] text-[var(--fs-ink-2)]">
            {LINE_NAMES[driverIdx]} {tr("gegenüber 2026:")}{' '}
            <span className="font-mono-num font-medium text-[var(--fs-ink)]">
              {pct(rates[driverIdx], 1)} → {pct(shiftedRates[driverIdx], 1)}
            </span>
          </p>
        </article>

        <article className="lg:col-span-7 bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 flex flex-col min-w-0">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <div>
              <h2 className="text-[16px] font-semibold">{tr("EBITDA-Wirkung gegenüber Plan")}</h2>
              <p className="text-[12.5px] text-[var(--fs-ink-3)] mt-0.5">
                {tr("Echtzeit-Neuberechnung bei veränderter Einflussgröße")}
              </p>
            </div>
            <div
              aria-live="polite"
              className={[
                'font-display font-bold text-[26px] tracking-tight tabular-nums',
                ebitdaDiff < 0
                  ? 'text-[var(--fs-neg)]'
                  : ebitdaDiff > 0
                  ? 'text-[var(--fs-pos)]'
                  : 'text-[var(--fs-ink)]',
              ].join(' ')}
            >
              <AnimatedNumber value={ebitdaDiff} format={signedMoney} duration={650} />
            </div>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-[13px] border-collapse whitespace-nowrap">
              <thead>
                <tr className="bg-[var(--fs-surface-2)] border-b border-[var(--fs-line)]">
                  <th className="px-3.5 py-2.5 text-left font-semibold text-[var(--fs-ink-3)]">
                    {tr("Kennzahl")}
                  </th>
                  <th className="px-3.5 py-2.5 text-right font-semibold text-[var(--fs-ink-3)]">
                    Plan 2027
                  </th>
                  <th className="px-3.5 py-2.5 text-right font-semibold text-[var(--fs-ink-3)]">
                    Simulation
                  </th>
                  <th className="px-3.5 py-2.5 text-right font-semibold text-[var(--fs-ink-3)]">
                    {tr("Differenz")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {[
                  { label: tr('Umsatz'), idx: 0, margin: false },
                  { label: tr('Aufwendungen'), idx: 5, margin: false },
                  { label: 'EBITDA', idx: 6, margin: false },
                  { label: tr('EBITDA-Marge'), idx: 7, margin: true },
                ].map((row) => {
                  const diff = stress[row.idx] - plan[row.idx];
                  const favorable = row.idx === 5 ? diff <= 0 : diff >= 0;
                  return (
                    <tr
                      key={row.label}
                      className="border-b last:border-b-0 border-[var(--fs-line)] hover:bg-[var(--fs-surface-2)]/60"
                    >
                      <td className="px-3.5 py-2.5 font-medium text-[var(--fs-ink)]">
                        {row.label}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono-num text-[var(--fs-ink-2)]">
                        <AnimatedNumber
                          value={plan[row.idx]}
                          format={row.margin ? pct : money}
                          duration={600}
                        />
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono-num font-semibold text-[var(--fs-ink)]">
                        <AnimatedNumber
                          value={stress[row.idx]}
                          format={row.margin ? pct : money}
                          duration={600}
                        />
                      </td>
                      <td
                        className={[
                          'px-3.5 py-2.5 text-right font-mono-num font-medium',
                          Math.abs(diff) < 0.005
                            ? 'text-[var(--fs-ink-3)]'
                            : favorable
                            ? 'text-[var(--fs-pos)]'
                            : 'text-[var(--fs-neg)]',
                        ].join(' ')}
                      >
                        <AnimatedNumber
                          value={diff}
                          format={
                            row.margin
                              ? (n) => `${n > 0 ? '+' : ''}${fmt(n, 2)}${ppUnit()}`
                              : signedMoney
                          }
                          duration={600}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </article>
      </div>

      {/* Tornado Chart */}
      <article className="bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 min-w-0">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold">{tr("Tornado-Diagramm")}</h2>
            <p className="text-[12.5px] text-[var(--fs-ink-3)] mt-0.5">
              {tr("EBITDA-Spannweite bei symmetrischer Abweichung jeder Position um ±")}{tornadoShock} {tr("Prozentpunkte")}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between lg:justify-end gap-2.5 sm:gap-3 w-full lg:w-auto lg:flex-1">
            <div
              className="flex flex-wrap items-center gap-2 sm:gap-2.5 text-[12px] text-[var(--fs-ink-2)] shrink-0"
              onMouseLeave={tornadoFocus.clearHover}
            >
              {(
                [
                  { key: 'negative', label: tr('Negativer Effekt'), colorVar: 'var(--fs-chart-down)' },
                  { key: 'positive', label: tr('Positiver Effekt'), colorVar: 'var(--fs-chart-up)' },
                ] as const
              ).map((leg) => {
                const isActive = tornadoFocus.isActive(leg.key);
                const isPinned = tornadoFocus.isPinned(leg.key);
                const isDimmed = tornadoFocus.isDimmed(leg.key);
                return (
                  <button
                    key={leg.key}
                    type="button"
                    aria-pressed={isPinned}
                    title={isPinned ? tr('Auswahl lösen', 'Clear selection') : tr('Klicken zum Fixieren', 'Click to pin')}
                    onClick={() => tornadoFocus.toggle(leg.key)}
                    onMouseEnter={() => tornadoFocus.setHovered(leg.key)}
                    onMouseLeave={tornadoFocus.clearHover}
                    onFocus={() => tornadoFocus.setHovered(leg.key)}
                    onBlur={tornadoFocus.clearHover}
                    className={[
                      'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg whitespace-nowrap cursor-pointer transition-all duration-200',
                      isPinned
                        ? 'bg-[var(--fs-surface-2)] text-[var(--fs-ink)] font-semibold ring-1 ring-[var(--fs-accent)]/65 shadow-sm'
                        : isActive
                        ? 'bg-[var(--fs-surface-2)] text-[var(--fs-ink)] font-semibold scale-105'
                        : isDimmed
                        ? 'opacity-40 hover:opacity-75'
                        : 'hover:bg-[var(--fs-surface-2)]/60 hover:text-[var(--fs-ink)]',
                    ].join(' ')}
                  >
                    <span
                      className={[
                        'w-2.5 h-2.5 rounded-[2px] transition-transform duration-200 shrink-0',
                        isActive ? 'scale-125' : '',
                      ].join(' ')}
                      style={{ backgroundColor: leg.colorVar }}
                    />
                    <span>{leg.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-3 items-stretch h-10 w-full sm:w-[270px] lg:w-[288px] p-1 rounded-xl bg-[var(--fs-surface-2)] border border-[var(--fs-line)] gap-0.5 shrink-0">
              {([1, 5, 10] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={tornadoShock === s}
                  onClick={() => setTornadoShock(s)}
                  className={[
                    'flex items-center justify-center h-full px-2 rounded-lg text-[12.5px] font-mono-num font-medium whitespace-nowrap cursor-pointer transition-all duration-200',
                    tornadoShock === s
                      ? 'bg-[var(--fs-accent)] text-white dark:text-[#070d1c] shadow-sm'
                      : 'text-[var(--fs-ink-2)] hover:text-[var(--fs-ink)] hover:bg-[var(--fs-surface)]/70',
                  ].join(' ')}
                >
                  ±{s} {tr("Pp.")}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={tornadoData}
              layout="vertical"
              stackOffset="sign"
              margin={{ top: 4, right: 24, left: 16, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--fs-chart-grid)" horizontal={false} />
              <XAxis
                type="number"
                tick={{ fill: 'var(--fs-ink-3)', fontSize: 11.5 }}
                axisLine={{ stroke: 'var(--fs-chart-grid)' }}
                tickLine={false}
                tickFormatter={(v) => `${signedMoney(Number(v)).replace(' €', '').replace('€', '')}`}
              />
              <YAxis
                type="category"
                dataKey="name"
                tick={{ fill: 'var(--fs-ink)', fontSize: 12.5, fontWeight: 500 }}
                axisLine={false}
                tickLine={false}
                width={82}
              />
              <ReferenceLine x={0} stroke="var(--fs-chart-axis)" strokeWidth={1.2} />
              <Tooltip
                cursor={{ fill: 'var(--fs-surface-2)', opacity: 0.45 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload as (typeof tornadoData)[number];
                  return (
                    <div className="rounded-xl border border-[var(--fs-line-strong)] bg-[var(--fs-surface)] px-3.5 py-2.5 text-[12.5px] shadow-lg space-y-1">
                      <div className="font-display font-semibold text-[var(--fs-ink)]">
                        {d.name}
                      </div>
                      <div className="font-mono-num text-[var(--fs-pos)]">
                        {tr("Positiver Effekt:")} {signedMoney(d.high)}
                      </div>
                      <div className="font-mono-num text-[var(--fs-neg)]">
                        {tr("Negativer Effekt:")} {signedMoney(d.low)}
                      </div>
                      <div className="font-mono-num text-[11.5px] text-[var(--fs-ink-3)] pt-1 border-t border-[var(--fs-line)]">
                        {tr("Wirkung je +1 Pp.:")} {signedMoney(d.per1Pp)}
                      </div>
                    </div>
                  );
                }}
              />
              <Bar
                dataKey="negative"
                stackId="t"
                fill="var(--fs-chart-down)"
                fillOpacity={tornadoFocus.isDimmed('negative') ? 0.18 : 1}
                radius={[4, 0, 0, 4]}
                barSize={24}
                onClick={() => tornadoFocus.toggle('negative')}
                onMouseEnter={() => tornadoFocus.setHovered('negative')}
                onMouseLeave={tornadoFocus.clearHover}
                style={{
                  transition: 'fill-opacity 220ms ease, filter 220ms ease',
                  filter: tornadoFocus.isActive('negative') ? 'brightness(1.12) saturate(1.22)' : 'none',
                  cursor: 'pointer',
                }}
              />
              <Bar
                dataKey="positive"
                stackId="t"
                fill="var(--fs-chart-up)"
                fillOpacity={tornadoFocus.isDimmed('positive') ? 0.18 : 1}
                radius={[0, 4, 4, 0]}
                barSize={24}
                onClick={() => tornadoFocus.toggle('positive')}
                onMouseEnter={() => tornadoFocus.setHovered('positive')}
                onMouseLeave={tornadoFocus.clearHover}
                style={{
                  transition: 'fill-opacity 220ms ease, filter 220ms ease',
                  filter: tornadoFocus.isActive('positive') ? 'brightness(1.12) saturate(1.22)' : 'none',
                  cursor: 'pointer',
                }}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </article>

      {/* Matrix Heatmap + Break-Even */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <article className="xl:col-span-6 bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 min-w-0">
          <div className="mb-4">
            <h2 className="text-[16px] font-semibold">{tr("Umsatz-Kosten-Matrix (Heatmap)")}</h2>
            <p className="text-[12.5px] text-[var(--fs-ink-3)] mt-0.5">
              {tr("Resultierendes EBITDA (€) und Marge bei gleichzeitiger Abweichung von Umsatz und Gesamtkosten")}
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[12px] border-separate border-spacing-1">
              <thead>
                <tr>
                  <th className="p-2 text-left text-[var(--fs-ink-3)] font-medium">
                    {tr("Kosten \\ Umsatz")}
                  </th>
                  {REV_DELTAS.map((r) => (
                    <th key={r} className="p-2 text-center font-mono-num text-[var(--fs-ink-2)] font-semibold">
                      {r > 0 ? `+${r}` : r}{pctUnit()}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matrix.map((row) => (
                  <tr key={row.costPct}>
                    <th className="p-2 text-left font-mono-num text-[var(--fs-ink-2)] font-semibold whitespace-nowrap">
                      {row.costPct > 0 ? `+${row.costPct}` : row.costPct}{pctUnit()}
                    </th>
                    {row.cells.map((cell) => {
                      const isCenter = cell.revPct === 0 && cell.costPct === 0;
                      return (
                        <td
                          key={cell.revPct}
                          style={{ backgroundColor: cellBackground(cell.ebitda) }}
                          className={[
                            'p-2.5 rounded-lg text-center font-mono-num transition-transform hover:scale-[1.03]',
                            isCenter ? 'ring-2 ring-[var(--fs-accent)]' : '',
                          ].join(' ')}
                        >
                          <div className="font-semibold text-[var(--fs-ink)] text-[11.5px]">
                            <AnimatedNumber
                              value={cell.ebitda / 1000}
                              format={(n) => kEur(n)}
                              duration={560}
                            />
                          </div>
                          <div className="text-[10.5px] text-[var(--fs-ink-2)]">
                            <AnimatedNumber
                              value={cell.margin}
                              format={(n) => `${fmt(n, 1)}${pctUnit()}`}
                              duration={560}
                            />
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>

        <article className="xl:col-span-6 bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 flex flex-col min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-[16px] font-semibold">{tr("Break-even & Zielumsatz")}</h2>
              <p className="text-[12.5px] text-[var(--fs-ink-3)] mt-0.5">
                {tr("Modellhafte Darstellung bei konstanten Plankosten (")}{money(plan[5])})
              </p>
            </div>
            <div
              className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-[var(--fs-ink-2)]"
              onMouseLeave={breakFocus.clearHover}
            >
              {(
                [
                  { key: 'revenue', label: tr('Umsatzlinie'), colorVar: 'var(--fs-chart-total)' },
                  { key: 'cost', label: tr('Plankosten'), colorVar: 'var(--fs-chart-down)' },
                  { key: 'ebitda', label: 'EBITDA', colorVar: 'var(--fs-chart-up)' },
                ] as const
              ).map((leg) => {
                const isActive = breakFocus.isActive(leg.key);
                const isPinned = breakFocus.isPinned(leg.key);
                const isDimmed = breakFocus.isDimmed(leg.key);
                return (
                  <button
                    key={leg.key}
                    type="button"
                    aria-pressed={isPinned}
                    title={isPinned ? tr('Auswahl lösen', 'Clear selection') : tr('Klicken zum Fixieren', 'Click to pin')}
                    onClick={() => breakFocus.toggle(leg.key)}
                    onMouseEnter={() => breakFocus.setHovered(leg.key)}
                    onMouseLeave={breakFocus.clearHover}
                    onFocus={() => breakFocus.setHovered(leg.key)}
                    onBlur={breakFocus.clearHover}
                    className={[
                      'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md whitespace-nowrap cursor-pointer transition-all duration-200',
                      isPinned
                        ? 'bg-[var(--fs-surface-2)] text-[var(--fs-ink)] font-semibold ring-1 ring-[var(--fs-accent)]/65 shadow-sm'
                        : isActive
                        ? 'bg-[var(--fs-surface-2)] text-[var(--fs-ink)] font-semibold scale-105'
                        : isDimmed
                        ? 'opacity-40 hover:opacity-75'
                        : 'hover:bg-[var(--fs-surface-2)]/60 hover:text-[var(--fs-ink)]',
                    ].join(' ')}
                  >
                    <span
                      className="w-2.5 h-[3px] rounded-full"
                      style={{ backgroundColor: leg.colorVar }}
                    />
                    <span>{leg.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-4 text-[12.5px]">
            <div className="p-3 rounded-lg bg-[var(--fs-surface-2)]">
              <div className="text-[var(--fs-ink-3)]">{tr("Kostendeckung (EBITDA = 0 €)")}</div>
              <div className="font-mono-num font-semibold text-[var(--fs-ink)] text-[15px] mt-0.5">
                <AnimatedNumber value={breakEven.breakEvenRevenue} format={money} duration={650} />
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[var(--fs-surface-2)]">
              <div className="text-[var(--fs-ink-3)]">{tr("Zielumsatz (1 Mio. € EBITDA)")}</div>
              <div className="font-mono-num font-semibold text-[var(--fs-accent)] text-[15px] mt-0.5">
                <AnimatedNumber value={breakEven.targetRevenueFor1M} format={money} duration={650} delay={60} />
              </div>
            </div>
          </div>

          <div className="h-[230px] w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={breakEven.points} margin={{ top: 10, right: 14, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--fs-chart-grid)" vertical={false} />
                <XAxis
                  dataKey="revenue"
                  tick={{ fill: 'var(--fs-ink-3)', fontSize: 11 }}
                  axisLine={{ stroke: 'var(--fs-chart-grid)' }}
                  tickLine={false}
                  tickFormatter={(v) => mEurAxis(Number(v) / 1_000_000)}
                />
                <YAxis
                  tick={{ fill: 'var(--fs-ink-3)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={58}
                  tickFormatter={(v) => mEurAxis(Number(v) / 1_000_000)}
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
                  labelFormatter={(l) => `${tr('Umsatz')}: ${money(Number(l))}`}
                  formatter={(v: unknown, name: unknown) => [money(Number(v)), String(name)]}
                />
                <ReferenceLine
                  x={breakEven.breakEvenRevenue}
                  stroke="var(--fs-chart-down)"
                  strokeDasharray="4 3"
                  label={{ value: 'BE', position: 'top', fill: 'var(--fs-neg)', fontSize: 11 }}
                />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  name={tr("Umsatzlinie")}
                  stroke="var(--fs-chart-total)"
                  strokeWidth={breakFocus.isActive('revenue') ? 3.5 : 2.2}
                  strokeOpacity={breakFocus.isDimmed('revenue') ? 0.18 : 1}
                  dot={false}
                  activeDot={{ r: 5, cursor: 'pointer', onClick: () => breakFocus.toggle('revenue') }}
                  onClick={() => breakFocus.toggle('revenue')}
                  style={{ transition: 'stroke-opacity 220ms ease, stroke-width 220ms ease', cursor: 'pointer' }}
                />
                <Line
                  type="monotone"
                  dataKey="cost"
                  name={tr("Plankosten (konstant)")}
                  stroke="var(--fs-chart-down)"
                  strokeWidth={breakFocus.isActive('cost') ? 3.2 : 2}
                  strokeOpacity={breakFocus.isDimmed('cost') ? 0.18 : 1}
                  strokeDasharray="5 4"
                  dot={false}
                  activeDot={{ r: 5, cursor: 'pointer', onClick: () => breakFocus.toggle('cost') }}
                  onClick={() => breakFocus.toggle('cost')}
                  style={{ transition: 'stroke-opacity 220ms ease, stroke-width 220ms ease', cursor: 'pointer' }}
                />
                <Line
                  type="monotone"
                  dataKey="ebitda"
                  name={tr("Resultierendes EBITDA")}
                  stroke="var(--fs-chart-up)"
                  strokeWidth={breakFocus.isActive('ebitda') ? 3.5 : 2}
                  strokeOpacity={breakFocus.isDimmed('ebitda') ? 0.18 : 1}
                  dot={false}
                  activeDot={{ r: 5, cursor: 'pointer', onClick: () => breakFocus.toggle('ebitda') }}
                  onClick={() => breakFocus.toggle('ebitda')}
                  style={{ transition: 'stroke-opacity 220ms ease, stroke-width 220ms ease', cursor: 'pointer' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[11.5px] text-[var(--fs-ink-3)] mt-2">
            {tr("Hinweis: Da keine Trennung zwischen fixen und variablen Kosten vorliegt, werden die Plankosten konstant gehalten.")}
          </p>
        </article>
      </div>
    </div>
  );
}
