import { tr } from '@/lib/i18n';
import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Send,
  Copy,
  Check,
  Trash2,
  Settings2,
  AlertCircle,
  RotateCcw,
  ShieldCheck,
  ArrowRight,
  LineChart,
  Search,
} from 'lucide-react';
import { AiLogo } from './AiLogo';
import type { ResearchPayload } from '@/lib/markdown';
import { RichMessage } from './RichMessage';
import type { BackendRuntime, ConnectionCredentials } from '@/lib/assistant';
import {
  BASE_2026,
  LINE_NAMES,
  SCENARIO_TITLES,
  calcYearProjection,
  calcPrior,
  isCustomRates,
  type BaseTuple,
  type RatesTuple,
  type ScenarioIndex,
} from '@/lib/finance';

export type AssistantMode = 'plan' | 'research';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
  structuredData?: ResearchPayload | null;
  timestamp: string;
}

interface AssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  mode: AssistantMode;
  onModeChange: (mode: AssistantMode) => void;
  fiscalYear: 2026|2027|2028;
  selectedScenario: ScenarioIndex;
  rates: RatesTuple;
  baseValues: BaseTuple;
  runtime: BackendRuntime;
  stored: boolean;
  creds: ConnectionCredentials;
  onCredsChange: (next: ConnectionCredentials) => void;
  messages: ChatMessage[];
  busy: boolean;
  statusMessage: string;
  draft: string;
  onDraftChange: (text: string) => void;
  onSend: (text: string) => void;
  onNewChat: () => void;
  onForgetCredentials: () => void;
  onOpenResearchPage?: () => void;
  hasResearchResult?: boolean;
}

const PLAN_CHIPS = [
  {
    label: 'EBITDA erklären',
    text: 'Welche zwei Positionen erklären die EBITDA-Veränderung? Nenne die Beträge und fasse dich kurz.',
  },
  {
    label: 'Kostenrisiken prüfen',
    text: 'Welche Kostenrisiken sind hier am größten? Nenne zwei konkrete Maßnahmen.',
  },
  {
    label: 'Zielmarge 20 %',
    text: 'Wie viel Umsatz wäre bei konstanten Plankosten für eine EBITDA-Marge von 20 % notwendig?',
  },
] as const;

const RESEARCH_CHIPS: ReadonlyArray<{
  label: { de: string; en: string };
  text: { de: string; en: string };
}> = [
  {
    label: { de: 'SAP SE · Technologie', en: 'SAP SE · Technology' },
    text: {
      de: 'Analysiere SAP SE anhand der zwei neuesten veröffentlichten Geschäftsberichte. Vergleiche Umsatz, Cloud-Wachstum, EBITDA und operative Marge mit direkten Originalquellen.',
      en: 'Analyse SAP SE based on its two latest published annual reports. Compare revenue, cloud growth, EBITDA, and operating margin using direct primary sources.',
    },
  },
  {
    label: { de: 'RWE AG · Energie', en: 'RWE AG · Energy' },
    text: {
      de: 'Vergleiche Umsatz, bereinigtes EBITDA und Investitionen der RWE AG in den letzten zwei Geschäftsjahren. Bewerte den Einfluss aktueller Strom- und Gaspreise.',
      en: 'Compare revenue, adjusted EBITDA, and capital expenditure of RWE AG over the last two fiscal years. Assess the impact of current power and gas prices.',
    },
  },
  {
    label: { de: 'Roche · Pharma', en: 'Roche · Pharma' },
    text: {
      de: 'Analysiere die Roche Holding anhand der letzten zwei Geschäftsjahre. Vergleiche Konzernumsatz, F&E-Quote, EBIT-Marge und Jahresüberschuss mit Quellenangaben.',
      en: 'Analyse Roche Holding over the last two fiscal years. Compare group revenue, R&D ratio, EBIT margin, and net income with verified source links.',
    },
  },
  {
    label: { de: 'LVMH · Konsumgüter', en: 'LVMH · Consumer' },
    text: {
      de: 'Vergleiche Umsatzwachstum, Bruttomarge und operatives Ergebnis von LVMH in den letzten zwei veröffentlichten Geschäftsjahren. Nenne zentrale Nachfrage- und Währungsrisiken.',
      en: 'Compare revenue growth, gross margin, and operating profit of LVMH across its two latest published fiscal years. Highlight key demand and FX risks.',
    },
  },
];

