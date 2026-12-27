import { tr } from '@/lib/i18n';
import React, { useRef, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  PieChart,
  Pie,
  ReferenceLine,
} from 'recharts';
import {
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  Upload,
  Check,
  Pencil, X,
  RotateCcw,
} from 'lucide-react';
import { AiLogo } from '@/components/AiLogo';
import {
  COST_NAMES,
  DEFAULT_RATES,
  SCENARIO_TITLES,
  buildCalculatedBrief,
  calc,
  calcPrior,
  calcYearProjection,
  computeWaterfallSteps,
  fmt,
  isCustomRates,
  money,
  moneyShort,
  pct,
  signedMoney,
  type BaseTuple,
  type RatesTuple,
  type ScenarioIndex,
  pctUnit,
  ppUnit,
  kEur,
  mioAxis,
} from '@/lib/finance';
import { ScenarioSwitch } from '@/components/ScenarioSwitch';
import { AssumptionSliders } from '@/components/AssumptionSliders';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { useChartFocus } from '@/hooks/useChartFocus';

export type FiscalYear = 2026 | 2027 | 2028;

interface DashboardPageProps {
  companyName: string;
  companyLogo: string | null;
  onCompanyNameChange: (name: string) => void;
  onCompanyLogoChange: (url: string | null) => void;
  selectedScenario: ScenarioIndex;
  onSelectScenario: (idx: ScenarioIndex) => void;
  rates: RatesTuple;
  onRateChange: (index: number, value: number) => void;
  onResetRates: () => void;
  fiscalYear: FiscalYear;
  onFiscalYearChange: (year: FiscalYear) => void;
  aiBrief: string | null;
  aiBriefLoading: boolean;
  aiBriefNote: string;
  onRequestAiBrief: () => void;
  baseValues: BaseTuple;
  onClearImport: () => void;
  importFileName: string | null;
}

const DONUT_COLORS = [
  'var(--fs-chart-total)',
  'var(--fs-chart-up)',
  '#e0a448',
  'var(--fs-lavender)',
];

