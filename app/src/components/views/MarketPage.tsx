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
  Cell,
} from 'recharts';
import { ExternalLink, Plus, Trash2, Info } from 'lucide-react';
import { AiLogo } from '@/components/AiLogo';
import { MarketNewsSection } from '@/components/MarketNewsSection';
import {
  DEFAULT_RATES,
  SCENARIO_TITLES,
  calc,
  calcPrior,
  fmt,
  money,
  pct,
  type BaseTuple,
  pctUnit,
  mioEur,
} from '@/lib/finance';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { useChartFocus } from '@/hooks/useChartFocus';

interface BenchmarkRow {
  id: string;
  company: string;
  revenueMio: number | null;
  ebitdaMarginPct: number | null;
  growthPct: number | null;
  sourceLabel: string;
  isDemo?: boolean;
}

interface MarketPageProps {
  companyName: string;
  baseValues: BaseTuple;
  importFileName: string | null;
  onAskMarketResearch: (prompt: string) => void;
}

const MARKET_PROMPTS = [
  'Vergleiche Umsatzwachstum und EBITDA-Marge führender europäischer Automobilzulieferer mit aktuellen Originalquellen.',
  'Welche makroökonomischen Risiken nennt die Deutsche Bundesbank für die deutsche Industrie im Jahr 2027?',
  'Fasse aktuelle Branchentrends für deutsche Mittelstandszulieferer in der Automobilindustrie zusammen (Energie, Lohn, Nachfrage).',
] as const;

