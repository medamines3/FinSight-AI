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
} from 'recharts';
import {
  Search,
  Upload,
  RotateCcw,
  Pencil,
  Check,
  ExternalLink,
  AlertCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import { AiLogo } from '@/components/AiLogo';
import { extractSources, type ResearchPayload } from '@/lib/markdown';
import { RichMessage } from '@/components/RichMessage';
import {
  fmt,
  pctUnit,
  mioEur,
} from '@/lib/finance';
import { AnimatedNumber } from '@/components/AnimatedNumber';
import { useChartFocus } from '@/hooks/useChartFocus';

export interface ResearchResultState {
  name: string;
  period: string;
  text: string;
  data: ResearchPayload | null;
  query: string;
  timestamp: string;
}

interface CompetitorEntry {
  id: string;
  name: string;
  revenue: string;
  ebitdaMargin: string;
  note: string;
}

interface ResearchPageProps {
  result: ResearchResultState | null;
  loading: boolean;
  error: string | null;
  onStartResearch: (query: string) => void;
  onOpenAssistantResearch: (query?: string) => void;
  onRenameResult: (name: string) => void;
}

const SUGGESTED_QUERIES = [
  {
    label: { de: 'Siemens AG · Industrie', en: 'Siemens AG · Industry' },
    prompt: {
      de: 'Analysiere die Siemens AG anhand der zwei neuesten Geschäftsberichte. Vergleiche Umsatz, Auftragseingang, operatives Ergebnis und Marge mit offiziellen Quellen.',
      en: 'Analyse Siemens AG based on its two latest annual reports. Compare revenue, order intake, operating profit and margin using official sources.',
    },
  },
  {
    label: { de: 'Allianz SE · Finanzen', en: 'Allianz SE · Finance' },
    prompt: {
      de: 'Vergleiche die letzten zwei Konzernabschlüsse der Allianz SE. Zeige Geschäftsvolumen, operatives Ergebnis, Jahresüberschuss und Solvency-II-Quote mit Quellenangaben.',
      en: 'Compare the last two consolidated financial statements of Allianz SE. Show total business volume, operating profit, net income and Solvency II ratio with official sources.',
    },
  },
  {
    label: { de: 'BMW Group · Automobil', en: 'BMW Group · Automotive' },
    prompt: {
      de: 'Vergleiche Umsatz und EBIT-Marge der BMW Group in den letzten zwei veröffentlichten Geschäftsjahren. Nenne die größten Einflussfaktoren.',
      en: 'Compare revenue and EBIT margin of the BMW Group over the last two published financial years. Name the biggest drivers.',
    },
  },
  {
    label: { de: 'Automobilzulieferer · Branche', en: 'Automotive suppliers · Sector' },
    prompt: {
      de: 'Welche Risiken nennt der VDA aktuell für deutsche Automobilzulieferer? Erkläre zwei mögliche Folgen für die Planung.',
      en: 'Which risks does the VDA currently name for German automotive suppliers? Explain two possible consequences for planning.',
    },
  },
] as const;

export function ResearchPage({
  result,
  loading,
  error,
  onStartResearch,
  onOpenAssistantResearch,
  onRenameResult,
}: ResearchPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [logoMap, setLogoMap] = useState<Record<string, string>>({});
  const [logoFailed, setLogoFailed] = useState(false);
  const [competitors, setCompetitors] = useState<CompetitorEntry[]>([]);
  const [compName, setCompName] = useState('');
  const [compRev, setCompRev] = useState('');
  const [compMargin, setCompMargin] = useState('');
  const [compNote, setCompNote] = useState('');
  const researchFocus = useChartFocus<'Aktuell' | 'Vorperiode'>();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const displayName = result?.name || tr('Unternehmensanalyse');
  const key = displayName.trim().toLowerCase();
  const isRealMadrid = /^real madrid(?: c\.?\s?f\.?)?$/i.test(displayName);
  const autoLogo =
    key in logoMap
      ? logoMap[key]
      : isRealMadrid
      ? 'https://upload.wikimedia.org/wikipedia/en/5/56/Real_Madrid_CF.svg'
      : '';

  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || 'FR';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    onStartResearch(q);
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
      setLogoFailed(false);
      setLogoMap((prev) => ({ ...prev, [key]: url }));
    } catch {
      URL.revokeObjectURL(url);
    }
  };

  const sources = result ? extractSources(result.text) : [];
  const kpiRows = result?.data?.rows ?? [];

  const handleAddCompetitor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!compName.trim()) return;
    setCompetitors((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        name: compName.trim(),
        revenue: compRev.trim(),
        ebitdaMargin: compMargin.trim(),
        note: compNote.trim(),
      },
    ]);
    setCompName('');
    setCompRev('');
    setCompMargin('');
    setCompNote('');
  };

  const parseOptionalNumber = (raw: string): number | null => {
    if (!raw.trim()) return null;
    const normalized = raw.replace(/\./g, '').replace(',', '.').replace(/[^0-9.-]/g, '');
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  };

  return (
    <div className="space-y-6 fs-view-enter">
      {/* Search Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[clamp(24px,2.5vw,32px)] font-bold leading-tight tracking-tight">
            {tr("Unternehmensanalyse")}
          </h1>
          <p className="text-[13.5px] leading-snug text-[var(--fs-ink-3)] mt-1">
            {tr("Unternehmensrecherche mit Quellenbelegen · Es werden ausschließlich belegte Angaben angezeigt")}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenAssistantResearch(searchQuery.trim() || undefined)}
          className="self-start lg:self-auto inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-[var(--fs-accent)] text-[var(--fs-surface)] text-[13px] font-medium hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
        >
          <AiLogo className="w-[18px] h-[18px]" />
          <span>{tr("Im KI-Assistent öffnen")}</span>
        </button>
      </div>

      {/* Search bar */}
      <section className="bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 space-y-4">
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--fs-ink-3)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr("Unternehmen, Konzernabschluss oder Branchenfrage eingeben …")}
              aria-label={tr("Unternehmen suchen")}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)] text-[13.5px] text-[var(--fs-ink)] placeholder:text-[var(--fs-ink-3)]"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !searchQuery.trim()}
            className="px-5 py-2.5 rounded-xl bg-[var(--fs-accent)] text-white dark:text-[#070d1c] text-[13.5px] font-medium hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {loading ? tr('Analyse läuft …') : tr('Recherche starten')}
          </button>
        </form>

        <div className="space-y-2">
          <div className="text-[12px] font-medium text-[var(--fs-ink-3)]">
            {tr("Schnellauswahl:")}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5 w-full">
            {SUGGESTED_QUERIES.map((sq) => {
              const label = tr(sq.label.de, sq.label.en);
              const prompt = tr(sq.prompt.de, sq.prompt.en);
              const [entity, sector] = label.split(' · ');
              return (
                <button
                  key={sq.label.de}
                  type="button"
                  onClick={() => {
                    setSearchQuery(prompt);
                    onStartResearch(prompt);
                  }}
                  className="group flex items-center justify-between gap-2 h-10 w-full px-3.5 rounded-xl border border-[var(--fs-line)] bg-[var(--fs-surface-2)] text-[12.5px] italic hover:border-[var(--fs-accent)]/60 hover:bg-[var(--fs-surface)] transition-all duration-200 cursor-pointer min-w-0"
                >
                  <span className="font-semibold text-[var(--fs-ink)] truncate">
                    {entity}
                  </span>
                  {sector && (
                    <span className="text-[11.5px] font-medium text-[var(--fs-ink-3)] group-hover:text-[var(--fs-accent)] transition-colors whitespace-nowrap shrink-0">
                      {sector}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {loading && (
          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-[var(--fs-accent-soft)] text-[var(--fs-accent)] text-[13px] font-medium">
            <span className="inline-flex items-center gap-1" aria-hidden="true">
              <span className="w-1.5 h-1.5 rounded-full bg-current fs-dot-1" />
              <span className="w-1.5 h-1.5 rounded-full bg-current fs-dot-2" />
              <span className="w-1.5 h-1.5 rounded-full bg-current fs-dot-3" />
            </span>
            <span>{tr("Analyse läuft …")}</span>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[var(--fs-neg-soft)] text-[var(--fs-neg)] text-[13px]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-medium">{error}</p>
              <p className="text-[12px] opacity-90">
                {tr("Es werden keine fiktiven historischen Kennzahlen ersetzt oder simuliert. Bitte prüfen Sie die Verbindung im KI-Assistenten.")}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Company Identity Card */}
      {result ? (
        <>
          <section className="bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-16 h-16 rounded-2xl border border-[var(--fs-line)] bg-[var(--fs-surface-2)] grid place-items-center overflow-hidden shrink-0">
                {autoLogo && !logoFailed ? (
                  <img
                    src={autoLogo}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setLogoFailed(true)}
                    className="w-12 h-12 object-contain"
                  />
                ) : (
                  <span className="font-display font-bold text-lg text-[var(--fs-accent)]">
                    {initials}
                  </span>
                )}
              </div>

              <div className="min-w-0">
                {editingTitle ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && draftTitle.trim()) {
                          onRenameResult(draftTitle.trim());
                          setEditingTitle(false);
                        }
                      }}
                      autoFocus
                      className="rounded-lg border border-[var(--fs-accent)] bg-[var(--fs-surface-2)] px-2.5 py-1 text-[16px] font-semibold text-[var(--fs-ink)]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (draftTitle.trim()) onRenameResult(draftTitle.trim());
                        setEditingTitle(false);
                      }}
                      className="p-1.5 rounded-lg bg-[var(--fs-accent)] text-white dark:text-[#070d1c] cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <h2 className="text-[20px] font-bold truncate">{displayName}</h2>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftTitle(displayName);
                        setEditingTitle(true);
                      }}
                      aria-label={tr("Titel ändern")}
                      className="p-1 rounded-md text-[var(--fs-ink-3)] hover:text-[var(--fs-ink)] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <div className="text-[12.5px] text-[var(--fs-ink-3)] mt-0.5">
                  {result.period || tr('Rechercheergebnis')} · {result.timestamp}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--fs-line)] text-[12.5px] font-medium text-[var(--fs-ink-2)] hover:text-[var(--fs-ink)] hover:border-[var(--fs-line-strong)] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Logo</span>
              </button>
              <button
                type="button"
                onClick={() => setLogoMap((prev) => ({ ...prev, [key]: '' }))}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--fs-line)] text-[12.5px] font-medium text-[var(--fs-ink-2)] hover:text-[var(--fs-ink)] hover:border-[var(--fs-line-strong)] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{tr("Initialen")}</span>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/webp,image/jpeg"
                className="hidden"
                onChange={handleLogoUpload}
              />
            </div>
          </section>

          {/* Structured KPI cards & Historical comparison chart */}
          {kpiRows.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {kpiRows.map((row, idx) => {
                  const hasBoth = row.current !== null && row.previous !== null && row.previous !== 0;
                  const deltaPct = hasBoth
                    ? (((row.current as number) - (row.previous as number)) / Math.abs(row.previous as number)) * 100
                    : null;
                  return (
                    <article
                      key={idx}
                      className="bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-4 space-y-2"
                    >
                      <div className="text-[12.5px] font-medium text-[var(--fs-ink-3)]">
                        {row.label}
                      </div>
                      <div className="font-display font-bold text-[21px] text-[var(--fs-ink)] tabular-nums">
                        {row.current !== null ? (
                          <AnimatedNumber
                            value={row.current}
                            format={(n) => `${fmt(n, 2)} ${row.unit}`}
                            duration={680}
                            delay={idx * 55}
                          />
                        ) : (
                          tr('Nicht verfügbar')
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[12px] text-[var(--fs-ink-3)] font-mono-num">
                        <span>
                          {tr("Vorperiode:")}{' '}
                          {row.previous !== null ? (
                            <AnimatedNumber
                              value={row.previous}
                              format={(n) => `${fmt(n, 2)} ${row.unit}`}
                              duration={640}
                              delay={idx * 55}
                            />
                          ) : (
                            tr('Nicht verfügbar')
                          )}
                        </span>
                        {deltaPct !== null && (
                          <AnimatedNumber
                            value={deltaPct}
                            format={(n) => `${n > 0 ? '+' : ''}${fmt(n, 1)}${pctUnit()}`}
                            duration={600}
                            delay={idx * 55 + 60}
                            className={deltaPct >= 0 ? 'text-[var(--fs-pos)]' : 'text-[var(--fs-neg)]'}
                          />
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              <article className="lg:col-span-5 bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 min-w-0">
                <div className="flex flex-col gap-3 mb-4">
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-semibold">{tr("Periodenvergleich")}</h3>
                    <p className="text-[12px] text-[var(--fs-ink-3)] mt-0.5">
                      {tr("Grafische Darstellung der extrahierten Kennzahlen")}
                    </p>
                  </div>
                  <div
                    className="grid grid-cols-2 items-stretch h-10 w-full p-1 rounded-xl bg-[var(--fs-surface-2)] border border-[var(--fs-line)] gap-0.5 text-[12px] text-[var(--fs-ink-2)]"
                    onMouseLeave={researchFocus.clearHover}
                  >
                    {(
                      [
                        { key: 'Aktuell', colorVar: 'var(--fs-chart-total)' },
                        { key: 'Vorperiode', colorVar: 'var(--fs-lavender)' },
                      ] as const
                    ).map((leg) => {
                      const isActive = researchFocus.isActive(leg.key);
                      const isPinned = researchFocus.isPinned(leg.key);
                      const isDimmed = researchFocus.isDimmed(leg.key);
                      return (
                        <button
                          key={leg.key}
                          type="button"
                          aria-pressed={isPinned}
                          title={isPinned ? tr('Auswahl lösen', 'Clear selection') : tr('Klicken zum Fixieren', 'Click to pin')}
                          onClick={() => researchFocus.toggle(leg.key)}
                          onMouseEnter={() => researchFocus.setHovered(leg.key)}
                          onMouseLeave={researchFocus.clearHover}
                          onFocus={() => researchFocus.setHovered(leg.key)}
                          onBlur={researchFocus.clearHover}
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
                <div className="h-[220px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={kpiRows.map((r) => ({
                        name: r.label,
                        Aktuell: r.current,
                        Vorperiode: r.previous,
                        unit: r.unit,
                      }))}
                      margin={{ top: 8, right: 8, left: 0, bottom: 4 }}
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
                      />
                      <Bar
                        dataKey="Aktuell"
                        name={tr("Aktuell")}
                        fill="var(--fs-chart-total)"
                        fillOpacity={researchFocus.isDimmed('Aktuell') ? 0.18 : 1}
                        radius={[4, 4, 0, 0]}
                        maxBarSize={32}
                        onClick={() => researchFocus.toggle('Aktuell')}
                        onMouseEnter={() => researchFocus.setHovered('Aktuell')}
                        onMouseLeave={researchFocus.clearHover}
                        style={{
                          transition: 'fill-opacity 220ms ease, filter 220ms ease',
                          filter: researchFocus.isActive('Aktuell') ? 'brightness(1.12) saturate(1.2)' : 'none',
                          cursor: 'pointer',
                        }}
                      />
                      <Bar
                        dataKey="Vorperiode"
                        name={tr("Vorperiode")}
                        fill="var(--fs-lavender)"
                        fillOpacity={researchFocus.isDimmed('Vorperiode') ? 0.16 : 0.8}
                        radius={[4, 4, 0, 0]}
                        maxBarSize={32}
                        onClick={() => researchFocus.toggle('Vorperiode')}
                        onMouseEnter={() => researchFocus.setHovered('Vorperiode')}
                        onMouseLeave={researchFocus.clearHover}
                        style={{
                          transition: 'fill-opacity 220ms ease, filter 220ms ease',
                          filter: researchFocus.isActive('Vorperiode') ? 'brightness(1.12) saturate(1.2)' : 'none',
                          cursor: 'pointer',
                        }}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </article>
            </div>
          )}

          {/* Report text + Sources */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <article className="lg:col-span-8 bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-6">
              <h3 className="text-[16px] font-semibold mb-4">{tr("Analysebericht")}</h3>
              <RichMessage text={result.text} showSourcesFooter={false} />
            </article>

            <article className="lg:col-span-4 bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 space-y-4">
              <div>
                <h3 className="text-[15px] font-semibold">{tr("Direkte Quellenverweise")}</h3>
                <p className="text-[12px] text-[var(--fs-ink-3)] mt-0.5">
                  {tr("Aus der Recherche extrahierte Originalquellen")}
                </p>
              </div>
              {sources.length > 0 ? (
                <div className="space-y-2">
                  {sources.map((src, idx) => (
                    <a
                      key={idx}
                      href={src}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-start gap-2 p-2.5 rounded-lg border border-[var(--fs-line)] hover:border-[var(--fs-accent)] text-[12.5px] text-[var(--fs-accent)] transition-colors break-all"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5 fs-ext-arrow transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      <span>{src}</span>
                    </a>
                  ))}
                </div>
              ) : (
                <p className="text-[13px] text-[var(--fs-ink-3)]">
                  {tr("In dieser Antwort wurden keine externen URL-Quellen zurückgegeben.")}
                </p>
              )}
            </article>
          </div>
        </>
      ) : (
        <section className="bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-[var(--fs-surface-2)] text-[var(--fs-ink-3)] grid place-items-center mx-auto">
            <Search className="w-5 h-5" />
          </div>
          <h2 className="text-[17px] font-semibold text-[var(--fs-ink)]">
            {tr("Noch keine Live-Recherche geladen")}
          </h2>
          <p className="text-[13.5px] text-[var(--fs-ink-3)] max-w-xl mx-auto leading-relaxed">
            {tr("Sobald eine Verbindung zum Analysedienst besteht, werden hier Unternehmenskennzahlen, Periodenvergleiche, Risikobewertungen und verifizierte Quellenverweise angezeigt. Es werden bewusst keine historischen Zahlen erfunden.")}
          </p>
        </section>
      )}

      {/* Competitor Comparison Workspace (user-entered verified data only) */}
      <section className="bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 space-y-4">
        <div>
          <h2 className="text-[16px] font-semibold">{tr("Wettbewerbsvergleich (Eigene oder belegte Werte)")}</h2>
          <p className="text-[12.5px] text-[var(--fs-ink-3)] mt-0.5">
            {tr("Tragen Sie verifizierte Vergleichszahlen ein. Leere Felder werden explizit als „Nicht verfügbar“ dargestellt (nicht als 0).")}
          </p>
        </div>

        <form onSubmit={handleAddCompetitor} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <input
            type="text"
            value={compName}
            onChange={(e) => setCompName(e.target.value)}
            placeholder={tr("Unternehmen *")}
            className="rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)] px-3 py-2 text-[13px] text-[var(--fs-ink)]"
          />
          <input
            type="text"
            value={compRev}
            onChange={(e) => setCompRev(e.target.value)}
            placeholder={tr("Umsatz (Mio. €)")}
            className="rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)] px-3 py-2 text-[13px] text-[var(--fs-ink)] font-mono-num"
          />
          <input
            type="text"
            value={compMargin}
            onChange={(e) => setCompMargin(e.target.value)}
            placeholder={tr("EBITDA-Marge (%)")}
            className="rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)] px-3 py-2 text-[13px] text-[var(--fs-ink)] font-mono-num"
          />
          <input
            type="text"
            value={compNote}
            onChange={(e) => setCompNote(e.target.value)}
            placeholder={tr("Quelle / Hinweis")}
            className="rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)] px-3 py-2 text-[13px] text-[var(--fs-ink)]"
          />
          <button
            type="submit"
            disabled={!compName.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--fs-accent)] text-white dark:text-[#070d1c] px-4 py-2 text-[13px] font-medium hover:opacity-90 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{tr("Hinzufügen")}</span>
          </button>
        </form>

        {competitors.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] border-collapse whitespace-nowrap">
              <thead>
                <tr className="bg-[var(--fs-surface-2)] border-b border-[var(--fs-line)]">
                  <th className="px-3.5 py-2.5 text-left font-semibold text-[var(--fs-ink-3)]">{tr("Unternehmen")}</th>
                  <th className="px-3.5 py-2.5 text-right font-semibold text-[var(--fs-ink-3)]">{tr("Umsatz (Mio. €)")}</th>
                  <th className="px-3.5 py-2.5 text-right font-semibold text-[var(--fs-ink-3)]">{tr("EBITDA-Marge (%)")}</th>
                  <th className="px-3.5 py-2.5 text-left font-semibold text-[var(--fs-ink-3)]">{tr("Quelle / Hinweis")}</th>
                  <th className="px-3.5 py-2.5 text-right font-semibold text-[var(--fs-ink-3)]">{tr("Aktion")}</th>
                </tr>
              </thead>
              <tbody>
                {competitors.map((c) => {
                  const revVal = parseOptionalNumber(c.revenue);
                  const marVal = parseOptionalNumber(c.ebitdaMargin);
                  return (
                    <tr key={c.id} className="border-b last:border-b-0 border-[var(--fs-line)]">
                      <td className="px-3.5 py-2.5 font-medium text-[var(--fs-ink)]">{c.name}</td>
                      <td className="px-3.5 py-2.5 text-right font-mono-num text-[var(--fs-ink-2)]">
                        {revVal !== null ? (
                          <AnimatedNumber
                            value={revVal}
                            format={(n) => mioEur(n)}
                            duration={580}
                          />
                        ) : (
                          tr('Nicht verfügbar')
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono-num text-[var(--fs-ink-2)]">
                        {marVal !== null ? (
                          <AnimatedNumber
                            value={marVal}
                            format={(n) => `${fmt(n, 2)}${pctUnit()}`}
                            duration={580}
                          />
                        ) : (
                          tr('Nicht verfügbar')
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-[var(--fs-ink-3)]">
                        {c.note || tr('Keine Quelle angegeben')}
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setCompetitors((prev) => prev.filter((x) => x.id !== c.id))}
                          aria-label={tr("Entfernen")}
                          className="p-1.5 rounded-md text-[var(--fs-ink-3)] hover:text-[var(--fs-neg)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
