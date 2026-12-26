import React, { useEffect, useState } from 'react';
import { Menu, Moon, Sun, Sparkles, FileSpreadsheet } from 'lucide-react';
import {
  BASE_2026,
  DEFAULT_RATES,
  LINE_NAMES,
  SCENARIO_TITLES,
  calcYearProjection,
  calcPrior,
  isCustomRates,
  type BaseTuple,
  type RatesTuple,
  type ScenarioIndex,
} from './lib/finance';
import { extractFinJson } from './lib/markdown';
import {
  detectRuntime,
  forgetStoredCredentials,
  sendAssistantMessage,
  type BackendRuntime,
  type ConnectionCredentials,
} from './lib/assistant';
import { Sidebar, NAV_ITEMS, type PageId } from './components/Sidebar';
import {
  AssistantDrawer,
  buildPlanPreview,
  buildResearchPreview,
  type AssistantMode,
  type ChatMessage,
} from './components/AssistantDrawer';
import {
  ExcelImportModal,
  type ExcelImportResult,
} from './components/ExcelImportModal';
import { DashboardPage, type FiscalYear } from './pages/DashboardPage';
import { ScenariosPage } from './pages/ScenariosPage';
import { SensitivityPage } from './pages/SensitivityPage';
import { ResearchPage, type ResearchResultState } from './pages/ResearchPage';
import { MarketPage } from './pages/MarketPage';
import { ReportsPage } from './pages/ReportsPage';

const VALID_PAGES: PageId[] = ['dashboard', 'szenarien', 'sensitivitaet', 'research', 'market', 'berichte'];