export function MarketPage({ companyName, baseValues, importFileName, onAskMarketResearch }: MarketPageProps) {
  const prior = calcPrior(baseValues);
  const planBase = calc(DEFAULT_RATES[1], baseValues);
  const internalRows: BenchmarkRow[] = [
    {
      id: 'demo-base',
      company: tr(`${companyName} (Basis 2026)`, `${companyName} (base 2026)`),
      revenueMio: prior[0] / 1_000_000,
      ebitdaMarginPct: Number(prior[7].toFixed(2)),
      growthPct: 0,
      sourceLabel: importFileName ? `${tr('Importiert:')} ${importFileName}` : baseValues.every(v => v === 0) ? tr('Keine Daten') : tr('Demonstrationsdaten (internes Modell)'),
      isDemo: true,
    },
    {
      id: 'demo-plan',
      company: tr(`${companyName} (Basisplan 2027)`, `${companyName} (base plan 2027)`),
      revenueMio: planBase[0] / 1_000_000,
      ebitdaMarginPct: Number(planBase[7].toFixed(2)),
      growthPct: DEFAULT_RATES[1][0],
      sourceLabel: importFileName ? `${tr('Importiert:')} ${importFileName}` : baseValues.every(v => v === 0) ? tr('Keine Daten') : tr('Demonstrationsdaten (internes Modell)'),
      isDemo: true,
    },
  ];
  const [customRows, setCustomRows] = useState<BenchmarkRow[]>([]);
  const revFocus = useChartFocus<'demo' | 'ext'>();
  const marginFocus = useChartFocus<'demo' | 'neg' | 'ext'>();
  const rows = [...internalRows, ...customRows];

  const [newCompany, setNewCompany] = useState('');
  const [newRevenue, setNewRevenue] = useState('');
  const [newMargin, setNewMargin] = useState('');
  const [newGrowth, setNewGrowth] = useState('');
  const [newSource, setNewSource] = useState('');

  const parseNum = (s: string): number | null => {
    const cleaned = s.trim().replace(/\./g, '').replace(',', '.');
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  };

  const addBenchmark = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompany.trim()) return;
    setCustomRows((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        company: newCompany.trim(),
        revenueMio: parseNum(newRevenue),
        ebitdaMarginPct: parseNum(newMargin),
        growthPct: parseNum(newGrowth),
        sourceLabel: newSource.trim() || tr('Manuell erfasst (Quelle prüfen)'),
      },
    ]);
    setNewCompany('');
    setNewRevenue('');
    setNewMargin('');
    setNewGrowth('');
    setNewSource('');
  };

  const chartRows = rows.filter((r) => r.revenueMio !== null);
  const marginRows = rows.filter((r) => r.ebitdaMarginPct !== null);
  const scenarioSnapshots = SCENARIO_TITLES.map((t, i) => ({
    name: t,
    ...(() => {
      const c = calc(DEFAULT_RATES[i], baseValues);
      return { revenue: c[0], costs: c[5], ebitda: c[6], margin: c[7] };
    })(),
  }));

  return (
    <div className="space-y-6 fs-view-enter">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[clamp(24px,2.5vw,32px)] font-bold leading-tight tracking-tight">
            {tr("Markt & Wettbewerb")}
          </h1>
          <p className="text-[13.5px] leading-snug text-[var(--fs-ink-3)] mt-1">
            {tr("Wettbewerbs-Benchmarking, Branchenkontext und verifizierte Marktvergleiche")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onAskMarketResearch(tr(MARKET_PROMPTS[0]))}
          className="self-start lg:self-auto inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-[var(--fs-accent)] text-[var(--fs-surface)] text-[13px] font-medium hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <AiLogo className="w-[18px] h-[18px]" />
          <span>{tr("Marktrecherche starten")}</span>
        </button>
      </div>

      {/* Live Economic News & Risks */}
       {import.meta.env.MODE === 'public' ?
        <p className="text-sm text-[var(--fs-ink-2)]">{tr('Live-Wirtschaftsnachrichten sind in der lokalen Version verfügbar.', 'Live economic news is available in the local edition.')}</p> :
        <MarketNewsSection onAnalyzeImpact={onAskMarketResearch} />}

      {/* Data transparency notice */}
      <div className="flex items-start gap-3 p-4 rounded-xl border border-[var(--fs-line)] bg-[var(--fs-surface)] text-[13px] text-[var(--fs-ink-2)]">
        <Info className="w-4 h-4 text-[var(--fs-accent)] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="text-[var(--fs-ink)]">{tr("Datentransparenz:")}</strong> {tr("Ohne verbundene Live-Datenquelle werden ausschließlich die gekennzeichneten Demonstrationsdaten des Modells sowie manuell hinzugefügte Vergleichswerte angezeigt. Nicht verfügbare Angaben werden ausdrücklich als")} <span className="font-mono-num">{tr("Nicht verfügbar")}</span> {tr("ausgewiesen und niemals mit")} <span className="font-mono-num">0</span>{tr(" verwechselt.", ".")}
        </p>
      </div>

      {/* Industry Context & Verified Public Reference */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <article className="lg:col-span-7 bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-[16px] font-semibold">{tr("Branchenanalyse & Makroreferenz")}</h2>
            <p className="text-[12.5px] text-[var(--fs-ink-3)] mt-0.5">
              {tr("Öffentliche Primärquelle aus der Ausgangsdatei")}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[var(--fs-surface-2)] border border-[var(--fs-line)] space-y-2.5">
            <div className="text-[12px] font-medium text-[var(--fs-ink-3)]">
              {tr("Deutsche Bundesbank · Pressemitteilung vom 18.12.2026")}
            </div>
            <h3 className="text-[15px] font-semibold text-[var(--fs-ink)]">
              {tr("Deutschland-Prognose der Bundesbank: Deutsche Wirtschaft im Aufschwung")}
            </h3>
            <p className="text-[13px] text-[var(--fs-ink-2)] leading-relaxed">
              {tr("Referenzquelle zur gesamtwirtschaftlichen Einordnung der drei Planungsszenarien (Optimistisch, Basis, Pessimistisch). Einzelne Konjunktur- oder Branchenkennzahlen werden erst nach explizitem Abruf und Quellenprüfung übernommen.")}
            </p>
            <a
              href="https://www.bundesbank.de/de/presse/pressemitteilungen/deutschland-prognose-der-bundesbank-deutsche-wirtschaft-im-aufschwung-1019294"
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--fs-accent)] hover:underline"
            >
              <span>{tr("Originalquelle öffnen")}</span>
              <ExternalLink className="w-3.5 h-3.5 fs-ext-arrow transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </a>
          </div>

          <div className="space-y-2">
            <div className="text-[12.5px] font-medium text-[var(--fs-ink-3)]">
              {tr("Markt- und Trendfragen an den KI-Assistenten")}
            </div>
            <div className="flex flex-col gap-2">
              {MARKET_PROMPTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => onAskMarketResearch(tr(p))}
                  className="text-left px-3.5 py-2.5 rounded-lg border border-[var(--fs-line)] bg-[var(--fs-surface)] text-[13px] text-[var(--fs-ink-2)] hover:border-[var(--fs-accent)] hover:text-[var(--fs-ink)] transition-colors cursor-pointer"
                >
                  {tr(p)}
                </button>
              ))}
            </div>
          </div>
        </article>

        <article className="lg:col-span-5 bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 flex flex-col">
          <div className="mb-3">
            <h2 className="text-[16px] font-semibold">{tr("Interne Szenariospanne (Demo)")}</h2>
            <p className="text-[12.5px] text-[var(--fs-ink-3)] mt-0.5">
              {tr("Referenzkorridor des Modells 2027")}
            </p>
          </div>

          <div className="space-y-3 flex-1">
            {scenarioSnapshots.map((s, idx) => (
              <div
                key={s.name}
                className="p-3.5 rounded-xl bg-[var(--fs-surface-2)] border border-[var(--fs-line)] space-y-1.5"
              >
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-semibold text-[var(--fs-ink)]">{s.name}</span>
                  <AnimatedNumber
                    value={s.margin}
                    format={pct}
                    duration={640}
                    delay={idx * 50}
                    className="font-mono-num font-semibold text-[var(--fs-accent)]"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 text-[12px] font-mono-num text-[var(--fs-ink-2)]">
                  <div>
                    <div className="text-[11px] text-[var(--fs-ink-3)]">{tr("Umsatz")}</div>
                    <AnimatedNumber value={s.revenue} format={money} duration={640} delay={idx * 50} />
                  </div>
                  <div>
                    <div className="text-[11px] text-[var(--fs-ink-3)]">{tr("Kosten")}</div>
                    <AnimatedNumber value={s.costs} format={money} duration={640} delay={idx * 50} />
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-[var(--fs-ink-3)]">EBITDA</div>
                    <AnimatedNumber
                      value={s.ebitda}
                      format={money}
                      duration={640}
                      delay={idx * 50}
                      className={s.ebitda < 0 ? 'text-[var(--fs-neg)]' : 'text-[var(--fs-pos)]'}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </article>
      </div>

      {/* Competitor Benchmarking Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <article className="bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 min-w-0">
          <div className="flex flex-col gap-3 mb-4">
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold">{tr("Umsatzvergleich (Benchmark)")}</h2>
              <p className="text-[12.5px] text-[var(--fs-ink-3)] mt-0.5">
                {tr("In Mio. € · Es werden nur vorhandene Zahlen gezeichnet")}
              </p>
            </div>
            <div
              className="grid grid-cols-2 items-stretch h-10 w-full p-1 rounded-xl bg-[var(--fs-surface-2)] border border-[var(--fs-line)] gap-0.5 text-[12px] text-[var(--fs-ink-2)]"
              onMouseLeave={revFocus.clearHover}
            >
              {(
                [
                  { key: 'demo', label: tr('Modell'), colorVar: 'var(--fs-chart-total)' },
                  { key: 'ext', label: tr('Extern'), colorVar: 'var(--fs-chart-up)' },
                ] as const
              ).map((leg) => {
                const isActive = revFocus.isActive(leg.key);
                const isPinned = revFocus.isPinned(leg.key);
                const isDimmed = revFocus.isDimmed(leg.key);
                return (
                  <button
                    key={leg.key}
                    type="button"
                    aria-pressed={isPinned}
                    title={isPinned ? tr('Auswahl lösen', 'Clear selection') : tr('Klicken zum Fixieren', 'Click to pin')}
                    onClick={() => revFocus.toggle(leg.key)}
                    onMouseEnter={() => revFocus.setHovered(leg.key)}
                    onMouseLeave={revFocus.clearHover}
                    onFocus={() => revFocus.setHovered(leg.key)}
                    onBlur={revFocus.clearHover}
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
                    <span className="truncate">{leg.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartRows} margin={{ top: 10, right: 14, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--fs-chart-grid)" vertical={false} />
                <XAxis
                  dataKey="company"
                  tick={{ fill: 'var(--fs-ink-2)', fontSize: 11.5 }}
                  axisLine={{ stroke: 'var(--fs-chart-grid)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'var(--fs-ink-3)', fontSize: 11.5 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                  tickFormatter={(v) => (getLang() === 'en' ? `€${fmt(Number(v), 1)}M` : `${fmt(Number(v), 1)} M`)}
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
                  formatter={(v: unknown) => [mioEur(Number(v)), tr('Umsatz')]}
                />
                <Bar
                  dataKey="revenueMio"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={44}
                  onMouseLeave={revFocus.clearHover}
                >
                  {chartRows.map((entry, idx) => {
                    const kind = entry.isDemo ? 'demo' : 'ext';
                    const isMatch = !revFocus.isDimmed(kind);
                    const isHighlighted = revFocus.isActive(kind);
                    return (
                      <Cell
                        key={idx}
                        fill={entry.isDemo ? 'var(--fs-chart-total)' : 'var(--fs-chart-up)'}
                        fillOpacity={isMatch ? 1 : 0.2}
                        onClick={() => revFocus.toggle(kind)}
                        onMouseEnter={() => revFocus.setHovered(kind)}
                        style={{
                          transition: 'fill-opacity 220ms ease, filter 220ms ease',
                          filter: isHighlighted ? 'brightness(1.12) saturate(1.2)' : 'none',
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
          <div className="flex flex-col gap-3 mb-4">
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold">{tr("Profitabilitätsvergleich (EBITDA-Marge)")}</h2>
              <p className="text-[12.5px] text-[var(--fs-ink-3)] mt-0.5">
                {tr("In % · Abgrenzungsunterschiede bei externen Quellen beachten")}
              </p>
            </div>
            <div
              className="grid grid-cols-3 items-stretch h-10 w-full p-1 rounded-xl bg-[var(--fs-surface-2)] border border-[var(--fs-line)] gap-0.5 text-[12px] text-[var(--fs-ink-2)]"
              onMouseLeave={marginFocus.clearHover}
            >
              {(
                [
                  { key: 'demo', label: tr('Modell'), colorVar: 'var(--fs-lavender)' },
                  { key: 'ext', label: tr('Extern'), colorVar: 'var(--fs-chart-up)' },
                  { key: 'neg', label: tr('Negativ'), colorVar: 'var(--fs-chart-down)' },
                ] as const
              ).map((leg) => {
                const isActive = marginFocus.isActive(leg.key);
                const isPinned = marginFocus.isPinned(leg.key);
                const isDimmed = marginFocus.isDimmed(leg.key);
                return (
                  <button
                    key={leg.key}
                    type="button"
                    aria-pressed={isPinned}
                    title={isPinned ? tr('Auswahl lösen', 'Clear selection') : tr('Klicken zum Fixieren', 'Click to pin')}
                    onClick={() => marginFocus.toggle(leg.key)}
                    onMouseEnter={() => marginFocus.setHovered(leg.key)}
                    onMouseLeave={marginFocus.clearHover}
                    onFocus={() => marginFocus.setHovered(leg.key)}
                    onBlur={marginFocus.clearHover}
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
                    <span className="truncate">{leg.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={marginRows} margin={{ top: 10, right: 14, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--fs-chart-grid)" vertical={false} />
                <XAxis
                  dataKey="company"
                  tick={{ fill: 'var(--fs-ink-2)', fontSize: 11.5 }}
                  axisLine={{ stroke: 'var(--fs-chart-grid)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'var(--fs-ink-3)', fontSize: 11.5 }}
                  axisLine={false}
                  tickLine={false}
                  width={50}
                  tickFormatter={(v) => `${fmt(Number(v), 0)}${pctUnit()}`}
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
                  formatter={(v: unknown) => [pct(Number(v)), tr('EBITDA-Marge')]}
                />
                <Bar
                  dataKey="ebitdaMarginPct"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={44}
                  onMouseLeave={marginFocus.clearHover}
                >
                  {marginRows.map((entry, idx) => {
                    const kind =
                      (entry.ebitdaMarginPct ?? 0) < 0
                        ? 'neg'
                        : entry.isDemo
                        ? 'demo'
                        : 'ext';
                    const isMatch = !marginFocus.isDimmed(kind);
                    const isHighlighted = marginFocus.isActive(kind);
                    return (
                      <Cell
                        key={idx}
                        fill={
                          kind === 'neg'
                            ? 'var(--fs-chart-down)'
                            : kind === 'demo'
                            ? 'var(--fs-lavender)'
                            : 'var(--fs-chart-up)'
                        }
                        fillOpacity={isMatch ? 1 : 0.2}
                        onClick={() => marginFocus.toggle(kind)}
                        onMouseEnter={() => marginFocus.setHovered(kind)}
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
      </div>

      {/* Add verified competitor entry + table */}
      <section className="bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-[16px] font-semibold">{tr("Wettbewerber-Matrix erweitern")}</h2>
          <p className="text-[12.5px] text-[var(--fs-ink-3)] mt-0.5">
            {tr("Fügen Sie verifizierte Marktdaten hinzu. Leere Felder bleiben ausdrücklich „Nicht verfügbar“.")}
          </p>
        </div>

        <form onSubmit={addBenchmark} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <input
            type="text"
            value={newCompany}
            onChange={(e) => setNewCompany(e.target.value)}
            placeholder={tr("Unternehmen *")}
            className="rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)] px-3 py-2 text-[13px] text-[var(--fs-ink)]"
          />
          <input
            type="text"
            value={newRevenue}
            onChange={(e) => setNewRevenue(e.target.value)}
            placeholder={tr("Umsatz (Mio. €)")}
            className="rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)] px-3 py-2 text-[13px] text-[var(--fs-ink)] font-mono-num"
          />
          <input
            type="text"
            value={newMargin}
            onChange={(e) => setNewMargin(e.target.value)}
            placeholder={tr("EBITDA-Marge (%)")}
            className="rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)] px-3 py-2 text-[13px] text-[var(--fs-ink)] font-mono-num"
          />
          <input
            type="text"
            value={newGrowth}
            onChange={(e) => setNewGrowth(e.target.value)}
            placeholder={tr("Wachstum (%)")}
            className="rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)] px-3 py-2 text-[13px] text-[var(--fs-ink)] font-mono-num"
          />
          <input
            type="text"
            value={newSource}
            onChange={(e) => setNewSource(e.target.value)}
            placeholder={tr("Quelle / Geschäftsjahr")}
            className="rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)] px-3 py-2 text-[13px] text-[var(--fs-ink)]"
          />
          <button
            type="submit"
            disabled={!newCompany.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--fs-accent)] text-white dark:text-[#070d1c] px-4 py-2 text-[13px] font-medium hover:opacity-90 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{tr("Ergänzen")}</span>
          </button>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-[13px] border-collapse whitespace-nowrap">
            <thead>
              <tr className="bg-[var(--fs-surface-2)] border-b border-[var(--fs-line)]">
                <th className="px-3.5 py-2.5 text-left font-semibold text-[var(--fs-ink-3)]">{tr("Unternehmen")}</th>
                <th className="px-3.5 py-2.5 text-right font-semibold text-[var(--fs-ink-3)]">{tr("Umsatz")}</th>
                <th className="px-3.5 py-2.5 text-right font-semibold text-[var(--fs-ink-3)]">{tr("EBITDA-Marge")}</th>
                <th className="px-3.5 py-2.5 text-right font-semibold text-[var(--fs-ink-3)]">{tr("Wachstum")}</th>
                <th className="px-3.5 py-2.5 text-left font-semibold text-[var(--fs-ink-3)]">{tr("Quelle")}</th>
                <th className="px-3.5 py-2.5 text-right font-semibold text-[var(--fs-ink-3)]">{tr("Aktion")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b last:border-b-0 border-[var(--fs-line)]">
                  <td className="px-3.5 py-2.5 font-medium text-[var(--fs-ink)]">{r.company}</td>
                  <td className="px-3.5 py-2.5 text-right font-mono-num text-[var(--fs-ink-2)]">
                    {r.revenueMio !== null ? (
                      <AnimatedNumber
                        value={r.revenueMio}
                        format={(n) => mioEur(n)}
                        duration={600}
                      />
                    ) : (
                      tr('Nicht verfügbar')
                    )}
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-mono-num text-[var(--fs-ink-2)]">
                    {r.ebitdaMarginPct !== null ? (
                      <AnimatedNumber value={r.ebitdaMarginPct} format={pct} duration={600} />
                    ) : (
                      tr('Nicht verfügbar')
                    )}
                  </td>
                  <td className="px-3.5 py-2.5 text-right font-mono-num text-[var(--fs-ink-2)]">
                    {r.growthPct !== null ? (
                      <AnimatedNumber
                        value={r.growthPct}
                        format={(n) => `${n > 0 ? '+' : ''}${fmt(n, 1)}${pctUnit()}`}
                        duration={600}
                      />
                    ) : (
                      tr('Nicht verfügbar')
                    )}
                  </td>
                  <td className="px-3.5 py-2.5 text-[var(--fs-ink-3)]">{r.sourceLabel}</td>
                  <td className="px-3.5 py-2.5 text-right">
                    {!r.isDemo ? (
                      <button
                        type="button"
                        onClick={() => setCustomRows((prev) => prev.filter((x) => x.id !== r.id))}
                        aria-label={tr("Eintrag löschen")}
                        className="p-1.5 rounded-md text-[var(--fs-ink-3)] hover:text-[var(--fs-neg)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <span className="text-[11.5px] text-[var(--fs-ink-3)]">Demo</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
