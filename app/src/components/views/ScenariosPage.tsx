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
  Cell,
} from 'recharts';
import { ArrowUpRight, ArrowDownRight, Minus } from 'lucide-react';
import {
  DEFAULT_RATES,
  LINE_NAMES,
  SCENARIO_TITLES,
  calc,
  calcPrior,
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
} from '@/lib/finance';
import { ScenarioSwitch } from '@/components/ScenarioSwitch';
import { AssumptionSliders } from '@/components/AssumptionSliders';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { useChartFocus } from '@/hooks/useChartFocus';

interface ScenariosPageProps {
  selectedScenario: ScenarioIndex;
  onSelectScenario: (idx: ScenarioIndex) => void;
  rates: RatesTuple;
  onRateChange: (index: number, value: number) => void;
  onResetRates: () => void;
  baseValues: BaseTuple;
  importFileName: string | null;
}

const QUICK_QUESTIONS = [
  'Wie viel Umsatz sichert das EBITDA von 2026?',
  'Was kostet 1 Prozentpunkt mehr bei Material?',
  'Was passiert bei 500.000 € Energiekosten?',
] as const;

export function ScenariosPage({
  selectedScenario,
  onSelectScenario,
  rates,
  onRateChange,
  onResetRates,
  baseValues,
  importFileName,
}: ScenariosPageProps) {
  const [questionIdx, setQuestionIdx] = useState(0);
  const scenarioFocus = useChartFocus<string>();

  const custom = isCustomRates(rates, selectedScenario);
  const prior = calcPrior(baseValues);
  const active = calc(rates, baseValues);
  const scenarios = DEFAULT_RATES.map((r) => calc(r, baseValues));

  const allColumns = [
    { label: '2026', data: prior },
    ...SCENARIO_TITLES.map((title, idx) => ({ label: title, data: scenarios[idx] })),
    ...(custom ? [{ label: tr('Angepasst'), data: active }] : []),
  ];

  const barData = allColumns.map((col) => ({
    name: col.label,
    Umsatz: col.data[0],
    Aufwendungen: col.data[5],
    EBITDA: col.data[6],
    Marge: Number(col.data[7].toFixed(2)),
  }));

  const change = active[6] - prior[6];
  const energyTarget = Math.round(baseValues[3] * 1.25);
  const energyShock = active[6] + active[3] - energyTarget;
  const materialPer1Pp = baseValues[1] / 100;
  const targetRevenue = money(active[5] + prior[6]);
  const energyMargin = pct(active[0] > 0 ? (energyShock / active[0]) * 100 : 0);
  const quickAnswers = [
    tr(
      `Bei konstanten Plankosten benötigt das Unternehmen ${targetRevenue} Umsatz für ${money(prior[6])} EBITDA. ${
        change >= 0
          ? `Der Plan erreicht dieses Ziel mit ${money(change)} Spielraum.`
          : `Zum Ziel fehlen ${money(-change)}.`
      }`,
      `With constant planned costs the company needs ${targetRevenue} in revenue for ${money(prior[6])} EBITDA. ${
        change >= 0
          ? `The plan reaches this target with ${money(change)} to spare.`
          : `The plan falls ${money(-change)} short of the target.`
      }`,
    ),
    tr(
      `Ein zusätzlicher Prozentpunkt auf die Materialkosten von 2026 kostet ${money(materialPer1Pp)}. Das EBITDA sinkt auf ${money(active[6] - materialPer1Pp)}.`,
      `One additional percentage point on the 2026 materials costs costs ${money(materialPer1Pp)}. EBITDA falls to ${money(active[6] - materialPer1Pp)}.`,
    ),
    tr(
      `Bei ${money(energyTarget)} Energiekosten (+25 % ggü. Basis) und unveränderten übrigen Planwerten beträgt das EBITDA ${money(energyShock)} und die Marge ${energyMargin}.`,
      `At ${money(energyTarget)} energy costs (+25% vs. base) and otherwise unchanged plan values, EBITDA is ${money(energyShock)} and the margin ${energyMargin}.`,
    ),
  ];

  const rowLabels = [...LINE_NAMES, tr('Aufwendungen'), 'EBITDA', tr('EBITDA-Marge')];

  return (
    <div className="space-y-6 fs-view-enter">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[clamp(24px,2.5vw,32px)] font-bold leading-tight tracking-tight">
            {tr("Szenarioplanung")}
          </h1>
          <p className="text-[13.5px] leading-snug text-[var(--fs-ink-3)] mt-1">
            {tr("Direktvergleich zwischen Optimistisch, Basis und Pessimistisch ·")}{' '}
            {importFileName ? `${tr('Importiert:')} ${importFileName}` : baseValues.every(v => v === 0) ? tr('Keine Daten') : tr('Demonstrationsdaten 2027')}
          </p>
        </div>
        <ScenarioSwitch
          selected={selectedScenario}
          onSelect={onSelectScenario}
          fullWidth
          className="lg:w-[332px] shrink-0"
        />
      </div>

      {/* 3 selectable scenario summary cards */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {SCENARIO_TITLES.map((title, idx) => {
          const data = scenarios[idx];
          const isSelected = selectedScenario === idx && !custom;
          const deltaEbitda = data[6] - prior[6];
          const deltaPct = prior[6] !== 0 ? (deltaEbitda / prior[6]) * 100 : 0;
          const isNeutral = Math.abs(deltaPct) < 0.005;
          const positive = deltaEbitda >= 0;
          const DeltaIcon = isNeutral ? Minus : positive ? ArrowUpRight : ArrowDownRight;
          const arrowAnimClass = isNeutral
            ? 'fs-arrow-flat'
            : positive
            ? 'fs-arrow-up'
            : 'fs-arrow-down';
          const badgeTone = isNeutral
            ? 'bg-[var(--fs-surface-2)] text-[var(--fs-ink-3)]'
            : positive
            ? 'bg-[var(--fs-pos-soft)] text-[var(--fs-pos)]'
            : 'bg-[var(--fs-neg-soft)] text-[var(--fs-neg)]';

          return (
            <button
              key={title}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectScenario(idx as ScenarioIndex)}
              onMouseEnter={() => scenarioFocus.setHovered(title)}
              onMouseLeave={scenarioFocus.clearHover}
              className={[
                'group text-left rounded-xl p-5 border transition-[border-color,background-color,transform] duration-200 hover:-translate-y-0.5 cursor-pointer',
                isSelected
                  ? 'bg-[var(--fs-accent-soft)] border-[var(--fs-accent)]'
                  : 'bg-[var(--fs-surface)] border-[var(--fs-line)] hover:border-[var(--fs-line-strong)]',
              ].join(' ')}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-semibold text-[15px] text-[var(--fs-ink)]">
                  {title}
                </span>
                <span className="text-[12px] font-medium text-[var(--fs-accent)]">
                  {isSelected ? tr('Aktiv') : tr('Auswählen')}
                </span>
              </div>

              <div className="font-display font-bold text-[26px] tracking-tight tabular-nums text-[var(--fs-ink)] mt-3">
                <AnimatedNumber value={data[6]} format={money} duration={680} delay={idx * 60} />
              </div>

              <div className="flex items-center gap-1.5 text-[12.5px] mt-1 tabular-nums">
                <span
                  key={`${title}-${isNeutral ? 'flat' : positive ? 'up' : 'down'}`}
                  className={[
                    'fs-trend-pop inline-flex items-center gap-1.5 font-semibold',
                    isNeutral
                      ? 'text-[var(--fs-ink-3)]'
                      : positive
                      ? 'text-[var(--fs-pos)]'
                      : 'text-[var(--fs-neg)]',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'inline-flex items-center justify-center w-5 h-5 rounded-md shrink-0 transition-transform duration-200 group-hover:scale-110',
                      badgeTone,
                    ].join(' ')}
                  >
                    <DeltaIcon
                      strokeWidth={2.5}
                      className={`w-3.5 h-3.5 shrink-0 ${arrowAnimClass}`}
                    />
                  </span>
                  <AnimatedNumber
                    value={deltaPct}
                    format={(n) => `${n > 0 ? '+' : ''}${fmt(n, 1)}${pctUnit()}`}
                    duration={600}
                    delay={idx * 60 + 60}
                  />
                </span>
                <span className="text-[var(--fs-ink-3)]">{tr("EBITDA ggü. 2026")}</span>
              </div>

              <dl className="mt-4 pt-3 border-t border-[var(--fs-line)] grid grid-cols-2 gap-y-2 text-[12.5px]">
                <dt className="text-[var(--fs-ink-3)]">{tr("Umsatz")}</dt>
                <dd className="text-right font-mono-num font-medium text-[var(--fs-ink)]">
                  <AnimatedNumber value={data[0]} format={money} duration={640} delay={idx * 60} />
                </dd>
                <dt className="text-[var(--fs-ink-3)]">{tr("Aufwendungen")}</dt>
                <dd className="text-right font-mono-num font-medium text-[var(--fs-ink)]">
                  <AnimatedNumber value={data[5]} format={money} duration={640} delay={idx * 60} />
                </dd>
                <dt className="text-[var(--fs-ink-3)]">{tr("EBITDA-Marge")}</dt>
                <dd className="text-right font-mono-num font-semibold text-[var(--fs-ink)]">
                  <AnimatedNumber value={data[7]} format={pct} duration={640} delay={idx * 60} />
                </dd>
              </dl>
            </button>
          );
        })}
      </section>

      {/* Sliders + Comparative Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-4 flex flex-col">
          <AssumptionSliders
            rates={rates}
            onChange={onRateChange}
            onReset={onResetRates}
            title={tr("Annahmen anpassen")}
            subtitle={tr('Alle Grafiken und Tabellen werden in Echtzeit aktualisiert', 'All charts and tables update in real time')}
          />
        </div>

        <div className="lg:col-span-8 grid grid-cols-1 gap-4">
          <article className="bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 min-w-0">
            <div className="flex flex-col gap-3 mb-4">
              <div className="min-w-0">
                <h2 className="text-[16px] font-semibold">{tr("EBITDA im Szenariovergleich")}</h2>
                <p className="text-[12.5px] text-[var(--fs-ink-3)] mt-0.5">
                  {tr("Ergebnisvergleich in € gegenüber dem Basisjahr 2026")}
                </p>
              </div>
              <div
                className={[
                  'grid grid-cols-2 items-stretch p-1 rounded-xl bg-[var(--fs-surface-2)] border border-[var(--fs-line)] gap-1 w-full',
                  barData.length >= 5 ? 'sm:grid-cols-5' : 'sm:grid-cols-4',
                ].join(' ')}
                onMouseLeave={scenarioFocus.clearHover}
              >
                {barData.map((b, idx) => {
                  const isActive = scenarioFocus.isActive(b.name);
                  const isPinned = scenarioFocus.isPinned(b.name);
                  const isDimmed = scenarioFocus.isDimmed(b.name);
                  const isLastOdd = barData.length % 2 === 1 && idx === barData.length - 1;
                  const swatchColor =
                    b.EBITDA < 0
                      ? 'var(--fs-chart-down)'
                      : (custom && idx === barData.length - 1) || (!custom && idx === selectedScenario + 1)
                      ? 'var(--fs-chart-up)'
                      : 'var(--fs-chart-total)';
                  return (
                    <button
                      key={b.name}
                      type="button"
                      aria-pressed={isPinned}
                      title={isPinned ? tr('Auswahl lösen', 'Clear selection') : tr('Klicken zum Fixieren', 'Click to pin')}
                      onClick={() => scenarioFocus.toggle(b.name)}
                      onMouseEnter={() => scenarioFocus.setHovered(b.name)}
                      onMouseLeave={scenarioFocus.clearHover}
                      onFocus={() => scenarioFocus.setHovered(b.name)}
                      onBlur={scenarioFocus.clearHover}
                      className={[
                        'inline-flex items-center justify-center gap-2 h-9 sm:h-10 px-2.5 sm:px-3 rounded-lg text-[12.5px] whitespace-nowrap cursor-pointer transition-all duration-200 min-w-0',
                        isLastOdd ? 'col-span-2 sm:col-span-1' : '',
                        isPinned
                          ? 'bg-[var(--fs-surface)] text-[var(--fs-ink)] font-semibold ring-1 ring-[var(--fs-accent)]/65 shadow-sm'
                          : isActive
                          ? 'bg-[var(--fs-surface)]/90 text-[var(--fs-ink)] font-semibold shadow-sm'
                          : isDimmed
                          ? 'opacity-40 hover:opacity-75 text-[var(--fs-ink-2)]'
                          : 'text-[var(--fs-ink-2)] font-medium hover:bg-[var(--fs-surface)]/65 hover:text-[var(--fs-ink)]',
                      ].join(' ')}
                    >
                      <span
                        className={[
                          'w-2.5 h-2.5 rounded-[3px] shrink-0 transition-transform duration-200',
                          isActive ? 'scale-115' : '',
                        ].join(' ')}
                        style={{ backgroundColor: swatchColor }}
                      />
                      <span className="truncate">{b.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData} margin={{ top: 10, right: 14, left: 4, bottom: 2 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--fs-chart-grid)" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: 'var(--fs-ink-2)', fontSize: 12 }}
                    axisLine={{ stroke: 'var(--fs-chart-grid)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: 'var(--fs-ink-3)', fontSize: 11.5 }}
                    axisLine={false}
                    tickLine={false}
                    width={68}
                    tickFormatter={(v) => kEur(Number(v) / 1000)}
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--fs-surface-2)', opacity: 0.45 }}
                    contentStyle={{
                      backgroundColor: 'var(--fs-surface)',
                      borderColor: 'var(--fs-line-strong)',
                      borderRadius: '10px',
                      fontSize: '12.5px',
                      color: 'var(--fs-ink)',
                    }}
                    labelStyle={{ color: 'var(--fs-ink)', fontWeight: 600 }}
                    itemStyle={{ color: 'var(--fs-ink-2)' }}
                    formatter={(val: unknown) => [money(Number(val)), 'EBITDA']}
                  />
                  <Bar
                    dataKey="EBITDA"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={52}
                    onMouseLeave={scenarioFocus.clearHover}
                  >
                    {barData.map((entry, idx) => {
                      const isMatch = !scenarioFocus.isDimmed(entry.name);
                      const isHighlighted = scenarioFocus.isActive(entry.name);
                      return (
                        <Cell
                          key={idx}
                          fill={
                            entry.EBITDA < 0
                              ? 'var(--fs-chart-down)'
                              : (custom && idx === barData.length - 1) || (!custom && idx === selectedScenario + 1)
                              ? 'var(--fs-chart-up)'
                              : 'var(--fs-chart-total)'
                          }
                          fillOpacity={isMatch ? 1 : 0.2}
                          onClick={() => scenarioFocus.toggle(entry.name)}
                          onMouseEnter={() => scenarioFocus.setHovered(entry.name)}
                          style={{
                            transition: 'fill-opacity 220ms ease, filter 220ms ease',
                            filter: isHighlighted ? 'brightness(1.12) saturate(1.22)' : 'none',
                            cursor: 'pointer',
                          }}
                        />
                      );
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </article>

          <article className="bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 min-w-0">
            <div className="mb-3">
              <h2 className="text-[16px] font-semibold">{tr("EBITDA-Marge im Vergleich")}</h2>
              <p className="text-[12.5px] text-[var(--fs-ink-3)] mt-0.5">
                {tr("Prozentuale Profitabilität je Szenario")}
              </p>
            </div>

            <div className="h-[180px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData} margin={{ top: 8, right: 14, left: 4, bottom: 2 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--fs-chart-grid)" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: 'var(--fs-ink-2)', fontSize: 12 }}
                    axisLine={{ stroke: 'var(--fs-chart-grid)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: 'var(--fs-ink-3)', fontSize: 11.5 }}
                    axisLine={false}
                    tickLine={false}
                    width={54}
                    tickFormatter={(v) => `${fmt(Number(v), 0)}${pctUnit()}`}
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--fs-surface-2)', opacity: 0.45 }}
                    contentStyle={{
                      backgroundColor: 'var(--fs-surface)',
                      borderColor: 'var(--fs-line-strong)',
                      borderRadius: '10px',
                      fontSize: '12.5px',
                      color: 'var(--fs-ink)',
                    }}
                    labelStyle={{ color: 'var(--fs-ink)', fontWeight: 600 }}
                    itemStyle={{ color: 'var(--fs-ink-2)' }}
                    formatter={(val: unknown) => [pct(Number(val)), tr('EBITDA-Marge')]}
                  />
                  <Bar
                    dataKey="Marge"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={48}
                    onMouseLeave={scenarioFocus.clearHover}
                  >
                    {barData.map((entry, idx) => {
                      const isMatch = !scenarioFocus.isDimmed(entry.name);
                      const isHighlighted = scenarioFocus.isActive(entry.name);
                      return (
                        <Cell
                          key={idx}
                          fill="var(--fs-lavender)"
                          fillOpacity={isMatch ? 1 : 0.2}
                          onClick={() => scenarioFocus.toggle(entry.name)}
                          onMouseEnter={() => scenarioFocus.setHovered(entry.name)}
                          style={{
                            transition: 'fill-opacity 220ms ease, filter 220ms ease',
                            filter: isHighlighted ? 'brightness(1.14) saturate(1.24)' : 'none',
                            cursor: 'pointer',
                          }}
                        />
                      );
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </article>
        </div>
      </div>

      {/* Dynamic financial table + Quick What-If */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <article className="lg:col-span-8 bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 min-w-0">
          <div className="mb-3">
            <h2 className="text-[16px] font-semibold">{tr("Dynamische Ergebnistabelle")}</h2>
            <p className="text-[12.5px] text-[var(--fs-ink-3)] mt-0.5">
              {tr("Beträge in €, Abweichung des aktiven Szenarios gegenüber 2026")}
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[13px] border-collapse whitespace-nowrap">
              <thead>
                <tr className="bg-[var(--fs-surface-2)] border-b border-[var(--fs-line)]">
                  <th className="px-3.5 py-2.5 text-left font-semibold text-[var(--fs-ink-3)]">
                    {tr("Position")}
                  </th>
                  {allColumns.map((col) => (
                    <th
                      key={col.label}
                      className="px-3.5 py-2.5 text-right font-semibold text-[var(--fs-ink-3)]"
                    >
                      {col.label}
                    </th>
                  ))}
                  <th className="px-3.5 py-2.5 text-right font-semibold text-[var(--fs-ink-3)]">
                    {tr("Δ aktiv")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rowLabels.map((label, rIdx) => {
                  const isStrong = rIdx >= 6;
                  const diff = active[rIdx] - prior[rIdx];
                  const isCost = rIdx >= 1 && rIdx <= 5;
                  const favorable = isCost ? diff <= 0 : diff >= 0;

                  return (
                    <tr
                      key={label}
                      className={[
                        'border-b last:border-b-0 border-[var(--fs-line)] hover:bg-[var(--fs-surface-2)]/60',
                        isStrong ? 'font-semibold bg-[var(--fs-surface-2)]/40' : '',
                      ].join(' ')}
                    >
                      <td className="px-3.5 py-2.5 text-left text-[var(--fs-ink)]">{label}</td>
                      {allColumns.map((col) => (
                        <td
                          key={col.label}
                          className="px-3.5 py-2.5 text-right font-mono-num text-[var(--fs-ink-2)]"
                        >
                          <AnimatedNumber
                            value={rIdx === 7 ? col.data[7] : col.data[rIdx]}
                            format={rIdx === 7 ? pct : money}
                            duration={620}
                          />
                        </td>
                      ))}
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
                            rIdx === 7
                              ? (n) => `${n > 0 ? '+' : ''}${fmt(n, 2)}${ppUnit()}`
                              : signedMoney
                          }
                          duration={620}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </article>

        <article className="lg:col-span-4 bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 flex flex-col">
          <h2 className="text-[16px] font-semibold">{tr("Was wäre, wenn …?")}</h2>
          <p className="text-[12.5px] text-[var(--fs-ink-3)] mt-0.5 mb-4">
            {tr("Direkte Schnellrechnung für das aktive Szenario")}
          </p>

          <div className="space-y-2">
            {QUICK_QUESTIONS.map((qText, idx) => (
              <button
                key={qText}
                type="button"
                aria-pressed={questionIdx === idx}
                onClick={() => setQuestionIdx(idx)}
                className={[
                  'w-full text-left px-3.5 py-2.5 rounded-lg border text-[13px] font-medium transition-colors cursor-pointer',
                  questionIdx === idx
                    ? 'bg-[var(--fs-accent)] border-[var(--fs-accent)] text-white dark:text-[#070d1c]'
                    : 'bg-[var(--fs-surface)] border-[var(--fs-line)] text-[var(--fs-ink-2)] hover:border-[var(--fs-line-strong)] hover:text-[var(--fs-ink)]',
                ].join(' ')}
              >
                {tr(qText)}
              </button>
            ))}
          </div>

          <div
            aria-live="polite"
            className="mt-4 p-4 rounded-xl bg-[var(--fs-surface-2)] border border-[var(--fs-line)] text-[13px] leading-relaxed text-[var(--fs-ink)] flex-1"
          >
            {quickAnswers[questionIdx]}
          </div>
        </article>
      </div>
    </div>
  );
}