function getInitialPage(): PageId {
  if (typeof window === 'undefined') return 'dashboard';
  const h = window.location.hash.replace(/^#/, '') as PageId;
  return VALID_PAGES.includes(h) ? h : 'dashboard';
}

function nowTime(): string {
  return new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
}

export default function App() {
  const [activePage, setActivePage] = useState<PageId>(getInitialPage);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('fs-theme') !== 'light';
    } catch {
      return true;
    }
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('fs-collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Company identity & planning state
  const [companyName, setCompanyName] = useState('');
  const [companyLogo, setCompanyLogo] = useState<string | null>(null);
  const [fiscalYear, setFiscalYear] = useState<FiscalYear>(2027);
  const [selectedScenario, setSelectedScenario] = useState<ScenarioIndex>(1);
  const [rates, setRates] = useState<RatesTuple>([...DEFAULT_RATES[1]] as RatesTuple);
  const [baseValues, setBaseValues] = useState<BaseTuple>([...BASE_2026] as BaseTuple);
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  // AI Brief state (cached per scenario + rates tuple)
  const [aiBriefMap, setAiBriefMap] = useState<Record<string, string>>({});
  const [aiBriefLoading, setAiBriefLoading] = useState(false);
  const [aiBriefNote, setAiBriefNote] = useState('');

  // Assistant backend state
  const [runtime, setRuntime] = useState<BackendRuntime>({
    mode: 'node',
    sessionToken: '',
    vaultReady: false,
  });
  const [stored, setStored] = useState(false);
  const [creds, setCreds] = useState<ConnectionCredentials>({
    url: '',
    user: '',
    pw: '',
    remember: true,
  });

  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantMode, setAssistantMode] = useState<AssistantMode>('plan');
  const [planSessionId, setPlanSessionId] = useState(() => crypto.randomUUID());
  const [researchSessionId, setResearchSessionId] = useState(() => crypto.randomUUID());
  const [planMessages, setPlanMessages] = useState<ChatMessage[]>([]);
  const [researchMessages, setResearchMessages] = useState<ChatMessage[]>([]);
  const [planDraft, setPlanDraft] = useState(
    'Welche zwei Faktoren erklären die Veränderung des EBITDA gegenüber 2026 am stärksten? Zeige die Beträge und antworte in höchstens 80 Wörtern.'
  );
  const [researchDraft, setResearchDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState(
    'Lokaler Modus · Verbindung über das Zahnrad-Symbol oben rechts konfigurieren.'
  );

  // Research page state
  const [researchResult, setResearchResult] = useState<ResearchResultState | null>(null);
  const [researchLoading, setResearchLoading] = useState(false);
  const [researchError, setResearchError] = useState<string | null>(null);

  // Detect runtime once on boot
  useEffect(() => {
    let active = true;
    detectRuntime().then((rt) => {
      if (!active) return;
      setRuntime(rt);
      setStored(rt.vaultReady);
      if (rt.vaultReady) {
        setStatusMessage('Gesicherter Zugang geladen · Bereit für Ihre Anfrage.');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Sync theme to document root
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', darkMode);
    root.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    try {
      localStorage.setItem('fs-theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  // Sync sidebar collapse preference
  useEffect(() => {
    try {
      localStorage.setItem('fs-collapsed', sidebarCollapsed ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [sidebarCollapsed]);

  // Sync hash navigation
  useEffect(() => {
    const onHash = () => setActivePage(getInitialPage());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const navigate = (page: PageId) => {
    setActivePage(page);
    if (window.location.hash !== `#${page}`) {
      window.location.hash = page;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectScenario = (idx: ScenarioIndex) => {
    setSelectedScenario(idx);
    setRates([...DEFAULT_RATES[idx]] as RatesTuple);
    setAiBriefNote('');
  };

  const handleRateChange = (index: number, value: number) => {
    setRates((prev) => {
      const next = prev.slice() as RatesTuple;
      next[index] = value;
      return next;
    });
    setAiBriefNote('');
  };

  const handleResetRates = () => {
    setRates([0,0,0,0,0]);
    setAiBriefNote('');
  };

  const chatYear = activePage === "dashboard" ? fiscalYear : 2027;
  const briefKey = JSON.stringify([fiscalYear,selectedScenario, ...rates, ...baseValues]);
  const activeBrief = aiBriefMap[briefKey] ?? null;

  const handleApplyExcelImport = (data: ExcelImportResult) => {
    if (baseValues.every(v => v === 0)) handleSelectScenario(1);
    setBaseValues(data.baseValues);
    const newName = data.companyName || data.fileName.replace(/\.(xlsx?|csv)$/i, '').replace(/_/g, ' ').trim().slice(0, 72);
    if (companyName !== newName) setCompanyLogo(null);
    setCompanyName(newName);
    setImportFileName(data.fileName);
    setAiBriefNote('');
  };

  const handleClearImport = () => {
    setBaseValues([0,0,0,0,0]);
    setSelectedScenario(1);
    setFiscalYear(2027);
    handleResetRates();
    setAiBriefMap({});
    setCompanyName('');
    setCompanyLogo(null);
    setImportFileName(null);
    setAiBriefNote('');
  };

  const isConfigured = stored || (Boolean(creds.url.trim()) && Boolean(creds.user.trim()) && Boolean(creds.pw));

  // Executive AI Brief request (matches original FinSight_Connect_5c99b68b.py prompt & checks)
  const handleRequestAiBrief = async () => {
    if (aiBriefLoading || busy) return;
    if (!isConfigured) {
      setAssistantMode('plan');
      setAssistantOpen(true);
      setStatusMessage(
        'Für das KI-Kurzfazit bitte zuerst die Verbindung im Einstellungsbereich konfigurieren.'
      );
      return;
    }

    const active = calcYearProjection(rates, fiscalYear, baseValues);
    const prior = calcPrior(baseValues);
    const key = briefKey;
    setAiBriefLoading(true);
    setAiBriefNote('');

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 175_000);
    try {
      const text =
        `Kurzfazit zu bereits berechneten Planzahlen, keine weitere Recherche. ` +
        `Antworte nur mit einem einfachen deutschen Satz, höchstens 14 Wörter, ohne Überschrift, ohne Zahlen. ` +
        `Erkläre die EBITDA-Entwicklung anhand des stärksten Treibers. Keine erfundenen Gründe. ` +
        `${fiscalYear} ${SCENARIO_TITLES[selectedScenario]} gegenüber 2026 in EUR: EBITDA-Veränderung ${active[6] - prior[6]}. ` +
        `Beiträge zum EBITDA: ${LINE_NAMES.map((n, i) => `${n} ${(active[i] - baseValues[i]) * (i ? -1 : 1)}`).join(', ')}`;

      const res = await sendAssistantMessage({
        runtime,
        stored,
        creds,
        sessionId: crypto.randomUUID(),
        chatInput: text,
        signal: ctrl.signal,
      });

      if (!res.ok || !res.output) {
        if (res.vaultExpired) setStored(false);
        throw new Error(res.error || 'Keine Antwort erhalten.');
      }

      if (res.storage === 'saved') {
        setStored(true);
        setCreds((c) => ({ ...c, url: '', user: '', pw: '' }));
      }

      const candidate = res.output
        .replaceAll('**', '')
        .split(/\n|(?<=[.!?])\s+/)
        .map((x) => x.trim())
        .find(
          (x) =>
            x.length > 16 &&
            !/^[#|>]/.test(x) &&
            x.split(/\s+/).length <= 16 &&
            /EBITDA|Ergebnis|Marge|Gewinn/i.test(x)
        );

      if (!candidate || candidate.length > 140) {
        throw new Error('Antwortformat nicht eindeutig.');
      }

      setAiBriefMap((prev) => ({ ...prev, [key]: candidate }));
      setAiBriefNote('');
    } catch {
      setAiBriefNote('KI-Antwort derzeit nicht verfügbar. Berechnete Kurzfassung bleibt aktiv.');
    } finally {
      clearTimeout(timer);
      setAiBriefLoading(false);
    }
  };

  // Send message through Assistant Drawer or Research page
  const executeAssistantSend = async (
    targetMode: AssistantMode,
    userQuestion: string,
    opts?: { fromResearchPage?: boolean }
  ) => {
    if (busy) return;
    const trimmed = userQuestion.trim();
    if (!trimmed) return;

    if (!isConfigured) {
      const msg =
        'Kein aktiver Analysedienst verbunden. Bitte öffnen Sie „Verbindung konfigurieren“ im KI-Assistenten und tragen Sie URL sowie Zugangsdaten ein.';
      if (opts?.fromResearchPage) {
        setResearchError(msg);
      } else {
        setStatusMessage(msg);
        const setFn = targetMode === 'research' ? setResearchMessages : setPlanMessages;
        setFn((prev) => [
          ...prev,
          { id: crypto.randomUUID(), role: 'error', text: msg, timestamp: nowTime() },
        ]);
      }
      return;
    }

    const sessionId = targetMode === 'research' ? researchSessionId : planSessionId;
    const fullPayload =
      targetMode === 'research'
        ? buildResearchPreview(trimmed)
        : buildPlanPreview(selectedScenario, rates, trimmed, baseValues, chatYear);

    const setMessages = targetMode === 'research' ? setResearchMessages : setPlanMessages;
    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: 'user', text: trimmed, timestamp: nowTime() },
    ]);

    setBusy(true);
    setStatusMessage('Analyse läuft …');
    if (opts?.fromResearchPage) {
      setResearchLoading(true);
      setResearchError(null);
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 175_000);

    try {
      const res = await sendAssistantMessage({
        runtime,
        stored,
        creds,
        sessionId,
        chatInput: fullPayload,
        signal: ctrl.signal,
      });

      if (res.vaultExpired) setStored(false);
      if (res.storage === 'saved') {
        setStored(true);
        setCreds((c) => ({ ...c, url: '', user: '', pw: '' }));
      }

      if (!res.ok || !res.output) {
        const errText = res.error || 'Analyse konnte nicht abgeschlossen werden.';
        setMessages((prev) => [
          ...prev,
          { id: crypto.randomUUID(), role: 'error', text: errText, timestamp: nowTime() },
        ]);
        setStatusMessage('Keine Antwort übernommen. Bitte Verbindung prüfen.');
        if (opts?.fromResearchPage) setResearchError(errText);
        return;
      }

      const extracted = targetMode === 'research' ? extractFinJson(res.output) : { cleanText: res.output, data: null };

      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          text: extracted.cleanText || res.output || '',
          structuredData: extracted.data,
          timestamp: nowTime(),
        },
      ]);

      if (targetMode === 'research') {
        const headline = extracted.cleanText.split('\n')[0]?.replace(/^[#*\s]+|\*+$/g, '').trim() || '';
        const guess =
          /real madrid/i.test(trimmed) && !/(vs\.?|bayern|barcelona)/i.test(trimmed)
            ? 'Real Madrid CF'
            : headline.length < 72 && headline
            ? headline
            : trimmed.slice(0, 72);

        setResearchResult({
          name: extracted.data?.name || guess,
          period: extracted.data?.period || 'Rechercheergebnis',
          text: extracted.cleanText || res.output,
          data: extracted.data,
          query: trimmed,
          timestamp: nowTime(),
        });
      }

      setStatusMessage(
        res.storage === 'saved'
          ? 'Antwort erhalten · Zugang sicher gespeichert.'
          : res.storage === 'failed'
          ? 'Antwort erhalten · Speicherung nicht verfügbar.'
          : 'Antwort erhalten. Zahlen mit den Originalquellen abgleichen.'
      );
    } catch {
      const msg = 'Die Anfrage konnte nicht verarbeitet werden.';
      setMessages((prev) => [
        ...prev,
        { id: crypto.randomUUID(), role: 'error', text: msg, timestamp: nowTime() },
      ]);
      setStatusMessage(msg);
      if (opts?.fromResearchPage) setResearchError(msg);
    } finally {
      clearTimeout(timer);
      setBusy(false);
      setResearchLoading(false);
    }
  };

  const handleNewChat = () => {
    if (assistantMode === 'research') {
      setResearchSessionId(crypto.randomUUID());
      setResearchMessages([]);
      setResearchDraft('');
    } else {
      setPlanSessionId(crypto.randomUUID());
      setPlanMessages([]);
      setPlanDraft('');
    }
    setStatusMessage('Neue Sitzung bereit.');
  };

  const handleForgetCredentials = async () => {
    if (busy) return;
    const ok = await forgetStoredCredentials(runtime);
    if (ok) {
      setStored(false);
      setCreds({ url: '', user: '', pw: '', remember: true });
      setStatusMessage('Gespeicherter Zugang wurde entfernt.');
    } else {
      setStatusMessage('Gespeicherter Zugang konnte nicht entfernt werden.');
    }
  };

  const currentNavLabel =
    NAV_ITEMS.find((item) => item.id === activePage)?.label ?? 'Dashboard';

  const custom = isCustomRates(rates, selectedScenario);
  const scenarioLabel = `${SCENARIO_TITLES[selectedScenario]}${custom ? ' · angepasst' : ''}`;

  return (
    <div className="min-h-screen flex bg-[var(--fs-bg)] text-[var(--fs-ink)]">
      <Sidebar
        activePage={activePage}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onNavigate={navigate}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Balanced 3-zone top bar with centered primary analyst actions */}
        <header className="no-print sticky top-0 z-20 h-16 px-4 sm:px-6 lg:px-8 grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-[var(--fs-line)] bg-[var(--fs-surface)]/95 backdrop-blur-sm shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Menü öffnen"
              aria-expanded={mobileMenuOpen}
              className="lg:hidden p-2 rounded-lg border border-[var(--fs-line)] bg-[var(--fs-surface)] text-[var(--fs-ink-2)] hover:text-[var(--fs-accent)] hover:border-[var(--fs-accent)] active:scale-95 transition-all duration-200 cursor-pointer shrink-0"
            >
              <Menu
                className={[
                  'w-4 h-4 transition-transform duration-300',
                  mobileMenuOpen ? 'rotate-90 scale-95' : '',
                ].join(' ')}
              />
            </button>

            <div className="hidden md:flex items-center gap-2 min-w-0 text-[13.5px]">
              <span className="font-display font-semibold text-[var(--fs-ink)] truncate">
                {currentNavLabel}
              </span>
              {activePage !== 'research' && activePage !== 'market' && (
                <>
                  <span className="hidden xl:inline text-[var(--fs-ink-3)]" aria-hidden="true">·</span>
                  <span className="hidden xl:inline text-[var(--fs-ink-3)] whitespace-nowrap">
                    {scenarioLabel}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Centered primary analyst command bar: KI-Assistent + Excel import */}
          <div className="flex items-center justify-center gap-1.5 p-1 rounded-xl border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)]/80">
            <button
              type="button"
              onClick={() => {
                if (activePage === 'research' || activePage === 'market') {
                  setAssistantMode('research');
                }
                setAssistantOpen(true);
              }}
              className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-1.5 rounded-lg bg-[var(--fs-accent)] text-white dark:text-[#070d1c] text-[13px] font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 fs-sparkle-anim" />
              <span>KI-Assistent</span>
            </button>

            <button
              type="button"
              onClick={() => setImportOpen(true)}
              title="Finanzdaten aus Excel oder CSV importieren"
              aria-label="Excel importieren"
              className={[
                'inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                importFileName
                  ? 'bg-[var(--fs-pos-soft)] text-[var(--fs-pos)]'
                  : 'text-[var(--fs-ink)] hover:bg-[var(--fs-surface)]',
              ].join(' ')}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {importFileName ? 'Excel aktiv' : 'Excel importieren'}
              </span>
            </button>
          </div>

          <div className="flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((v) => !v)}
              aria-label={darkMode ? 'Helles Design aktivieren' : 'Dunkles Design aktivieren'}
              title={darkMode ? 'Helles Design' : 'Dunkles Design'}
              className="w-9 h-9 rounded-lg border border-[var(--fs-line)] bg-[var(--fs-surface)] grid place-items-center text-[var(--fs-ink-2)] hover:text-[var(--fs-ink)] hover:border-[var(--fs-line-strong)] transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {activePage === 'dashboard' && (
            <DashboardPage key={importFileName ?? "default"}
              onClearImport={handleClearImport}
              companyName={companyName}
              companyLogo={companyLogo}
              onCompanyNameChange={setCompanyName}
              onCompanyLogoChange={setCompanyLogo}
              selectedScenario={selectedScenario}
              onSelectScenario={handleSelectScenario}
              rates={rates}
              onRateChange={handleRateChange}
              onResetRates={handleResetRates}
              fiscalYear={fiscalYear}
              onFiscalYearChange={setFiscalYear}
              aiBrief={activeBrief}
              aiBriefLoading={aiBriefLoading}
              aiBriefNote={aiBriefNote}
              onRequestAiBrief={handleRequestAiBrief}
              baseValues={baseValues}
              importFileName={importFileName}
            />
          )}

          {activePage === 'szenarien' && (
            <ScenariosPage
              selectedScenario={selectedScenario}
              onSelectScenario={handleSelectScenario}
              rates={rates}
              onRateChange={handleRateChange}
              onResetRates={handleResetRates}
              baseValues={baseValues}
              importFileName={importFileName}
            />
          )}

          {activePage === 'sensitivitaet' && (
            <SensitivityPage
              selectedScenario={selectedScenario}
              onSelectScenario={handleSelectScenario}
              rates={rates}
              baseValues={baseValues}
            />
          )}

          {activePage === 'research' && (
            <ResearchPage
              result={researchResult}
              loading={researchLoading}
              error={researchError}
              onStartResearch={(q) => {
                setAssistantMode('research');
                setResearchDraft(q);
                void executeAssistantSend('research', q, { fromResearchPage: true });
              }}
              onOpenAssistantResearch={(q) => {
                setAssistantMode('research');
                if (q) setResearchDraft(q);
                setAssistantOpen(true);
              }}
              onRenameResult={(name) =>
                setResearchResult((prev) => (prev ? { ...prev, name } : prev))
              }
            />
          )}

          {activePage === 'market' && (
            <MarketPage
              companyName={companyName || 'Finanzplanung'}
              baseValues={baseValues}
              importFileName={importFileName}
              onAskMarketResearch={(prompt) => {
                setAssistantMode('research');
                setResearchDraft(prompt);
                setAssistantOpen(true);
              }}
            />
          )}

          {activePage === 'berichte' && (
            <ReportsPage
              companyName={companyName || 'Finanzplanung'}
              selectedScenario={selectedScenario}
              rates={rates}
              baseValues={baseValues}
              importFileName={importFileName}
            />
          )}
        </main>

        {/* Clean minimal footer */}
        <footer className="mt-auto px-4 sm:px-6 lg:px-8 py-5 border-t border-[var(--fs-line)] text-center text-[12.5px] text-[var(--fs-ink-3)]">
          © 2026 Mohammed Amine Smali
        </footer>
      </div>

      {/* Expandable AI Financial Assistant */}
      <AssistantDrawer fiscalYear={chatYear}
        open={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        mode={assistantMode}
        onModeChange={setAssistantMode}
        selectedScenario={selectedScenario}
        rates={rates}
        baseValues={baseValues}
        runtime={runtime}
        stored={stored}
        creds={creds}
        onCredsChange={setCreds}
        messages={assistantMode === 'research' ? researchMessages : planMessages}
        busy={busy}
        statusMessage={statusMessage}
        draft={assistantMode === 'research' ? researchDraft : planDraft}
        onDraftChange={assistantMode === 'research' ? setResearchDraft : setPlanDraft}
        onSend={(txt) => void executeAssistantSend(assistantMode, txt)}
        onNewChat={handleNewChat}
        onForgetCredentials={() => void handleForgetCredentials()}
        hasResearchResult={Boolean(researchResult)}
        onOpenResearchPage={() => {
          setAssistantOpen(false);
          navigate('research');
        }}
      />

      {/* Client-side Excel / CSV Import Modal */}
      <ExcelImportModal
        key={String(importOpen)}
        open={importOpen}
        onClose={() => setImportOpen(false)}
        currentBase={baseValues}
        currentCompanyName={companyName}
        activeImportName={importFileName}
        onApply={handleApplyExcelImport}
        onClearImport={handleClearImport}
      />
    </div>
  );
}
