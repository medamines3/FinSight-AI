import { getLang, tr } from '@/lib/i18n';
import React, { useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { Printer, Download, ChevronDown } from 'lucide-react';
import {
  COST_NAMES,
  DEFAULT_RATES,
  LINE_NAMES,
  SCENARIO_TITLES,
  buildScenarioCsv,
  calc,
  calcPrior,
  computeWaterfallSteps,
  fmt,
  isCustomRates,
  money,
  pct,
  signedMoney,
  type BaseTuple,
  type RatesTuple,
  type ScenarioIndex,
  pctUnit,
  signedPct,
  kEur,
} from '@/lib/finance';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { useChartFocus } from '@/hooks/useChartFocus';

interface ReportsPageProps {
  companyName: string;
  selectedScenario: ScenarioIndex;
  rates: RatesTuple;
  baseValues: BaseTuple;
  importFileName: string | null;
}

const COLORS = ['var(--fs-chart-total)', 'var(--fs-chart-up)', '#e0a448', 'var(--fs-lavender)'];

export function ReportsPage({ companyName, selectedScenario, rates, baseValues, importFileName }: ReportsPageProps) {
  const [showMethod, setShowMethod] = useState(false);
  const reportBarFocus = useChartFocus<string>();
  const costFocus = useChartFocus<string>();

  const custom = isCustomRates(rates, selectedScenario);
  const prior = calcPrior(baseValues);
  const active = calc(rates, baseValues);
  const scenarioLabel = `${SCENARIO_TITLES[selectedScenario]}${custom ? ' (angepasst)' : ''}`;
  const { dif } = computeWaterfallSteps(active, baseValues);

  const allCols = [
    { label: '2026', data: prior },
    ...SCENARIO_TITLES.map((t, idx) => ({ label: t, data: calc(DEFAULT_RATES[idx], baseValues) })),
    ...(custom ? [{ label: tr('Angepasst'), data: active }] : []),
  ];

  const rowLabels = [...LINE_NAMES, tr('Aufwendungen'), 'EBITDA', tr('EBITDA-Marge')];

  const ebitdaChartData = allCols.map((c) => ({ name: c.label, EBITDA: c.data[6] }));
  const costDist = COST_NAMES.map((name, i) => ({
    name,
    value: active[i + 1],
    color: COLORS[i],
  }));

  const ebitdaDelta = active[6] - prior[6];
  const marginDelta = active[7] - prior[7];

  // Risks & recommendations derived directly from calculated drivers
  const costDeltas = [1, 2, 3, 4].map((idx) => ({
    name: LINE_NAMES[idx],
    delta: active[idx] - baseValues[idx],
    pctChange: rates[idx],
    per1Pp: baseValues[idx] / 100,
  }));
  const biggestCostIncrease = costDeltas.slice().sort((a, b) => b.delta - a.delta)[0];
  const energyStress = Math.round(baseValues[3] * 1.25);

  const risks = [
    {
      title: tr(`Kostenentwicklung ${biggestCostIncrease.name}`, `Cost development: ${biggestCostIncrease.name}`),
      detail:
        biggestCostIncrease.delta > 0
          ? tr(
              `Im Szenario ${scenarioLabel} steigt die Position ${biggestCostIncrease.name} um ${money(biggestCostIncrease.delta)} (${signedPct(biggestCostIncrease.pctChange, 1)}). Jeder zusätzliche Prozentpunkt belastet das EBITDA mit ${money(biggestCostIncrease.per1Pp)}.`,
              `In the ${scenarioLabel} scenario, ${biggestCostIncrease.name} rises by ${money(biggestCostIncrease.delta)} (${signedPct(biggestCostIncrease.pctChange, 1)}). Every additional percentage point reduces EBITDA by ${money(biggestCostIncrease.per1Pp)}.`,
            )
          : tr(
              `Im aktuellen Szenario ergeben sich keine steigenden Einzelkosten gegenüber 2026. Dennoch wirken Kostensteigerungen bei Material mit ${money(baseValues[1] / 100)} je +1 Pp. stark auf das Ergebnis.`,
              `In the current scenario no individual cost rises versus 2026. Even so, cost increases in materials weigh heavily on the result at ${money(baseValues[1] / 100)} per +1 pp.`,
            ),
    },
    {
      title: tr('Umsatzabhängigkeit und Auslastung'),
      detail: tr(
        `Ein Umsatzrückgang von 1 Prozentpunkt gegenüber 2026 reduziert das EBITDA bei unveränderten Kosten um ${money(baseValues[0] / 100)}. Für ${money(prior[6])} EBITDA werden ${money(active[5] + prior[6])} Umsatz benötigt.`,
        `A revenue decline of 1 percentage point versus 2026 reduces EBITDA by ${money(baseValues[0] / 100)} with unchanged costs. ${money(active[5] + prior[6])} in revenue is needed for ${money(prior[6])} EBITDA.`,
      ),
    },
    {
      title: importFileName ? tr('Datenqualität & Planungsprämissen') : tr('Planungsprämissen ohne reale Verträge'),
      detail: importFileName
        ? tr(
            `Die Ausgangswerte stammen aus „${importFileName}“. Die Veränderungsraten sind Modellannahmen ohne hinterlegte Lieferverträge oder Eintrittswahrscheinlichkeiten.`,
            `The base values come from “${importFileName}”. The change rates are model assumptions without underlying supply contracts or probabilities of occurrence.`,
          )
        : tr('Die Werte basieren auf Demonstrationsannahmen ohne hinterlegte Lieferverträge, Auftragsbestände oder Eintrittswahrscheinlichkeiten.'),
    },
  ];

  const recommendations = [
    {
      title: tr('Preisanpassungen und Materialeffizienz absichern'),
      detail: tr(
        `Material beträgt im Basisjahr ${money(baseValues[1])}. Langfristige Lieferkonditionen und Ausschussreduktion besitzen hier einen hohen Ergebnishebel.`,
        `Materials amount to ${money(baseValues[1])} in the base year. Long-term supply terms and scrap reduction offer strong leverage on the result here.`,
      ),
    },
    {
      title: tr('Energiekosten aktiv beobachten'),
      detail: tr(
        `Bei einem Anstieg auf ${money(energyStress)} Energiekosten (+25 % ggü. Basis) sinkt das EBITDA bei sonst unverändertem Plan um ${money(Math.max(0, energyStress - active[3]))}.`,
        `If energy costs rise to ${money(energyStress)} (+25% vs. base), EBITDA falls by ${money(Math.max(0, energyStress - active[3]))} with the plan otherwise unchanged.`,
      ),
    },
    {
      title: tr('Szenariobasiertes Controlling etablieren'),
      detail: tr(
        `Abweichungen gegenüber dem Basisplan monatlich gegen den Zielumsatz von ${money(active[5] + prior[6])} abgleichen.`,
        `Check deviations from the base plan monthly against the target revenue of ${money(active[5] + prior[6])}.`,
      ),
    },
  ];

  const handleExportCsv = () => {
    const csv = buildScenarioCsv(custom, active, baseValues);
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = tr('Szenarien_2027.csv');
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div id="report-print-root" className="space-y-6 fs-view-enter">
      {/* Header & actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[clamp(24px,2.5vw,32px)] font-bold leading-tight tracking-tight">
            {tr("Finanzreporting")}
          </h1>
          <p className="text-[13.5px] leading-snug text-[var(--fs-ink-3)] mt-1">
            {companyName} {tr("· Aktives Szenario:")} {scenarioLabel} ·{' '}
            {importFileName ? `${tr('Importiert:')} ${importFileName}` : baseValues.every(v => v === 0) ? tr('Keine Daten') : tr('Demonstrationsdaten 2026 / 2027')}
          </p>
        </div>

        <div className="no-print grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5 w-full lg:w-[360px] shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-2 h-10 px-3.5 rounded-xl border border-[var(--fs-line-strong)] bg-[var(--fs-surface)] text-[13px] font-medium text-[var(--fs-ink)] hover:border-[var(--fs-accent)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>{tr("Drucken / PDF")}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center justify-center gap-2 h-10 px-3.5 rounded-xl bg-[var(--fs-accent)] text-[var(--fs-surface)] text-[13px] font-medium hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>{tr("CSV exportieren")}</span>
          </button>
        </div>
      </div>

      {/* Executive Summary */}
      <section className="print-surface bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[17px] font-semibold">Executive Summary</h2>
          <span className="text-[12px] text-[var(--fs-ink-3)]">
            {tr("Planung 2027 ·")} {scenarioLabel}
          </span>
        </div>
        <p className="text-[14px] leading-relaxed text-[var(--fs-ink-2)] max-w-4xl">
          {tr('Im Szenario', 'In the')} <strong className="text-[var(--fs-ink)]">{scenarioLabel}</strong>{' '}
          {tr('erzielt', 'scenario,')} {companyName}{' '}
          {tr('einen Planumsatz von', 'achieves planned revenue of')}{' '}
          <strong className="font-mono-num text-[var(--fs-ink)]">
            <AnimatedNumber value={active[0]} format={money} duration={650} />
          </strong>{' '}
          {tr('bei operativen Aufwendungen von', 'with operating expenses of')}{' '}
          <strong className="font-mono-num text-[var(--fs-ink)]">
            <AnimatedNumber value={active[5]} format={money} duration={650} />
          </strong>.{' '}
          {tr('Das resultierende EBITDA liegt bei', 'The resulting EBITDA is')}{' '}
          <strong className="font-mono-num text-[var(--fs-ink)]">
            <AnimatedNumber value={active[6]} format={money} duration={650} />
          </strong>{' '}
          (
          <AnimatedNumber
            value={ebitdaDelta}
            format={(n) => (n === 0 ? `+${money(0)}` : signedMoney(n))}
            duration={620}
          />{' '}
          {tr('gegenüber 2026), entsprechend einer EBITDA-Marge von', 'versus 2026), corresponding to an EBITDA margin of')}{' '}
          <strong className="font-mono-num text-[var(--fs-ink)]">
            <AnimatedNumber value={active[7]} format={pct} duration={650} />
          </strong>{' '}
          (
          <AnimatedNumber
            value={marginDelta}
            format={(n) => `${n >= 0 ? '+' : ''}${fmt(n, 2)} ${tr('Prozentpunkte')}`}
            duration={620}
          />{' '}
          {tr('gegenüber dem Basisjahr).', 'versus the base year).')}
        </p>
      </section>

      {/* Scenario KPI Table */}
      <section className="print-surface bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5">
        <div className="mb-3">
          <h2 className="text-[16px] font-semibold">{tr("Alle Szenarien und Beträge im Überblick")}</h2>
          <p className="text-[12.5px] text-[var(--fs-ink-3)] mt-0.5">{tr("Beträge in €, Marge in %")}</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[13px] border-collapse whitespace-nowrap">
            <thead>
              <tr className="bg-[var(--fs-surface-2)] border-b border-[var(--fs-line)]">
                <th className="px-3.5 py-2.5 text-left font-semibold text-[var(--fs-ink-3)]">{tr("Position")}</th>
                {allCols.map((c) => (
                  <th key={c.label} className="px-3.5 py-2.5 text-right font-semibold text-[var(--fs-ink-3)]">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rowLabels.map((label, rIdx) => (
                <tr
                  key={label}
                  className={[
                    'border-b last:border-b-0 border-[var(--fs-line)]',
                    rIdx >= 6 ? 'font-semibold bg-[var(--fs-surface-2)]/40' : '',
                  ].join(' ')}
                >
                  <td className="px-3.5 py-2.5 text-[var(--fs-ink)]">{label}</td>
                  {allCols.map((c) => (
                    <td key={c.label} className="px-3.5 py-2.5 text-right font-mono-num text-[var(--fs-ink-2)]">
                      <AnimatedNumber
                        value={rIdx === 7 ? c.data[7] : c.data[rIdx]}
                        format={rIdx === 7 ? pct : money}
                        duration={620}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Visual comparisons + EBITDA contributions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <article className="print-surface lg:col-span-5 bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5">
          <h2 className="text-[15.5px] font-semibold mb-1">{tr("Beitrag zum EBITDA")}</h2>
          <p className="text-[12px] text-[var(--fs-ink-3)] mb-3">
            {scenarioLabel} {tr("gegenüber 2026")}
          </p>
          <table className="w-full text-[13px] border-collapse">
            <thead>
              <tr className="bg-[var(--fs-surface-2)] border-b border-[var(--fs-line)]">
                <th className="px-3 py-2 text-left font-semibold text-[var(--fs-ink-3)]">{tr("Position")}</th>
                <th className="px-3 py-2 text-right font-semibold text-[var(--fs-ink-3)]">{tr("Beitrag")}</th>
              </tr>
            </thead>
            <tbody>
              {LINE_NAMES.map((name, idx) => (
                <tr key={name} className="border-b last:border-b-0 border-[var(--fs-line)]">
                  <td className="px-3 py-2 text-[var(--fs-ink)]">{name}</td>
                  <td
                    className={[
                      'px-3 py-2 text-right font-mono-num font-medium',
                      dif[idx] > 0
                        ? 'text-[var(--fs-pos)]'
                        : dif[idx] < 0
                        ? 'text-[var(--fs-neg)]'
                        : 'text-[var(--fs-ink-3)]',
                    ].join(' ')}
                  >
                    <AnimatedNumber value={dif[idx]} format={signedMoney} duration={600} />
                  </td>
                </tr>
              ))}
              <tr className="bg-[var(--fs-surface-2)]/50 font-semibold">
                <td className="px-3 py-2 text-[var(--fs-ink)]">{tr("Gesamtveränderung")}</td>
                <td
                  className={[
                    'px-3 py-2 text-right font-mono-num',
                    ebitdaDelta >= 0 ? 'text-[var(--fs-pos)]' : 'text-[var(--fs-neg)]',
                  ].join(' ')}
                >
                  <AnimatedNumber value={ebitdaDelta} format={signedMoney} duration={620} />
                </td>
              </tr>
            </tbody>
          </table>
        </article>

        <article className="print-surface lg:col-span-4 bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 min-w-0">
          <div className="flex items-start justify-between gap-2 mb-2">
            <div>
              <h2 className="text-[15.5px] font-semibold mb-0.5">{tr("EBITDA-Vergleich")}</h2>
              <p className="text-[12px] text-[var(--fs-ink-3)]">{tr("in € je Szenario")}</p>
            </div>
            {reportBarFocus.pinned && (
              <button
                type="button"
                onClick={reportBarFocus.clear}
                title={tr('Auswahl lösen', 'Clear selection')}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--fs-surface-2)] ring-1 ring-[var(--fs-accent)]/60 text-[11px] font-medium text-[var(--fs-ink)] cursor-pointer hover:bg-[var(--fs-surface-2)]/80 shrink-0"
              >
                <span>{reportBarFocus.pinned}</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
          </div>
          <div className="h-[210px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ebitdaChartData} margin={{ top: 8, right: 8, left: 0, bottom: 2 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--fs-chart-grid)" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: 'var(--fs-ink-3)', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: 'var(--fs-ink-3)', fontSize: 11 }} axisLine={false} tickLine={false} width={54} tickFormatter={(v) => (getLang() === 'en' ? kEur(Number(v) / 1000) : `${fmt(Number(v) / 1000, 0)} T`)} />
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
                  formatter={(v: unknown) => [money(Number(v)), 'EBITDA']}
                />
                <Bar
                  dataKey="EBITDA"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                  onMouseLeave={reportBarFocus.clearHover}
                >
                  {ebitdaChartData.map((d, i) => {
                    const isMatch = !reportBarFocus.isDimmed(d.name);
                    const isHighlighted = reportBarFocus.isActive(d.name);
                    return (
                      <Cell
                        key={i}
                        fill={d.EBITDA < 0 ? 'var(--fs-chart-down)' : 'var(--fs-chart-total)'}
                        fillOpacity={isMatch ? 1 : 0.2}
                        onClick={() => reportBarFocus.toggle(d.name)}
                        onMouseEnter={() => reportBarFocus.setHovered(d.name)}
                        style={{
                          transition: 'fill-opacity 220ms ease, filter 220ms ease',
                          filter: isHighlighted ? 'brightness(1.14) saturate(1.2)' : 'none',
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

        <article className="print-surface lg:col-span-3 bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 min-w-0 flex flex-col items-center">
          <div className="w-full mb-2">
            <h2 className="text-[15.5px] font-semibold">{tr("Kostenstruktur")}</h2>
            <p className="text-[12px] text-[var(--fs-ink-3)]">{tr("Planverteilung 2027")}</p>
          </div>
          <div className="h-[160px] w-[160px] [&_svg]:overflow-visible">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={costDist}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={46}
                  outerRadius={68}
                  paddingAngle={2}
                  stroke="none"
                  onMouseLeave={costFocus.clearHover}
                >
                  {costDist.map((entry, idx) => {
                    const isMatch = !costFocus.isDimmed(entry.name);
                    const isHighlighted = costFocus.isActive(entry.name);
                    return (
                      <Cell
                        key={idx}
                        fill={entry.color}
                        fillOpacity={isMatch ? 1 : 0.22}
                        onClick={() => costFocus.toggle(entry.name)}
                        onMouseEnter={() => costFocus.setHovered(entry.name)}
                        style={{
                          transformOrigin: '50% 50%',
                          transformBox: 'view-box',
                          transform: isHighlighted ? 'scale(1.08)' : 'scale(1)',
                          transition: 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1), fill-opacity 220ms ease, filter 220ms ease',
                          filter: isHighlighted ? 'brightness(1.12) saturate(1.22)' : 'none',
                          cursor: 'pointer',
                        }}
                      />
                    );
                  })}
                </Pie>
                <Tooltip
                  wrapperStyle={{ zIndex: 30, pointerEvents: 'none' }}
                  content={({ active: isActive, payload }) => {
                    if (!isActive || !payload?.length) return null;
                    const row = payload[0].payload as (typeof costDist)[number];
                    const share = active[5] > 0 ? (row.value / active[5]) * 100 : 0;
                    return (
                      <div className="rounded-xl border border-[var(--fs-line-strong)] bg-[var(--fs-surface)] px-3 py-2 text-[12px] shadow-lg whitespace-nowrap">
                        <div className="flex items-center gap-1.5 font-semibold text-[var(--fs-ink)]">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: row.color }} />
                          <span>{row.name}</span>
                        </div>
                        <div className="font-mono-num text-[var(--fs-ink-2)] mt-0.5">
                          {money(row.value)} · {pct(share, 1)}
                        </div>
                      </div>
                    );
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div
            className="w-full space-y-1 mt-1 text-[11.5px]"
            onMouseLeave={costFocus.clearHover}
          >
            {costDist.map((c) => {
              const isActive = costFocus.isActive(c.name);
              const isPinned = costFocus.isPinned(c.name);
              const isDimmed = costFocus.isDimmed(c.name);
              return (
                <div
                  key={c.name}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isPinned}
                  title={isPinned ? tr('Auswahl lösen', 'Clear selection') : tr('Klicken zum Fixieren', 'Click to pin')}
                  onClick={() => costFocus.toggle(c.name)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      costFocus.toggle(c.name);
                    }
                  }}
                  onMouseEnter={() => costFocus.setHovered(c.name)}
                  onMouseLeave={costFocus.clearHover}
                  onFocus={() => costFocus.setHovered(c.name)}
                  onBlur={costFocus.clearHover}
                  className={[
                    'flex items-center justify-between px-2 py-1 -mx-2 rounded-md cursor-pointer transition-all duration-200',
                    isPinned
                      ? 'bg-[var(--fs-surface-2)] font-semibold ring-1 ring-[var(--fs-accent)]/60 shadow-sm'
                      : isActive
                      ? 'bg-[var(--fs-surface-2)] font-semibold'
                      : isDimmed
                      ? 'opacity-40 hover:opacity-75'
                      : 'hover:bg-[var(--fs-surface-2)]/60',
                  ].join(' ')}
                >
                  <span className="inline-flex items-center gap-1.5 text-[var(--fs-ink-2)]">
                    <span
                      className={[
                        'w-2 h-2 rounded-full transition-transform duration-200',
                        isActive ? 'scale-125' : '',
                      ].join(' ')}
                      style={{ backgroundColor: c.color }}
                    />
                    {c.name}
                  </span>
                  <span className="font-mono-num text-[var(--fs-ink)]">
                    {active[5] === 0 ? (
                      '—'
                    ) : (
                      <AnimatedNumber
                        value={(c.value / active[5]) * 100}
                        format={(n) => `${fmt(n, 1)}${pctUnit()}`}
                        duration={600}
                      />
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </article>
      </div>

      {/* Risks & Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <article className="print-surface bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 space-y-3">
          <h2 className="text-[16px] font-semibold">{tr("Finanzielle Risiken")}</h2>
          <div className="space-y-3">
            {risks.map((item) => (
              <div key={item.title} className="pb-3 last:pb-0 border-b last:border-b-0 border-[var(--fs-line)]">
                <h3 className="text-[13.5px] font-semibold text-[var(--fs-ink)]">{item.title}</h3>
                <p className="text-[13px] text-[var(--fs-ink-2)] mt-1 leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </article>

        <article className="print-surface bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 space-y-3">
          <h2 className="text-[16px] font-semibold">{tr("Handlungsempfehlungen")}</h2>
          <div className="space-y-3">
            {recommendations.map((item) => (
              <div key={item.title} className="pb-3 last:pb-0 border-b last:border-b-0 border-[var(--fs-line)]">
                <h3 className="text-[13.5px] font-semibold text-[var(--fs-ink)]">{item.title}</h3>
                <p className="text-[13px] text-[var(--fs-ink-2)] mt-1 leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </article>
      </div>

      {/* Collapsible Methodology & Formulas */}
      <section className="no-print bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setShowMethod((v) => !v)}
          className="group w-full flex items-center justify-between px-5 py-4 text-left hover:bg-[var(--fs-surface-2)]/50 transition-colors cursor-pointer"
        >
          <span className="font-display font-semibold text-[15px] text-[var(--fs-ink)]">
            {tr("Berechnungsmethodik & Ausgangswerte 2026")}
          </span>
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[var(--fs-surface-2)] text-[var(--fs-ink-2)] group-hover:text-[var(--fs-accent)] transition-colors">
            <ChevronDown
              className={[
                'w-4 h-4 transition-transform duration-300 ease-out',
                showMethod ? 'rotate-180 fs-chevron-up-nudge' : 'fs-chevron-down-nudge',
              ].join(' ')}
            />
          </span>
        </button>

        {showMethod && (
          <div className="px-5 pb-5 pt-2 border-t border-[var(--fs-line)] grid grid-cols-1 md:grid-cols-2 gap-4 text-[13px]">
            <div className="space-y-2">
              <div className="font-semibold text-[var(--fs-ink)]">{tr("Formeln")}</div>
              <ul className="space-y-1.5 text-[var(--fs-ink-2)]">
                <li>
                  <span className="font-medium text-[var(--fs-ink)]">{tr("Planwert:")}</span>{' '}
                  <span className="font-mono-num">{tr("Ausgangswert × (1 + Änderung / 100)")}</span>
                </li>
                <li>
                  <span className="font-medium text-[var(--fs-ink)]">{tr("Aufwendungen:")}</span>{' '}
                  <span className="font-mono-num">{tr("Material + Personal + Energie + Sonstiges")}</span>
                </li>
                <li>
                  <span className="font-medium text-[var(--fs-ink)]">EBITDA:</span>{' '}
                  <span className="font-mono-num">{tr("Umsatz − Aufwendungen")}</span>
                </li>
                <li>
                  <span className="font-medium text-[var(--fs-ink)]">{tr("EBITDA-Marge:")}</span>{' '}
                  <span className="font-mono-num">{tr("EBITDA / Umsatz × 100")}</span>
                </li>
                <li>
                  <span className="font-medium text-[var(--fs-ink)]">{tr("Zielumsatz (1 Mio. € EBITDA):")}</span>{' '}
                  <span className="font-mono-num">{tr("Plankosten + 1.000.000 €")}</span>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-[var(--fs-ink)]">
                {tr("Ausgangswerte 2026 (")}{importFileName ? `${tr('Importiert:')} ${importFileName}` : baseValues.every(v => v === 0) ? tr('Keine Daten') : 'Demo'})
              </div>
              <div className="grid grid-cols-2 gap-1.5 font-mono-num text-[12.5px]">
                {LINE_NAMES.map((n, i) => (
                  <React.Fragment key={n}>
                    <span className="text-[var(--fs-ink-2)]">{n}</span>
                    <span className="text-right text-[var(--fs-ink)]">
                      <AnimatedNumber value={baseValues[i]} format={money} duration={560} />
                    </span>
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