export function DashboardPage({
  companyName,
  companyLogo,
  onCompanyNameChange,
  onCompanyLogoChange,
  selectedScenario,
  onSelectScenario,
  rates,
  onRateChange,
  onResetRates,
  fiscalYear,
  onFiscalYearChange,
  aiBrief,
  aiBriefLoading,
  aiBriefNote,
  onRequestAiBrief,
  baseValues,
  onClearImport, importFileName,
}: DashboardPageProps) {
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(companyName);
  const [logoError, setLogoError] = useState(false);
  const wfFocus = useChartFocus<'total' | 'up' | 'down'>();
  const compareFocus = useChartFocus<'Umsatz' | 'Aufwendungen' | 'EBITDA'>();
  const costFocus = useChartFocus<string>();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const empty = baseValues.every(v => v === 0);
  const custom = isCustomRates(rates, selectedScenario);
  const compareBase = calcPrior(baseValues);
  const activeResult = calcYearProjection(rates, fiscalYear, baseValues);
  const plan2027 = calc(rates, baseValues);
  const brief = buildCalculatedBrief(activeResult, compareBase);
  const { steps, dif } = computeWaterfallSteps(plan2027, baseValues);

  const initials = companyName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase() || 'FS';

  const commitName = () => {
    const trimmed = draftName.trim().slice(0, 72);
    if (trimmed) onCompanyNameChange(trimmed);
    else setDraftName(companyName);
    setEditingName(false);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2_000_000 || !['image/png', 'image/webp', 'image/jpeg'].includes(file.type)) {
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
      setLogoError(false);
      onCompanyLogoChange(url);
    } catch {
      URL.revokeObjectURL(url);
    }
  };

  // KPI cards
  const kpiItems = [
    { label: tr('Umsatz'), value: activeResult[0], prev: compareBase[0], isMargin: false, invert: false },
    { label: tr('Operative Aufwendungen'), value: activeResult[5], prev: compareBase[5], isMargin: false, invert: true },
    { label: 'EBITDA', value: activeResult[6], prev: compareBase[6], isMargin: false, invert: false, hero: true },
    { label: tr('EBITDA-Marge'), value: activeResult[7], prev: compareBase[7], isMargin: true, invert: false },
  ];

  // Revenue vs Cost comparison chart data across scenarios
  const scenarioCompareData = [
    { name: '2026', Umsatz: compareBase[0], Aufwendungen: compareBase[5], EBITDA: compareBase[6] },
    ...SCENARIO_TITLES.map((title, idx) => {
      const res = calcYearProjection(DEFAULT_RATES[idx], fiscalYear === 2026 ? 2027 : fiscalYear, baseValues);
      return { name: title, Umsatz: res[0], Aufwendungen: res[5], EBITDA: res[6] };
    }),
    ...(custom
      ? [{ name: tr('Angepasst'), Umsatz: activeResult[0], Aufwendungen: activeResult[5], EBITDA: activeResult[6] }]
      : []),
  ];

  // Donut data
  const costData = COST_NAMES.map((name, idx) => ({
    name,
    value: activeResult[idx + 1],
    share: activeResult[5] > 0 ? (activeResult[idx + 1] / activeResult[5]) * 100 : 0,
    color: DONUT_COLORS[idx],
  }));

  // Waterfall bar data using Recharts [min, max] range values
  const waterfallData = steps.map((s) => ({
    name: s.name,
    range: [s.range[0], s.range[1]] as [number, number],
    delta: s.delta,
    isTotal: s.isTotal,
    kind: s.kind,
    start: s.start,
    end: s.end,
  }));

  const maxAbsDiffIdx = dif.map(Math.abs).indexOf(Math.max(...dif.map(Math.abs)));
  const maxDriverName = [tr('Umsatz'), tr('Material'), tr('Personal'), tr('Energie'), tr('Sonstiges')][maxAbsDiffIdx];
  const ebitdaChange = plan2027[6] - compareBase[6];

  const wfDomain = (() => {
    const vals = steps.flatMap((s) => [0, s.start, s.end]);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const pad = Math.max(100_000, (max - min) * 0.16);
    return [min < 0 ? Math.floor((min - pad) / 100_000) * 100_000 : 0, Math.ceil((max + pad) / 100_000) * 100_000];
  })();

  return (
    <div className="space-y-6 fs-view-enter">
      {/* Header row: Company Identity + Fiscal Year + Scenario switch */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="relative group shrink-0">
            <div className="w-12 h-12 rounded-xl border border-[var(--fs-line)] bg-[var(--fs-surface)] grid place-items-center overflow-hidden">
              {companyLogo && !logoError ? (
                <img
                  src={companyLogo}
                  alt={companyName}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="w-9 h-9 object-contain"
                />
              ) : (
                <span className="font-display font-bold text-[15px] text-[var(--fs-accent)]">
                  {initials}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              title={tr("Unternehmenslogo hochladen")}
              aria-label={tr("Unternehmenslogo hochladen")}
              className="no-print absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[var(--fs-surface)] border border-[var(--fs-line-strong)] grid place-items-center text-[var(--fs-ink-2)] hover:text-[var(--fs-accent)] hover:border-[var(--fs-accent)] transition-colors cursor-pointer"
            >
              <Upload className="w-2.5 h-2.5" />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/webp,image/jpeg"
              className="hidden"
              onChange={handleLogoUpload}
            />
          </div>

          <div className="min-w-0">
            {editingName ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={draftName}
                  maxLength={72}
                  autoFocus
                  onChange={(e) => setDraftName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitName();
                    if (e.key === 'Escape') {
                      setDraftName(companyName);
                      setEditingName(false);
                    }
                  }}
                  className="font-display text-2xl font-bold bg-[var(--fs-surface)] border border-[var(--fs-accent)] rounded-lg px-2.5 py-0.5 text-[var(--fs-ink)] w-full max-w-md"
                />
                <button
                  type="button"
                  onClick={commitName}
                  aria-label={tr("Namen übernehmen")}
                  className="p-2 rounded-lg bg-[var(--fs-accent)] text-white dark:text-[#070d1c] cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="text-[clamp(24px,2.6vw,34px)] font-bold tracking-tight text-[var(--fs-ink)] truncate">
                  {companyName || tr('Finanzplanung')}
                </h1>
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(companyName);
                    setEditingName(true);
                  }}
                  title={tr("Unternehmensnamen bearbeiten")}
                  aria-label={tr("Unternehmensnamen bearbeiten")}
                  className="no-print p-1.5 rounded-lg text-[var(--fs-ink-3)] hover:text-[var(--fs-ink)] hover:bg-[var(--fs-surface-2)] transition-colors cursor-pointer shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                {companyLogo && (
                  <button
                    type="button"
                    onClick={() => onCompanyLogoChange(null)}
                    title={tr("Logo entfernen")}
                    aria-label={tr("Logo entfernen")}
                    className="no-print p-1.5 rounded-lg text-[var(--fs-ink-3)] hover:text-[var(--fs-neg)] hover:bg-[var(--fs-surface-2)] transition-colors cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[var(--fs-ink-3)] mt-0.5">
              <span>{tr("Finanzplanung")} {fiscalYear}</span>
              <span aria-hidden="true">·</span>
              {importFileName ? (
                <span className="inline-flex max-w-full items-center gap-1 text-[var(--fs-pos)] font-medium">
                  <span className="truncate" title={importFileName}>{tr("Importiert:")} {importFileName}</span>
                  <button type="button" onClick={onClearImport}
                    aria-label={tr("Import entfernen und Werte auf null setzen")}
                    title={tr("Import entfernen und Werte auf null setzen")}
                    className="grid place-items-center size-6 shrink-0 rounded-full border border-current/30 hover:bg-[var(--fs-accent-soft)] hover:text-[var(--fs-neg)] focus-visible:outline-2 cursor-pointer">
                    <X size={14} aria-hidden="true" />
                  </button>
                </span>
              ) : <span>{empty ? tr('Keine Daten') : tr('Demonstrationsdaten')}</span>}
            </div>
          </div>
        </div>

        <div className="no-print grid grid-cols-1 sm:grid-cols-2 xl:flex-1 xl:max-w-[680px] xl:ml-auto items-stretch gap-2.5 sm:gap-3 w-full shrink-0">
          <div
            role="group"
            aria-label={tr("Geschäftsjahr wählen")}
            className="grid grid-cols-3 items-stretch h-10 w-full p-1 rounded-xl bg-[var(--fs-surface-2)] border border-[var(--fs-line)] gap-0.5"
          >
            {([2026, 2027, 2028] as const).map((yr) => (
              <button
                key={yr}
                type="button"
                aria-pressed={fiscalYear === yr}
                onClick={() => onFiscalYearChange(yr)}
                className={[
                  'flex items-center justify-center h-full px-1.5 rounded-lg border text-[12.5px] font-medium font-mono-num whitespace-nowrap transition-all duration-200 cursor-pointer',
                  fiscalYear === yr
                    ? 'bg-[var(--fs-surface)] text-[var(--fs-ink)] border-[var(--fs-line-strong)] shadow-xs'
                    : 'border-transparent text-[var(--fs-ink-2)] hover:text-[var(--fs-ink)]',
                ].join(' ')}
              >
                {yr === 2028 ? '2028*' : yr}
              </button>
            ))}
          </div>

          <ScenarioSwitch
            selected={selectedScenario}
            onSelect={onSelectScenario}
            fullWidth
          />
        </div>
      </div>

      {/* Distinctive Executive Insight Banner (no thick left border) */}
      <section
        aria-labelledby="executive-insight-heading"
        className="fs-ai-card relative overflow-hidden rounded-2xl bg-[var(--fs-hero-bg)] text-[var(--fs-hero-ink)] px-6 py-6 md:px-8 md:py-7"
      >
        {/* Light travelling around the border */}
        <div aria-hidden="true" className="fs-ai-ring" />

        {/* Soft ambient drifting glow orbs */}
        <div
          aria-hidden="true"
          className={[
            'fs-orb-a pointer-events-none absolute -top-20 -right-12 h-64 w-64 rounded-full blur-3xl opacity-30',
            brief.direction === 'down' && fiscalYear !== 2026
              ? 'bg-[#e06a58]'
              : 'bg-[#2ec4a0]',
          ].join(' ')}
        />
        <div
          aria-hidden="true"
          className="fs-orb-b pointer-events-none absolute -bottom-24 right-1/4 h-56 w-56 rounded-full bg-[#6d5cd6] blur-3xl opacity-30"
        />

        {/* Animated flowing trajectory curves */}
        <svg
          aria-hidden="true"
          viewBox="0 0 600 180"
          preserveAspectRatio="none"
          className="pointer-events-none absolute right-0 top-0 h-full w-3/5 opacity-45"
          fill="none"
        >
          <g className="fs-contour-group" stroke="#8fa9ff" strokeWidth="0.9" opacity="0.5">
            <path d="M40 160 C 200 165, 310 -30, 620 20" />
            <path d="M60 168 C 220 172, 330 -18, 620 38" />
            <path d="M80 176 C 240 179, 350 -6, 620 56" />
            <path d="M100 184 C 260 186, 370 6, 620 74" />
            <path d="M120 192 C 280 193, 390 18, 620 92" />
            <path d="M140 200 C 300 200, 410 30, 620 110" />
          </g>
          <g className="fs-contour-group">
            <path
              d="M40 160 C 200 165, 310 -30, 620 20"
              stroke={brief.direction === 'down' && fiscalYear !== 2026 ? '#ff9c8a' : '#6ee7c8'}
              strokeWidth="1.8"
              className="fs-contour-tracer"
            />
            <path
              d="M80 176 C 240 179, 350 -6, 620 56"
              stroke="#a99cf7"
              strokeWidth="1.6"
              className="fs-contour-tracer-slow"
            />
            <path
              d="M120 192 C 280 193, 390 18, 620 92"
              stroke="#7f9cff"
              strokeWidth="1.4"
              className="fs-contour-tracer-delay"
            />
          </g>
        </svg>

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="max-w-3xl space-y-2">
            <div className="flex items-center gap-2 text-[12px] font-medium text-[var(--fs-hero-accent)]">
              <AiLogo variant="prism" className="w-4 h-4" />
              <span id="executive-insight-heading">
                {aiBrief ? tr('KI-Kurzfazit') : tr('Finanzfazit auf einen Blick')}
              </span>
              <span className="text-[var(--fs-hero-muted)]" aria-hidden="true">·</span>
              <span className="text-[var(--fs-hero-muted)] font-normal">
                {fiscalYear === 2026
                  ? tr('Basisjahr 2026')
                  : `${SCENARIO_TITLES[selectedScenario]}${custom ? ' (angepasst)' : ''}`}
              </span>
            </div>

            <p className="font-display text-[clamp(19px,2vw,26px)] font-semibold leading-snug tracking-[-0.02em] text-balance text-white">
              {empty ? tr('Importieren Sie eine Datei, um die Finanzplanung zu starten.') : aiBrief ? (
                aiBrief
              ) : fiscalYear === 2026 ? (
                <>
                  {tr("Im Basisjahr 2026 erwirtschaftet das Unternehmen ein EBITDA von")}{' '}
                  <AnimatedNumber
                    value={compareBase[6]}
                    format={money}
                    className="text-[#a99cf7] tabular-nums"
                    duration={700}
                  />{' '}
                  {tr("bei einer Marge von")}{' '}
                  <AnimatedNumber
                    value={compareBase[7]}
                    format={pct}
                    className="text-[#6ee7c8] tabular-nums"
                    duration={700}
                    delay={80}
                  />.
                </>
              ) : (
                <>
                  {brief.before}
                  <span className={brief.direction === 'down' ? 'text-[#ff9c8a]' : 'text-[#6ee7c8]'}>
                    {activeResult[6] - compareBase[6] !== 0 ? (
                      <AnimatedNumber
                        value={Math.abs(activeResult[6] - compareBase[6])}
                        format={money}
                        duration={650}
                      />
                    ) : (
                      brief.highlight
                    )}
                  </span>
                  {brief.after}
                </>
              )}
            </p>

            {aiBriefNote && (
              <p className="text-[12.5px] text-[var(--fs-hero-muted)]">{aiBriefNote}</p>
            )}
          </div>

          <button
            type="button"
            onClick={onRequestAiBrief}
            disabled={empty || aiBriefLoading}
            className="no-print group relative overflow-hidden self-start lg:self-center inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-medium whitespace-nowrap shrink-0 bg-white/10 hover:bg-white/18 border border-white/20 text-white transition-all duration-200 hover:-translate-y-0.5 cursor-pointer disabled:opacity-60 disabled:cursor-wait disabled:hover:translate-y-0"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/20 to-transparent"
            />
            <AiLogo variant="prism" className="relative w-4 h-4" />
            <span className="relative">
              {aiBriefLoading
                ? tr('Analyse läuft …')
                : aiBrief
                ? tr('KI-Kurzfazit aktualisiert')
                : tr('KI-Kurzfazit anfordern')}
            </span>
          </button>
        </div>
      </section>

      {fiscalYear === 2028 && (
        <p className="text-[12.5px] text-[var(--fs-ink-3)]">
          {tr("* Hinweis: Die Werte für 2028 sind eine fortgeschriebene Modellprojektion auf Basis der gewählten 2027-Raten und keine reale Prognose.")}
        </p>
      )}

      {/* KPI Grid */}
      <section aria-label={tr("Kennzahlenübersicht")} className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiItems.map((item, kpiIdx) => {
          const delta = item.value - item.prev;
          const pctDelta = item.isMargin ? delta : item.prev !== 0 ? (delta / item.prev) * 100 : 0;
          const effectiveGood = item.invert ? delta <= 0 : delta >= 0;
          const isNeutral = Math.abs(pctDelta) < 0.005;

          const DeltaIcon = isNeutral ? Minus : pctDelta > 0 ? ArrowUpRight : ArrowDownRight;
          const arrowAnimClass = isNeutral
            ? 'fs-arrow-flat'
            : pctDelta > 0
            ? 'fs-arrow-up'
            : 'fs-arrow-down';
          const badgeTone = item.hero
            ? isNeutral
              ? 'bg-white/10 text-[#cbd6f1]'
              : effectiveGood
              ? 'bg-[#6ee7c8]/15 text-[#6ee7c8]'
              : 'bg-[#ff9c8a]/15 text-[#ff9c8a]'
            : isNeutral
            ? 'bg-[var(--fs-surface-2)] text-[var(--fs-ink-3)]'
            : effectiveGood
            ? 'bg-[var(--fs-pos-soft)] text-[var(--fs-pos)]'
            : 'bg-[var(--fs-neg-soft)] text-[var(--fs-neg)]';

          return (
            <article
              key={item.label}
              className={[
                'fs-kpi group rounded-xl border p-5 transition-[border-color,transform] duration-200 hover:-translate-y-0.5',
                item.hero
                  ? 'bg-[#12234d] dark:bg-[#192f63] border-[#253f7d] text-white'
                  : 'bg-[var(--fs-surface)] border-[var(--fs-line)] hover:border-[var(--fs-line-strong)]',
              ].join(' ')}
            >
              <div
                className={[
                  'text-[13px] font-medium',
                  item.hero ? 'text-[#b7c8ee]' : 'text-[var(--fs-ink-2)]',
                ].join(' ')}
              >
                {item.label}
              </div>

              <div
                className={[
                  'font-display font-bold text-[clamp(22px,2vw,28px)] tracking-[-0.03em] tabular-nums mt-3 mb-3 leading-none whitespace-nowrap',
                  item.hero ? 'text-white' : 'text-[var(--fs-ink)]',
                ].join(' ')}
              >
                <AnimatedNumber
                  value={item.value}
                  format={item.isMargin ? pct : money}
                  duration={680}
                  delay={kpiIdx * 55}
                />
              </div>

              <div className="flex items-center gap-1.5 text-[12.5px] tabular-nums">
                <span
                  key={`${fiscalYear}-${selectedScenario}-${isNeutral ? 'flat' : pctDelta > 0 ? 'up' : 'down'}`}
                  className={[
                    'fs-trend-pop inline-flex items-center gap-1.5 font-semibold',
                    item.hero
                      ? isNeutral
                        ? 'text-[#cbd6f1]'
                        : effectiveGood
                        ? 'text-[#6ee7c8]'
                        : 'text-[#ff9c8a]'
                      : isNeutral
                      ? 'text-[var(--fs-ink-3)]'
                      : effectiveGood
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
                    value={pctDelta}
                    format={(n) =>
                      `${n > 0 ? '+' : ''}${fmt(n, item.isMargin ? 2 : 1)}${item.isMargin ? ppUnit() : pctUnit()}`
                    }
                    duration={600}
                    delay={kpiIdx * 55 + 60}
                  />
                </span>
                <span className={item.hero ? 'text-[#a3b7e3]' : 'text-[var(--fs-ink-3)]'}>
                  {tr("ggü. 2026")}
                </span>
              </div>
            </article>
          );
        })}
      </section>

      {/* Main row: Assumption sliders + EBITDA Waterfall */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-4 flex flex-col">
          <AssumptionSliders
            rates={rates}
            onChange={onRateChange}
            onReset={onResetRates}
          />
        </div>

        <article className="lg:col-span-8 bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 flex flex-col min-w-0">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-[var(--fs-ink)]">
                {tr("EBITDA-Brücke 2026 → 2027")}
              </h2>
              <p className="text-[12.5px] text-[var(--fs-ink-3)] mt-0.5">
                {tr("Einzelbeiträge der Ergebnispositionen in €")}
              </p>
            </div>
            <div
              className="grid grid-cols-3 items-stretch h-10 w-full md:w-[320px] p-1 rounded-xl bg-[var(--fs-surface-2)] border border-[var(--fs-line)] gap-0.5 text-[12px] text-[var(--fs-ink-2)] shrink-0"
              onMouseLeave={wfFocus.clearHover}
            >
              {(
                [
                  { kind: 'total', label: 'EBITDA', colorVar: 'var(--fs-chart-total)' },
                  { kind: 'up', label: tr('Zuwachs'), colorVar: 'var(--fs-chart-up)' },
                  { kind: 'down', label: tr('Rückgang'), colorVar: 'var(--fs-chart-down)' },
                ] as const
              ).map((leg) => {
                const isActive = wfFocus.isActive(leg.kind);
                const isPinned = wfFocus.isPinned(leg.kind);
                const isDimmed = wfFocus.isDimmed(leg.kind);
                return (
                  <button
                    key={leg.kind}
                    type="button"
                    aria-pressed={isPinned}
                    title={isPinned ? tr('Auswahl lösen', 'Clear selection') : tr('Klicken zum Fixieren', 'Click to pin')}
                    onClick={() => wfFocus.toggle(leg.kind)}
                    onMouseEnter={() => wfFocus.setHovered(leg.kind)}
                    onMouseLeave={wfFocus.clearHover}
                    onFocus={() => wfFocus.setHovered(leg.kind)}
                    onBlur={wfFocus.clearHover}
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
                        isActive ? 'scale-115 shadow-sm' : '',
                      ].join(' ')}
                      style={{ backgroundColor: leg.colorVar }}
                    />
                    <span className="truncate">{leg.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-[280px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={waterfallData}
                margin={{ top: 14, right: 14, left: 6, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--fs-chart-grid)" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: 'var(--fs-ink-2)', fontSize: 12 }}
                  axisLine={{ stroke: 'var(--fs-chart-grid)' }}
                  tickLine={false}
                />
                <YAxis
                  domain={wfDomain}
                  tick={{ fill: 'var(--fs-ink-3)', fontSize: 11.5 }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                  tickFormatter={(val) => kEur(Number(val) / 1000)}
                />
                <ReferenceLine y={0} stroke="var(--fs-chart-axis)" strokeWidth={1} />
                <Tooltip
                  cursor={{ fill: 'var(--fs-surface-2)', opacity: 0.45 }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload as (typeof waterfallData)[number];
                    return (
                      <div className="rounded-xl border border-[var(--fs-line-strong)] bg-[var(--fs-surface)] px-3.5 py-2.5 text-[12.5px] shadow-lg">
                        <div className="font-display font-semibold text-[var(--fs-ink)] mb-1">
                          {row.name}
                        </div>
                        <div className="font-mono-num text-[var(--fs-ink-2)]">
                          {row.isTotal
                            ? `EBITDA: ${money(row.delta)}`
                            : `${tr('Beitrag')}: ${signedMoney(row.delta)}`}
                        </div>
                        {!row.isTotal && (
                          <div className="font-mono-num text-[11.5px] text-[var(--fs-ink-3)] mt-0.5">
                            {tr("Zwischenstand:")} {money(row.end)}
                          </div>
                        )}
                      </div>
                    );
                  }}
                />
                <Bar dataKey="range" radius={[5, 5, 5, 5]} maxBarSize={54} onMouseLeave={wfFocus.clearHover}>
                  {waterfallData.map((entry, idx) => {
                    const wfKind =
                      entry.kind === 'total' || entry.kind === 'up' || entry.kind === 'down'
                        ? entry.kind
                        : null;
                    const isMatch = wfKind === null ? wfFocus.active === null : !wfFocus.isDimmed(wfKind);
                    const isHighlighted = wfKind !== null && wfFocus.isActive(wfKind);
                    const fillColor =
                      entry.kind === 'total'
                        ? 'var(--fs-chart-total)'
                        : entry.kind === 'up'
                        ? 'var(--fs-chart-up)'
                        : entry.kind === 'down'
                        ? 'var(--fs-chart-down)'
                        : 'var(--fs-ink-3)';
                    return (
                      <Cell
                        key={idx}
                        fill={fillColor}
                        fillOpacity={isMatch ? 1 : 0.2}
                        onMouseEnter={() => wfKind && wfFocus.setHovered(wfKind)}
                        onClick={() => wfKind && wfFocus.toggle(wfKind)}
                        style={{
                          transition: 'fill-opacity 220ms ease, filter 220ms ease',
                          filter: isHighlighted ? 'brightness(1.12) saturate(1.2) drop-shadow(0 4px 10px rgba(39,72,184,0.28))' : 'none',
                          cursor: wfKind ? 'pointer' : 'default',
                        }}
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 pt-3 border-t border-[var(--fs-line)] text-[13px] text-[var(--fs-ink-2)] flex flex-wrap items-center justify-between gap-2">
            <span>
              {tr("Veränderung gegenüber 2026:")}{' '}
              <strong
                className={[
                  'font-mono-num font-semibold',
                  ebitdaChange >= 0 ? 'text-[var(--fs-pos)]' : 'text-[var(--fs-neg)]',
                ].join(' ')}
              >
                <AnimatedNumber value={ebitdaChange} format={signedMoney} duration={650} />
              </strong>
            </span>
            <span className="text-[var(--fs-ink-3)]">
              {dif[maxAbsDiffIdx] !== 0 ? (
                <>
                  {tr("Größter Einzeltreiber:")} {maxDriverName} (
                  <AnimatedNumber value={dif[maxAbsDiffIdx]} format={signedMoney} duration={650} />)
                </>
              ) : (
                tr('Alle Positionen unverändert')
              )}
            </span>
          </div>
        </article>
      </div>

      {/* Bottom row: Revenue & Cost Comparison + Cost Distribution Donut */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <article className="lg:col-span-7 bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 min-w-0">
          <div className="flex flex-col gap-3 mb-4">
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-[var(--fs-ink)]">
                {tr("Umsatz- und Kostenvergleich")}
              </h2>
              <p className="text-[12.5px] text-[var(--fs-ink-3)] mt-0.5">
                {tr("Vergleich zwischen Basisjahr 2026 und den Szenarien (")}{fiscalYear === 2026 ? 2027 : fiscalYear})
              </p>
            </div>
            <div
              className="grid grid-cols-2 sm:grid-cols-3 items-stretch sm:h-10 w-full p-1.5 sm:p-1 rounded-xl bg-[var(--fs-surface-2)] border border-[var(--fs-line)] gap-1 sm:gap-0.5 text-[12.5px] sm:text-[12px] text-[var(--fs-ink-2)]"
              onMouseLeave={compareFocus.clearHover}
            >
              {(
                [
                  { key: 'Umsatz', colorVar: 'var(--fs-chart-total)' },
                  { key: 'Aufwendungen', colorVar: 'var(--fs-lavender)' },
                  { key: 'EBITDA', colorVar: 'var(--fs-chart-up)' },
                ] as const
              ).map((item) => {
                const isActive = compareFocus.isActive(item.key);
                const isPinned = compareFocus.isPinned(item.key);
                const isDimmed = compareFocus.isDimmed(item.key);
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={isPinned}
                    title={isPinned ? tr('Auswahl lösen', 'Clear selection') : tr('Klicken zum Fixieren', 'Click to pin')}
                    onClick={() => compareFocus.toggle(item.key)}
                    onMouseEnter={() => compareFocus.setHovered(item.key)}
                    onMouseLeave={compareFocus.clearHover}
                    onFocus={() => compareFocus.setHovered(item.key)}
                    onBlur={compareFocus.clearHover}
                    className={[
                      'inline-flex items-center justify-center gap-1.5 min-h-9 sm:h-full px-2.5 rounded-lg whitespace-nowrap cursor-pointer transition-all duration-200 last:col-span-2 sm:last:col-span-1',
                      isPinned
                        ? 'bg-[var(--fs-surface)] text-[var(--fs-ink)] font-semibold ring-1 ring-[var(--fs-accent)]/65 shadow-sm'
                        : isActive
                        ? 'bg-[var(--fs-surface)]/90 text-[var(--fs-ink)] font-semibold shadow-sm'
                        : isDimmed
                        ? 'opacity-40 hover:opacity-75'
                        : 'text-[var(--fs-ink)]/85 font-medium hover:bg-[var(--fs-surface)]/65 hover:text-[var(--fs-ink)]',
                    ].join(' ')}
                  >
                    <span
                      className={[
                        'w-2.5 h-2.5 rounded-[3px] shrink-0 transition-transform duration-200',
                        isActive ? 'scale-115 shadow-sm' : '',
                      ].join(' ')}
                      style={{ backgroundColor: item.colorVar }}
                    />
                    <span>{tr(item.key)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={scenarioCompareData} margin={{ top: 10, right: 12, left: 0, bottom: 4 }}>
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
                  width={62}
                  tickFormatter={(v) => mioAxis(Number(v) / 1_000_000)}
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
                  formatter={(value: unknown, name: unknown) => [money(Number(value)), String(name)]}
                />
                {(['Umsatz', 'Aufwendungen', 'EBITDA'] as const).map((seriesKey) => {
                  const colorVar =
                    seriesKey === 'Umsatz'
                      ? 'var(--fs-chart-total)'
                      : seriesKey === 'Aufwendungen'
                      ? 'var(--fs-lavender)'
                      : 'var(--fs-chart-up)';
                  const isMatch = !compareFocus.isDimmed(seriesKey);
                  const isHighlighted = compareFocus.isActive(seriesKey);
                  return (
                    <Bar
                      key={seriesKey}
                      dataKey={seriesKey}
                      name={tr(seriesKey)}
                      fill={colorVar}
                      fillOpacity={isMatch ? 1 : 0.18}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={28}
                      onClick={() => compareFocus.toggle(seriesKey)}
                      onMouseEnter={() => compareFocus.setHovered(seriesKey)}
                      onMouseLeave={compareFocus.clearHover}
                      style={{
                        transition: 'fill-opacity 220ms ease, filter 220ms ease',
                        filter: isHighlighted ? 'brightness(1.12) saturate(1.2)' : 'none',
                        cursor: 'pointer',
                      }}
                    />
                  );
                })}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="lg:col-span-5 bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 flex flex-col min-w-0">
          <div className="mb-3">
            <h2 className="text-[16px] font-semibold text-[var(--fs-ink)]">
              {tr("Kostenverteilung")}
            </h2>
            <p className="text-[12.5px] text-[var(--fs-ink-3)] mt-0.5">
              {tr("Anteil an den operativen Aufwendungen (")}{fiscalYear})
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5 flex-1">
            <div className="relative w-[178px] h-[178px] shrink-0 [&_svg]:overflow-visible">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={costData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={58}
                    outerRadius={80}
                    paddingAngle={2}
                    stroke="none"
                    onMouseLeave={costFocus.clearHover}
                  >
                    {costData.map((entry, idx) => {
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
                            transform: isHighlighted ? 'scale(1.07)' : 'scale(1)',
                            transition: 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1), fill-opacity 220ms ease, filter 220ms ease',
                            filter: isHighlighted ? 'brightness(1.12) saturate(1.22)' : 'none',
                            cursor: 'pointer',
                          }}
                        />
                      );
                    })}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              {(() => {
                const focused = costFocus.active
                  ? costData.find((c) => c.name === costFocus.active) ?? null
                  : null;
                return (
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3 transition-all duration-200">
                    {focused ? (
                      <>
                        <span
                          className="inline-flex items-center gap-1.5 text-[11px] font-semibold truncate max-w-[100px]"
                          style={{ color: focused.color }}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: focused.color }}
                          />
                          {focused.name}
                        </span>
                        <span className="font-display font-bold text-[13.5px] leading-tight text-[var(--fs-ink)] tabular-nums mt-0.5 whitespace-nowrap">
                          {money(focused.value)}
                        </span>
                        <span className="text-[10.5px] font-mono-num text-[var(--fs-ink-3)] mt-0.5">
                          {pct(focused.share, 1)}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-[11px] text-[var(--fs-ink-3)]">{tr("Gesamt")}</span>
                        <AnimatedNumber
                          value={activeResult[5]}
                          format={moneyShort}
                          duration={680}
                          className="font-display font-bold text-[15px] text-[var(--fs-ink)] tabular-nums"
                        />
                      </>
                    )}
                  </div>
                );
              })()}
            </div>

            <div
              className="w-full space-y-2"
              onMouseLeave={costFocus.clearHover}
            >
              {costData.map((entry, idx) => {
                const isActive = costFocus.isActive(entry.name);
                const isPinned = costFocus.isPinned(entry.name);
                const isDimmed = costFocus.isDimmed(entry.name);
                return (
                  <div
                    key={entry.name}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isPinned}
                    title={isPinned ? tr('Auswahl lösen', 'Clear selection') : tr('Klicken zum Fixieren', 'Click to pin')}
                    onClick={() => costFocus.toggle(entry.name)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        costFocus.toggle(entry.name);
                      }
                    }}
                    onMouseEnter={() => costFocus.setHovered(entry.name)}
                    onMouseLeave={costFocus.clearHover}
                    onFocus={() => costFocus.setHovered(entry.name)}
                    onBlur={costFocus.clearHover}
                    className={[
                      'flex items-center justify-between gap-2 text-[13px] px-2.5 py-1.5 -mx-2.5 rounded-lg cursor-pointer transition-all duration-200',
                      isPinned
                        ? 'bg-[var(--fs-surface-2)] ring-1 ring-[var(--fs-accent)]/60 translate-x-0.5 shadow-sm'
                        : isActive
                        ? 'bg-[var(--fs-surface-2)] translate-x-0.5'
                        : isDimmed
                        ? 'opacity-40 hover:opacity-75'
                        : 'hover:bg-[var(--fs-surface-2)]/60',
                    ].join(' ')}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={[
                          'w-2.5 h-2.5 rounded-full shrink-0 transition-transform duration-200',
                          isActive ? 'scale-125' : '',
                        ].join(' ')}
                        style={{ backgroundColor: entry.color }}
                      />
                      <span className="text-[var(--fs-ink)] truncate font-medium">{entry.name}</span>
                    </div>
                    <div className="text-right font-mono-num shrink-0">
                      <AnimatedNumber
                        value={entry.share}
                        format={(n) => `${fmt(n, 1)}${pctUnit()}`}
                        duration={620}
                        delay={idx * 45}
                        className="font-semibold text-[var(--fs-ink)]"
                      />
                      <div className="text-[11px] text-[var(--fs-ink-3)]">
                        <AnimatedNumber
                          value={entry.value}
                          format={moneyShort}
                          duration={620}
                          delay={idx * 45}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
