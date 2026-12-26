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
  Sparkles,
  RotateCcw,
} from 'lucide-react';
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

const RESEARCH_CHIPS = [
  {
    label: 'Real Madrid CF',
    text: 'Analysiere Real Madrid CF anhand der zwei neuesten veröffentlichten Konzernabschlüsse. Vergleiche Umsatz, EBITDA und Jahresüberschuss. Belege die Zahlen mit offiziellen Quellen.',
  },
  {
    label: 'FC Bayern München',
    text: 'Vergleiche die letzten zwei veröffentlichten Konzernabschlüsse des FC Bayern München. Zeige Umsatz, EBITDA, Jahresüberschuss und Eigenkapitalquote mit Rechenweg und PDF-Seiten.',
  },
  {
    label: 'BMW Group',
    text: 'Vergleiche Umsatz und EBIT-Marge der BMW Group in den letzten zwei veröffentlichten Geschäftsjahren. Nenne die größten Einflussfaktoren.',
  },
  {
    label: 'Branchenrisiken',
    text: 'Welche Risiken nennt der VDA aktuell für deutsche Automobilzulieferer? Erkläre zwei mögliche Folgen für die Planung.',
  },
] as const;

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
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);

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

  if (!open) return null;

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

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={tr("KI-Assistent")}
    >
      <div
        className="fs-backdrop-fade absolute inset-0 bg-slate-950/60 backdrop-blur-[6px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        className="fs-modal-spring relative z-10 w-full max-w-[960px] h-[min(820px,92vh)] max-h-[92vh] flex flex-col rounded-2xl bg-[var(--fs-surface)] border border-[var(--fs-line-strong)] shadow-[0_30px_90px_-20px_rgba(3,7,18,0.72)]"
      >
        {/* Decorative top sheen & ambient glow isolated inside rounded container */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl z-0">
          <div className="absolute top-0 left-0 right-0 h-[1.5px] overflow-hidden">
            <div className="fs-sheen-bar h-full w-1/3 bg-gradient-to-r from-transparent via-[var(--fs-lavender)] to-transparent" />
          </div>
          <div className="fs-orb-a absolute -top-24 -right-20 h-56 w-56 rounded-full bg-[var(--fs-accent)]/15 blur-3xl" />
          <div className="fs-orb-b absolute -bottom-24 -left-20 h-56 w-56 rounded-full bg-[var(--fs-lavender)]/12 blur-3xl" />
        </div>

        {/* Header */}
        <header className="relative z-10 flex items-center justify-between gap-3 px-5 h-16 border-b border-[var(--fs-line)] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Sparkles className="w-4 h-4 text-[var(--fs-lavender)] shrink-0 fs-sparkle-anim" />
            <h2 className="font-display font-semibold text-[16px] text-[var(--fs-ink)] truncate">
              {tr("KI-Finanzassistent")}
            </h2>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setShowConfig((v) => !v)}
              title={tr("Verbindung konfigurieren")}
              aria-label={tr("Verbindung konfigurieren")}
              className={[
                'p-2 rounded-lg transition-colors cursor-pointer',
                showConfig
                  ? 'bg-[var(--fs-accent-soft)] text-[var(--fs-accent)]'
                  : 'text-[var(--fs-ink-2)] hover:bg-[var(--fs-surface-2)] hover:text-[var(--fs-ink)]',
              ].join(' ')}
            >
              <Settings2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={tr("Schließen")}
              className="p-2 rounded-lg text-[var(--fs-ink-2)] hover:bg-[var(--fs-surface-2)] hover:text-[var(--fs-ink)] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Mode switch & context bar */}
        <div className="relative z-10 px-5 py-3 border-b border-[var(--fs-line)] space-y-2.5 shrink-0">
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[var(--fs-surface-2)] border border-[var(--fs-line)] gap-1">
            <button
              type="button"
              disabled={busy}
              aria-pressed={mode === 'plan'}
              onClick={() => onModeChange('plan')}
              className={[
                'py-1.5 px-3 rounded-lg text-[12.5px] font-medium transition-colors cursor-pointer disabled:opacity-60',
                mode === 'plan'
                  ? 'bg-[var(--fs-surface)] text-[var(--fs-ink)] border border-[var(--fs-line-strong)]'
                  : 'text-[var(--fs-ink-2)] hover:text-[var(--fs-ink)]',
              ].join(' ')}
            >
              {tr("Dashboard-Analyse")}
            </button>
            <button
              type="button"
              disabled={busy}
              aria-pressed={mode === 'research'}
              onClick={() => onModeChange('research')}
              className={[
                'py-1.5 px-3 rounded-lg text-[12.5px] font-medium transition-colors cursor-pointer disabled:opacity-60',
                mode === 'research'
                  ? 'bg-[var(--fs-surface)] text-[var(--fs-ink)] border border-[var(--fs-line-strong)]'
                  : 'text-[var(--fs-ink-2)] hover:text-[var(--fs-ink)]',
              ].join(' ')}
            >
              {tr("Unternehmensrecherche")}
            </button>
          </div>

          {mode === 'research' && hasResearchResult && onOpenResearchPage && (
            <div className="flex items-center justify-end text-[12px]">
              <button
                type="button"
                onClick={onOpenResearchPage}
                className="text-[var(--fs-accent)] font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {tr("Ansicht öffnen")}
              </button>
            </div>
          )}
        </div>

        {/* Discreet Connection Config Drawer */}
        {showConfig && (
          <div className="relative z-10 fs-msg-in px-5 py-4 border-b border-[var(--fs-line)] bg-[var(--fs-surface-2)]/80 backdrop-blur-sm space-y-3 shrink-0 max-h-[45vh] overflow-y-auto fs-scroll">
            <div className="flex items-center justify-between">
              <h3 className="text-[13.5px] font-semibold text-[var(--fs-ink)]">
                {tr("Verbindung konfigurieren")}
              </h3>
              <button
                type="button"
                onClick={() => setShowConfig(false)}
                className="text-[12px] text-[var(--fs-ink-3)] hover:text-[var(--fs-ink)] cursor-pointer"
              >
                {tr("Ausblenden")}
              </button>
            </div>

            {stored ? (
              <div className="space-y-3 text-[13px]">
                <p className="text-[var(--fs-pos)] font-medium">
                  {tr("Gesicherter Zugang ist aktiv und bereit für Anfragen.")}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={onForgetCredentials}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--fs-neg)]/40 text-[var(--fs-neg)] text-[12.5px] font-medium hover:bg-[var(--fs-neg-soft)] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{tr("Gespeicherten Zugang löschen")}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 text-[12.5px]">
                <p className="text-[var(--fs-ink-3)] leading-relaxed">
                  {tr("Geben Sie die HTTPS-Endpunktadresse sowie Benutzername und Passwort Ihres eigenen Analysedienstes ein. Zugangsdaten werden nicht im Browser gespeichert.")}
                </p>
                <div>
                  <label htmlFor="cfg-url" className="block font-medium text-[var(--fs-ink)] mb-1">
                    {tr("Endpunkt-URL (HTTPS)")}
                  </label>
                  <input
                    id="cfg-url"
                    type="url"
                    autoComplete="off"
                    value={creds.url}
                    onChange={(e) => onCredsChange({ ...creds, url: e.target.value })}
                    placeholder="https://…/webhook/…/chat"
                    className="w-full rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface)] px-3 py-2 text-[12.5px] text-[var(--fs-ink)] font-mono-num"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="cfg-user" className="block font-medium text-[var(--fs-ink)] mb-1">
                      {tr("Benutzername")}
                    </label>
                    <input
                      id="cfg-user"
                      type="text"
                      autoComplete="off"
                      value={creds.user}
                      onChange={(e) => onCredsChange({ ...creds, user: e.target.value })}
                      className="w-full rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface)] px-3 py-2 text-[12.5px] text-[var(--fs-ink)]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cfg-pw" className="block font-medium text-[var(--fs-ink)] mb-1">
                      {tr("Passwort")}
                    </label>
                    <input
                      id="cfg-pw"
                      type="password"
                      autoComplete="off"
                      value={creds.pw}
                      onChange={(e) => onCredsChange({ ...creds, pw: e.target.value })}
                      className="w-full rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface)] px-3 py-2 text-[12.5px] text-[var(--fs-ink)]"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {runtime.mode === 'python' ? (
                    <label className="inline-flex items-center gap-2 text-[var(--fs-ink-2)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={creds.remember}
                        onChange={(e) => onCredsChange({ ...creds, remember: e.target.checked })}
                        className="rounded border-[var(--fs-line-strong)]"
                      />
                      <span>{tr("Nach erfolgreicher Anfrage sicher unter Windows speichern")}</span>
                    </label>
                  ) : (
                    <span className="text-[11.5px] text-[var(--fs-ink-3)]">
                      {tr("Sitzungsweit nur im Arbeitsspeicher gehalten")}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onCredsChange({ ...creds, url: '', user: '', pw: '' })}
                    className="text-[12px] text-[var(--fs-ink-3)] hover:text-[var(--fs-neg)] cursor-pointer"
                  >
                    {tr("Felder leeren")}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Messages / Results Surface */}
        <div
          ref={messagesScrollRef}
          className="relative z-10 min-h-0 flex-1 overflow-y-auto fs-scroll mx-5 my-3 px-5 py-4 space-y-4 rounded-xl border border-[var(--fs-line-strong)]/70 bg-[var(--fs-bg)] shadow-[inset_0_1px_4px_rgba(3,7,18,0.10)] dark:shadow-[inset_0_2px_10px_rgba(0,0,0,0.38)]"
        >
          {messages.length === 0 ? (
            <div className="py-1 space-y-4">
              <div className="space-y-1.5">
                <h3 className="font-display text-[18px] font-semibold text-[var(--fs-ink)]">
                  {mode === 'research'
                    ? tr('Unternehmens- oder Marktrecherche starten')
                    : tr('Fragen zum aktuellen Szenario stellen')}
                </h3>
                {mode === 'research' && (
                  <p className="text-[13px] text-[var(--fs-ink-3)] leading-relaxed">
                    {tr("Wählen Sie eine Beispielfrage oder geben Sie ein Unternehmen ein. Strukturierte Zahlen werden automatisch als Tabelle und Diagramm dargestellt.")}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2.5">
                {chips.map((chip, idx) => (
                  <button
                    key={`${mode}-${chip.label}`}
                    type="button"
                    onClick={() => onDraftChange(tr(chip.text))}
                    style={{ animationDelay: `${70 + idx * 55}ms` }}
                    className="fs-nav-cascade group text-left px-4 py-3 rounded-xl border border-[var(--fs-line)] bg-[var(--fs-surface)] hover:border-[var(--fs-accent)] hover:bg-[var(--fs-accent-soft)]/50 hover:-translate-y-0.5 hover:shadow-sm transition-all duration-200 cursor-pointer"
                  >
                    <div className="text-[13.5px] font-medium italic text-[var(--fs-ink)] group-hover:text-[var(--fs-accent)] transition-colors">
                      {tr(chip.label)}
                    </div>
                    <div className="text-[12px] italic text-[var(--fs-ink-3)] line-clamp-1 mt-0.5">
                      {tr(chip.text)}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={[
                  'fs-msg-in rounded-xl border p-4 space-y-2',
                  msg.role === 'user'
                    ? 'bg-[var(--fs-surface-2)] border-[var(--fs-line-strong)]/70 ml-10'
                    : msg.role === 'error'
                    ? 'bg-[var(--fs-neg-soft)] border-[var(--fs-neg)]/30 text-[var(--fs-neg)]'
                    : 'bg-[var(--fs-surface)] border-[var(--fs-line-strong)]/80 shadow-sm mr-2',
                ].join(' ')}
              >
                <div className="flex items-center justify-between gap-2 text-[11.5px] text-[var(--fs-ink-3)]">
                  <span className="font-medium text-[var(--fs-ink-2)]">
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
                        className="inline-flex items-center gap-1 text-[var(--fs-ink-3)] hover:text-[var(--fs-accent)] cursor-pointer"
                        title={tr("Antwort kopieren")}
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="w-3 h-3 text-[var(--fs-pos)]" />
                            <span className="text-[var(--fs-pos)]">{tr("Kopiert")}</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>{tr("Kopieren")}</span>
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
                  <div className="flex items-start gap-2 text-[13px]">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <p className="leading-relaxed">{msg.text}</p>
                  </div>
                ) : (
                  <p className="text-[13.5px] text-[var(--fs-ink)] whitespace-pre-wrap leading-relaxed">
                    {msg.text}
                  </p>
                )}
              </div>
            ))
          )}

          {busy && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-[var(--fs-line)] bg-[var(--fs-surface-2)]/70 p-4 flex items-center gap-3 text-[13.5px] text-[var(--fs-ink)]"
            >
              <span className="inline-flex items-center gap-1 text-[var(--fs-accent)]" aria-hidden="true">
                <span className="w-1.5 h-1.5 rounded-full bg-current fs-dot-1" />
                <span className="w-1.5 h-1.5 rounded-full bg-current fs-dot-2" />
                <span className="w-1.5 h-1.5 rounded-full bg-current fs-dot-3" />
              </span>
              <span className="font-medium">{tr("Analyse läuft …")}</span>
            </div>
          )}

        </div>

        {/* Composer */}
        <footer className="relative z-10 border-t border-[var(--fs-line)] px-5 py-3.5 space-y-2.5 bg-[var(--fs-surface)] rounded-b-2xl shrink-0">
          {showPreview && (
            <div className="fs-msg-in rounded-xl border border-[var(--fs-line)] bg-[var(--fs-surface-2)] p-3 space-y-1.5">
              <div className="flex items-center justify-between text-[11.5px] font-medium text-[var(--fs-ink-2)]">
                <span>{tr("Vorschau der übertragenen Daten")}</span>
                <button
                  type="button"
                  onClick={handleCopyPreview}
                  className="text-[var(--fs-accent)] hover:underline cursor-pointer"
                >
                  {copiedPreview ? tr('Kopiert') : tr('Kopieren')}
                </button>
              </div>
              <pre className="text-[11px] font-mono-num text-[var(--fs-ink-3)] max-h-28 overflow-y-auto whitespace-pre-wrap break-words">
                {previewText}
              </pre>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-2.5">
            <textarea
              rows={2}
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
              className="w-full min-h-[68px] rounded-xl border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)] px-3.5 py-2.5 text-[13.5px] text-[var(--fs-ink)] placeholder:text-[var(--fs-ink-3)] resize-none transition-[border-color,box-shadow] duration-200 focus:border-[var(--fs-accent)] disabled:opacity-60"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3 text-[12px]">
                <button
                  type="button"
                  onClick={() => setShowPreview((v) => !v)}
                  className="text-[var(--fs-ink-3)] hover:text-[var(--fs-ink)] transition-colors cursor-pointer"
                >
                  {showPreview ? tr('Vorschau schließen') : tr('Gesendete Daten prüfen')}
                </button>
                {messages.length > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onNewChat}
                    className="inline-flex items-center gap-1 text-[var(--fs-ink-3)] hover:text-[var(--fs-ink)] transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{tr("Neuer Chat")}</span>
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={busy || !draft.trim()}
                className="group relative overflow-hidden inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--fs-accent)] text-white dark:text-[#070d1c] text-[13px] font-medium hover:opacity-95 hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:hover:translate-y-0"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 bg-gradient-to-r from-transparent via-white/25 to-transparent"
                />
                <Send className="relative w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                <span className="relative">{busy ? tr('Analyse läuft …') : tr('Analyse starten')}</span>
              </button>
            </div>
          </form>
        </footer>
      </aside>
    </div>
  );
}