export function buildPlanPreview(
  selectedScenario: ScenarioIndex,
  rates: RatesTuple,
  question: string,
  baseValues: readonly number[] = BASE_2026, fiscalYear: 2026|2027|2028 = 2027,
): string {
  const active = calcYearProjection(rates, fiscalYear, baseValues);
  const prior = calcPrior(baseValues);
  const custom = isCustomRates(rates, selectedScenario);
  const name = `${SCENARIO_TITLES[selectedScenario]}${custom ? tr(' (angepasst)', ' (adjusted)') : ''}`;
  return [
    tr('Interne Szenarioplanung. Keine externen Unternehmensdaten annehmen.'),
    tr(
      `Szenario ${fiscalYear}: ${name}. Alle Werte in EUR, Kosten ohne Abschreibungen. Nutze diese Finanzwerte. Websuche nur auf ausdrücklichen Wunsch.`,
      `Scenario ${fiscalYear}: ${name}. All values in EUR, costs excluding depreciation. Use these financial values. Web search only on explicit request. Answer in English.`,
    ),
    tr(`Position | Referenz 2026 | ${fiscalYear}`, `Item | Reference 2026 | ${fiscalYear}`),
    ...[...LINE_NAMES, tr('Gesamtkosten'), 'EBITDA'].map((n, i) => `${n} | ${prior[i]} | ${active[i]}`),
    question.trim(),
  ].join('\n');
}

export function buildResearchPreview(question: string): string {
  return [
    tr('Financial Research. Recherchiere zur folgenden Frage. Nutze vorrangig aktuelle Originalquellen. Nenne direkte Links, Datum und bei PDFs die Seite. Unterscheide Konzern und Einzelabschluss sowie Ist-Werte und Prognosen. Verwende exakte Berechnungen. Erfinde keine fehlenden Angaben oder Quellen. Kennzeichne nicht verifizierte Aussagen. Antworte kompakt in der Sprache der Frage. Ergänze als letzte Zeile FINJSON {"name":"Name des Unternehmens oder Vergleichstitel","period":"Zeitraum vs. Vorperiode","rows":[["Kennzahl","Einheit",null,null]]}. Ersetze null nur durch belegte JSON-Zahlen (aktuell, Vorperiode), jeweils gleiche Einheit und Abgrenzung. Maximal sechs Kennzahlen. Bei mehreren Unternehmen oder fehlenden Kennzahlen rows leer lassen. Keine Codeblöcke.'),
    question.trim(),
  ].join('\n');
}

export function AssistantDrawer({
  open,
  onClose,
  mode,
  onModeChange, fiscalYear,
  selectedScenario,
  rates,
  baseValues,
  runtime,
  stored,
  creds,
  onCredsChange,
  messages,
  busy,
  statusMessage,
  draft,
  onDraftChange,
  onSend,
  onNewChat,
  onForgetCredentials,
  onOpenResearchPage,
  hasResearchResult,
}: AssistantDrawerProps) {
  const [showConfig, setShowConfig] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedPreview, setCopiedPreview] = useState(false);
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setClosing(false);
      return;
    }
    if (!rendered) return;
    setClosing(true);
    const timer = window.setTimeout(() => {
      setRendered(false);
      setClosing(false);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [open, rendered]);

  useEffect(() => {
    if (!open || (messages.length === 0 && !busy)) return;
    const el = messagesScrollRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [open, messages, busy]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!rendered) return null;

  const previewText =
    mode === 'research'
      ? buildResearchPreview(draft)
      : buildPlanPreview(selectedScenario, rates, draft, baseValues, fiscalYear);

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const handleCopyPreview = async () => {
    try {
      await navigator.clipboard.writeText(previewText);
      setCopiedPreview(true);
      setTimeout(() => setCopiedPreview(false), 1800);
    } catch {
      setShowPreview(true);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !draft.trim()) return;
    onSend(draft.trim());
  };

  const chips = mode === 'research' ? RESEARCH_CHIPS : PLAN_CHIPS;
  const hasAnswer = messages.some((m) => m.role === 'assistant');
  const currentStep = hasAnswer ? 3 : busy || messages.length > 0 ? 2 : 1;
  const steps = [
    tr('Frage wählen', 'Choose question'),
    tr('Analysieren', 'Analyse'),
    tr('Ergebnis', 'Result'),
  ];
  const isConnected = stored || (Boolean(creds.url.trim()) && Boolean(creds.user.trim()) && Boolean(creds.pw));

  return (
    <div
      className={[
        'no-print fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4',
        closing ? 'pointer-events-none' : '',
      ].join(' ')}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-assistant-title"
    >
      <div
        className={[
          'absolute inset-0 bg-[var(--fs-sidebar)]/65 backdrop-blur-[6px]',
          closing ? 'fs-backdrop-fade-out' : 'fs-backdrop-fade',
        ].join(' ')}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        className={[
          'relative z-10 flex w-full max-w-2xl h-[min(840px,92vh)] max-h-[92vh] flex-col overflow-hidden rounded-2xl border border-[var(--fs-line-strong)] bg-[var(--fs-surface)] shadow-[var(--fs-shadow-modal)]',
          closing ? 'fs-modal-exit' : 'fs-modal-spring',
        ].join(' ')}
      >
        {/* Hero Header matching ExcelImportModal */}
        <div className="relative shrink-0 overflow-hidden bg-[var(--fs-hero-bg)] px-4 sm:px-6 pt-5 pb-4 text-[var(--fs-hero-ink)]">
          <div aria-hidden="true" className="pointer-events-none absolute top-0 left-0 right-0 h-[1.5px] overflow-hidden">
            <div className="fs-sheen-bar h-full w-1/3 bg-linear-to-r from-transparent via-[var(--fs-hero-accent)] to-transparent" />
          </div>
          <div
            aria-hidden="true"
            className="fs-orb-a pointer-events-none absolute -top-16 -right-10 h-44 w-44 rounded-full bg-[var(--fs-chart-up)] opacity-25 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="fs-orb-b pointer-events-none absolute -bottom-20 left-1/3 h-40 w-40 rounded-full bg-[var(--fs-lavender)] opacity-25 blur-3xl"
          />

          <div className="relative flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--fs-hero-border)] bg-[var(--fs-hero-ink)]/10">
                <AiLogo variant="prism" className="h-[22px] w-[22px]" />
              </div>
              <div className="min-w-0">
                <h2 id="ai-assistant-title" className="font-display text-[17px] font-semibold tracking-[-0.01em] text-[var(--fs-hero-ink)]">
                  {tr('KI-Finanzassistent')}
                </h2>
                <p className="mt-0.5 flex items-start sm:items-center gap-1.5 text-[12px] leading-snug text-[var(--fs-hero-ink)]/85">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 mt-0.5 sm:mt-0 text-[var(--fs-hero-accent)]" />
                  <span>
                    {isConnected
                      ? tr('Verbindung aktiv · Keine Speicherung im Browser', 'Connection active · Not stored in browser')
                      : tr('Keine Speicherung im Browser · Nur auf Anfrage gesendet', 'Not stored in browser · Sent only on request')}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setShowConfig((v) => !v)}
                title={tr('Verbindung konfigurieren')}
                aria-label={tr('Verbindung konfigurieren')}
                className={[
                  'relative cursor-pointer rounded-lg p-2 transition-colors',
                  showConfig
                    ? 'bg-[var(--fs-hero-ink)]/15 text-[var(--fs-hero-accent)]'
                    : 'text-[var(--fs-hero-muted)] hover:bg-[var(--fs-hero-ink)]/10 hover:text-[var(--fs-hero-ink)]',
                ].join(' ')}
              >
                <Settings2 className="h-4 w-4" />
                {isConnected && (
                  <span
                    aria-hidden="true"
                    className="fs-pop-in absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[var(--fs-chart-up)] ring-2 ring-[var(--fs-hero-bg)]"
                  />
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label={tr('Schließen')}
                className="cursor-pointer rounded-lg p-2 text-[var(--fs-hero-muted)] transition-colors hover:bg-[var(--fs-hero-ink)]/10 hover:text-[var(--fs-hero-ink)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Steps */}
          <ol className="relative mt-4 flex items-center justify-between gap-1.5 sm:gap-2 text-[11.5px] sm:text-[12px]">
            {steps.map((label, i) => {
              const n = i + 1;
              const done = n < currentStep;
              const active = n === currentStep;
              return (
                <li
                  key={label}
                  className={[
                    'flex items-center gap-1.5 sm:gap-2 shrink-0',
                    n < steps.length ? 'sm:flex-1 sm:min-w-0' : '',
                  ].join(' ')}
                  aria-current={active ? 'step' : undefined}
                >
                  <span
                    className={[
                      'grid h-5 w-5 sm:h-5.5 sm:w-5.5 shrink-0 place-items-center rounded-full text-[10.5px] sm:text-[11px] font-semibold transition-colors duration-300',
                      done
                        ? 'bg-[var(--fs-chart-up)] text-[var(--fs-hero-bg)]'
                        : active
                          ? 'fs-step-active bg-[var(--fs-hero-accent)] text-[var(--fs-hero-bg)]'
                          : 'border border-[var(--fs-hero-border)] text-[var(--fs-hero-ink)]/70',
                    ].join(' ')}
                  >
                    {done ? <Check className="h-3 w-3" /> : n}
                  </span>
                  <span
                    className={[
                      'whitespace-nowrap transition-colors duration-300',
                      done || active ? 'font-medium text-[var(--fs-hero-ink)]' : 'text-[var(--fs-hero-ink)]/70',
                    ].join(' ')}
                  >
                    {label}
                  </span>
                  {n < steps.length && (
                    <span aria-hidden="true" className="relative mx-1 hidden h-px flex-1 overflow-hidden bg-[var(--fs-hero-border)] sm:block">
                      <span
                        className={[
                          'absolute inset-y-0 left-0 bg-[var(--fs-chart-up)] transition-[width] duration-500 ease-out',
                          done ? 'w-full' : 'w-0',
                        ].join(' ')}
                      />
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div
            ref={messagesScrollRef}
            className="fs-scroll min-h-0 flex-1 space-y-5 overflow-y-auto p-6"
          >
            {/* Mode Switch */}
            <div
              style={{ animationDelay: '60ms' }}
              className="fs-stagger space-y-2"
            >
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)]/70 p-1">
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={mode === 'plan'}
                  onClick={() => onModeChange('plan')}
                  className={[
                    'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-[12.5px] font-medium transition-all duration-200 disabled:opacity-60',
                    mode === 'plan'
                      ? 'fs-btn-lift bg-[var(--fs-accent)] text-[var(--fs-surface)]'
                      : 'text-[var(--fs-ink-2)] hover:bg-[var(--fs-surface)] hover:text-[var(--fs-ink)]',
                  ].join(' ')}
                >
                  <LineChart className="h-3.5 w-3.5" />
                  <span className="truncate">{tr('Dashboard-Analyse')}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  aria-pressed={mode === 'research'}
                  onClick={() => onModeChange('research')}
                  className={[
                    'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-[12.5px] font-medium transition-all duration-200 disabled:opacity-60',
                    mode === 'research'
                      ? 'fs-btn-lift bg-[var(--fs-accent)] text-[var(--fs-surface)]'
                      : 'text-[var(--fs-ink-2)] hover:bg-[var(--fs-surface)] hover:text-[var(--fs-ink)]',
                  ].join(' ')}
                >
                  <Search className="h-3.5 w-3.5" />
                  <span className="truncate">{tr('Unternehmensrecherche')}</span>
                </button>
              </div>

              {mode === 'research' && hasResearchResult && onOpenResearchPage && (
                <div className="flex items-center justify-end text-[12px]">
                  <button
                    type="button"
                    onClick={onOpenResearchPage}
                    className="inline-flex cursor-pointer items-center gap-1 font-medium text-[var(--fs-accent)] hover:underline"
                  >
                    <span>{tr('Ansicht öffnen')}</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>

            {/* Connection Config Drawer */}
            {showConfig && (
              <div className="fs-stagger space-y-3 rounded-xl border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)]/70 p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-[13.5px] font-semibold text-[var(--fs-ink)]">
                    {tr('Verbindung konfigurieren')}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowConfig(false)}
                    className="cursor-pointer text-[12px] text-[var(--fs-ink-3)] transition-colors hover:text-[var(--fs-ink)]"
                  >
                    {tr('Ausblenden')}
                  </button>
                </div>

                {stored ? (
                  <div className="space-y-3 text-[13px]">
                    <div className="flex items-center gap-2 rounded-xl border border-[var(--fs-pos)]/25 bg-[var(--fs-pos-soft)] p-3 text-[12.5px] font-medium text-[var(--fs-pos)]">
                      <Check className="h-4 w-4 shrink-0" />
                      <span>{tr('Gesicherter Zugang ist aktiv und bereit für Anfragen.')}</span>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onForgetCredentials}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--fs-neg)]/40 px-3 py-1.5 text-[12.5px] font-medium text-[var(--fs-neg)] transition-colors hover:bg-[var(--fs-neg-soft)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{tr('Gespeicherten Zugang löschen')}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 text-[12.5px]">
                    <p className="leading-relaxed text-[var(--fs-ink-3)]">
                      {tr('Geben Sie die HTTPS-Endpunktadresse sowie Benutzername und Passwort Ihres eigenen Analysedienstes ein. Zugangsdaten werden nicht im Browser gespeichert.')}
                    </p>
                    <div>
                      <label htmlFor="cfg-url" className="mb-1 block font-medium text-[var(--fs-ink-2)]">
                        {tr('Endpunkt-URL (HTTPS)')}
                      </label>
                      <input
                        id="cfg-url"
                        type="url"
                        autoComplete="off"
                        value={creds.url}
                        onChange={(e) => onCredsChange({ ...creds, url: e.target.value })}
                        placeholder="https://…/webhook/…/chat"
                        className="fs-field w-full rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)] px-3 py-2 font-mono-num text-[12.5px] text-[var(--fs-ink)]"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="cfg-user" className="mb-1 block font-medium text-[var(--fs-ink-2)]">
                          {tr('Benutzername')}
                        </label>
                        <input
                          id="cfg-user"
                          type="text"
                          autoComplete="off"
                          value={creds.user}
                          onChange={(e) => onCredsChange({ ...creds, user: e.target.value })}
                          className="fs-field w-full rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)] px-3 py-2 text-[12.5px] text-[var(--fs-ink)]"
                        />
                      </div>
                      <div>
                        <label htmlFor="cfg-pw" className="mb-1 block font-medium text-[var(--fs-ink-2)]">
                          {tr('Passwort')}
                        </label>
                        <input
                          id="cfg-pw"
                          type="password"
                          autoComplete="off"
                          value={creds.pw}
                          onChange={(e) => onCredsChange({ ...creds, pw: e.target.value })}
                          className="fs-field w-full rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)] px-3 py-2 text-[12.5px] text-[var(--fs-ink)]"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {runtime.mode === 'python' ? (
                        <label className="inline-flex cursor-pointer items-center gap-2 text-[var(--fs-ink-2)]">
                          <input
                            type="checkbox"
                            checked={creds.remember}
                            onChange={(e) => onCredsChange({ ...creds, remember: e.target.checked })}
                            className="rounded border-[var(--fs-line-strong)]"
                          />
                          <span>{tr('Nach erfolgreicher Anfrage sicher unter Windows speichern')}</span>
                        </label>
                      ) : (
                        <span className="text-[11.5px] text-[var(--fs-ink-3)]">
                          {tr('Sitzungsweit nur im Arbeitsspeicher gehalten')}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onCredsChange({ ...creds, url: '', user: '', pw: '' })}
                        className="cursor-pointer text-[12px] text-[var(--fs-ink-3)] transition-colors hover:text-[var(--fs-neg)]"
                      >
                        {tr('Felder leeren')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Messages or Staggered Suggestion Cards */}
            {messages.length === 0 ? (
              <div
                style={{ animationDelay: '110ms' }}
                className="fs-stagger space-y-3 rounded-xl border-2 border-dashed border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)]/40 p-5"
              >
                <div className="flex items-start gap-3">
                  <div className="fs-upload-float grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[var(--fs-accent-soft)]">
                    <AiLogo variant="prism" className="h-[22px] w-[22px]" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-[15.5px] font-semibold text-[var(--fs-ink)]">
                      {mode === 'research'
                        ? tr('Unternehmens- oder Marktrecherche starten')
                        : tr('Fragen zum aktuellen Szenario stellen')}
                    </h3>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-[var(--fs-ink-3)]">
                      {mode === 'research'
                        ? tr('Wählen Sie eine Beispielfrage oder geben Sie ein Unternehmen ein. Strukturierte Zahlen werden automatisch als Tabelle und Diagramm dargestellt.')
                        : tr('Wählen Sie eine Beispielfrage oder formulieren Sie unten eine eigene Analysefrage.', 'Choose a sample question or enter your own analysis question below.')}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
                  {chips.map((chip, idx) => {
                    const labelText = typeof chip.label === 'string' ? tr(chip.label) : tr(chip.label.de, chip.label.en);
                    const promptText = typeof chip.text === 'string' ? tr(chip.text) : tr(chip.text.de, chip.text.en);
                    const chipKey = typeof chip.label === 'string' ? chip.label : chip.label.de;
                    return (
                      <button
                        key={`${mode}-${chipKey}`}
                        type="button"
                        onClick={() => onDraftChange(promptText)}
                        style={{ animationDelay: `${150 + idx * 45}ms` }}
                        className="fs-stagger fs-btn-lift group flex flex-col cursor-pointer rounded-xl border border-[var(--fs-line-strong)] bg-[var(--fs-surface)] px-3.5 py-3 text-left transition-colors hover:border-[var(--fs-accent)]"
                      >
                        <div className="flex items-center justify-between gap-2 text-[13px] font-semibold text-[var(--fs-ink)] transition-colors group-hover:text-[var(--fs-accent)]">
                          <span className="truncate">{labelText}</span>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--fs-ink-3)] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[var(--fs-accent)]" />
                        </div>
                        <div className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-[var(--fs-ink-3)]">
                          {promptText}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={[
                      'space-y-2 rounded-xl border p-4',
                      msg.role === 'user'
                        ? 'fs-stagger ml-8 border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)]'
                        : msg.role === 'error'
                          ? 'fs-shake border-[var(--fs-neg)]/25 bg-[var(--fs-neg-soft)] text-[var(--fs-neg)]'
                          : 'fs-stagger mr-2 border-[var(--fs-pos)]/30 bg-[var(--fs-surface)]',
                    ].join(' ')}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11.5px] text-[var(--fs-ink-3)]">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[var(--fs-ink-2)]">
                        {msg.role === 'assistant' && (
                          <span className="fs-pop-in inline-flex h-4 w-4 items-center justify-center rounded-full bg-[var(--fs-pos-soft)] text-[var(--fs-pos)]">
                            <Check className="h-2.5 w-2.5" />
                          </span>
                        )}
                        {msg.role === 'user'
                          ? tr('Ihre Anfrage')
                          : msg.role === 'error'
                            ? tr('Hinweis')
                            : 'FinSight AI'}
                      </span>
                      <div className="flex items-center gap-2">
                        <span>{msg.timestamp}</span>
                        {msg.role === 'assistant' && (
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(msg.id, msg.text)}
                            className="inline-flex cursor-pointer items-center gap-1 text-[var(--fs-ink-3)] transition-colors hover:text-[var(--fs-accent)]"
                            title={tr('Antwort kopieren')}
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="h-3 w-3 text-[var(--fs-pos)]" />
                                <span className="text-[var(--fs-pos)]">{tr('Kopiert')}</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>{tr('Kopieren')}</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {msg.role === 'assistant' ? (
                      <RichMessage
                        text={msg.text}
                        structuredData={msg.structuredData}
                        compact={false}
                      />
                    ) : msg.role === 'error' ? (
                      <div className="flex items-start gap-2 text-[12.5px]">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <p className="leading-relaxed">{msg.text}</p>
                      </div>
                    ) : (
                      <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-[var(--fs-ink)]">
                        {msg.text}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {busy && (
              <div
                role="status"
                aria-live="polite"
                className="fs-stagger flex items-center gap-3 rounded-xl border border-[var(--fs-accent)]/30 bg-[var(--fs-accent-soft)]/50 p-4 text-[13px] text-[var(--fs-ink)]"
              >
                <span className="inline-flex items-center gap-1 text-[var(--fs-accent)]" aria-hidden="true">
                  <span className="h-1.5 w-1.5 rounded-full bg-current fs-dot-1" />
                  <span className="h-1.5 w-1.5 rounded-full bg-current fs-dot-2" />
                  <span className="h-1.5 w-1.5 rounded-full bg-current fs-dot-3" />
                </span>
                <span className="font-medium">{tr('Analyse läuft …')}</span>
              </div>
            )}

            {showPreview && (
              <div className="fs-stagger space-y-1.5 rounded-xl border border-[var(--fs-line)] bg-[var(--fs-surface-2)] p-4">
                <div className="flex items-center justify-between text-[12px] font-medium text-[var(--fs-ink-2)]">
                  <span>{tr('Vorschau der übertragenen Daten')}</span>
                  <button
                    type="button"
                    onClick={handleCopyPreview}
                    className="cursor-pointer text-[var(--fs-accent)] hover:underline"
                  >
                    {copiedPreview ? tr('Kopiert') : tr('Kopieren')}
                  </button>
                </div>
                <pre className="max-h-28 overflow-y-auto whitespace-pre-wrap break-words font-mono-num text-[11px] text-[var(--fs-ink-3)]">
                  {previewText}
                </pre>
              </div>
            )}

            {/* Composer Box styled like Excel's Live-Vorschau card */}
            <div
              style={{ animationDelay: '260ms' }}
              className="fs-stagger rounded-xl border border-[var(--fs-line)] bg-[var(--fs-surface-2)] p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 text-[11.5px] font-medium text-[var(--fs-ink-3)]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="relative grid h-2 w-2 shrink-0 place-items-center">
                    <span
                      className={[
                        'fs-live-ping absolute h-2 w-2 rounded-full',
                        busy ? 'bg-[var(--fs-accent)]' : isConnected ? 'bg-[var(--fs-pos)]' : 'bg-[var(--fs-warn)]',
                      ].join(' ')}
                    />
                    <span
                      className={[
                        'relative h-1.5 w-1.5 rounded-full',
                        busy ? 'bg-[var(--fs-accent)]' : isConnected ? 'bg-[var(--fs-pos)]' : 'bg-[var(--fs-warn)]',
                      ].join(' ')}
                    />
                  </span>
                  <span className="truncate">{statusMessage}</span>
                </div>
                <span className="shrink-0 font-mono-num text-[11px] text-[var(--fs-ink-3)]">
                  {draft.length}/1600
                </span>
              </div>

              <textarea
                rows={5}
                maxLength={1600}
                disabled={busy}
                value={draft}
                onChange={(e) => onDraftChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    if (!busy && draft.trim()) onSend(draft.trim());
                  }
                }}
                placeholder={
                  mode === 'research'
                    ? tr('Welches Unternehmen oder welche Wirtschaftsfrage möchten Sie analysieren?')
                    : tr('Frage zum ausgewählten Szenario eingeben …')
                }
                className="fs-field fs-scroll w-full min-h-[132px] max-h-[280px] resize-y rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface)] px-4 py-3 text-[14px] leading-relaxed text-[var(--fs-ink)] placeholder:text-[var(--fs-ink-3)] disabled:opacity-60"
              />
            </div>
          </div>

          {/* Footer Actions matching ExcelImportModal */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[var(--fs-line)] bg-[var(--fs-surface)] px-6 py-4">
            <div className="flex items-center gap-3 text-[12.5px]">
              <button
                type="button"
                onClick={() => setShowPreview((v) => !v)}
                className="cursor-pointer font-medium text-[var(--fs-ink-3)] transition-colors hover:text-[var(--fs-ink)]"
              >
                {showPreview ? tr('Vorschau schließen') : tr('Gesendete Daten prüfen')}
              </button>
              {messages.length > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onNewChat}
                  className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-[var(--fs-ink-3)] transition-colors hover:text-[var(--fs-neg)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{tr('Neuer Chat')}</span>
                </button>
              )}
            </div>

            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-xl border border-[var(--fs-line-strong)] px-4 py-2 text-[13px] font-medium text-[var(--fs-ink-2)] transition-colors hover:bg-[var(--fs-surface-2)] hover:text-[var(--fs-ink)]"
              >
                {tr('Abbrechen')}
              </button>
              <button
                type="submit"
                disabled={busy || !draft.trim()}
                className="fs-btn-lift group inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--fs-accent)] px-4 py-2 text-[13px] font-medium text-[var(--fs-surface)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{busy ? tr('Analyse läuft …') : tr('Analyse starten')}</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </button>
            </div>
          </div>
        </form>
      </aside>
    </div>
  );
}
