import {Unavailable} from './Unavailable';
import {
  getLang,
  getServerLang,
  locale,
  readStoredLang,
  setLang,
  subscribeLang,
  tr,
} from '@/lib/i18n';
import {
  createContext,
  lazy,
  Suspense,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';


import { Menu, Moon, Sun, FileSpreadsheet } from 'lucide-react';
import { AiLogo } from '@/components/AiLogo';
import { LanguageMenu } from '@/components/LanguageMenu';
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
} from '@/lib/finance';
import { extractFinJson } from '@/lib/markdown';
import {
  detectRuntime,
  forgetStoredCredentials,
  sendAssistantMessage,
  type BackendRuntime,
  type ConnectionCredentials,
} from '@/lib/assistant';

import { Sidebar, NAV_ITEMS, PAGE_PATHS, type PageId } from '@/components/Sidebar';
import {
  AssistantDrawer,
  buildPlanPreview,
  buildResearchPreview,
  type AssistantMode,
  type ChatMessage,
} from '@/components/AssistantDrawer';
import type { ExcelImportResult } from '@/components/ExcelImportModal';
import type { FiscalYear } from '@/components/views/DashboardPage';
import type { ResearchResultState } from '@/components/views/ResearchPage';

// The spreadsheet reader is large, so it loads only when the import window is first opened.
const ExcelImportModal = lazy(() =>
  import('@/components/ExcelImportModal').then((m) => ({ default: m.ExcelImportModal }))
);

const VALID_PAGES: PageId[] = ['dashboard', 'szenarien', 'sensitivitaet', 'research', 'market', 'berichte'];

function pageFromPath(pathname: string): PageId {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return VALID_PAGES.find((id) => PAGE_PATHS[id] === clean) ?? 'dashboard';
}

export interface FinSightState {
  companyName: string;
  companyLogo: string | null;
  setCompanyName: (name: string) => void;
  setCompanyLogo: (logo: string | null) => void;
  fiscalYear: FiscalYear;
  setFiscalYear: (year: FiscalYear) => void;
  selectedScenario: ScenarioIndex;
  selectScenario: (idx: ScenarioIndex) => void;
  rates: RatesTuple;
  changeRate: (index: number, value: number) => void;
  resetRates: () => void;
  baseValues: BaseTuple;
  importFileName: string | null;
  clearImport: () => void;
  aiBrief: string | null;
  aiBriefLoading: boolean;
  aiBriefNote: string;
  requestAiBrief: () => void;
  researchResult: ResearchResultState | null;
  researchLoading: boolean;
  researchError: string | null;
  startResearch: (question: string) => void;
  openAssistantResearch: (question?: string) => void;
  renameResearchResult: (name: string) => void;
}

const FinSightContext = createContext<FinSightState | null>(null);

/** Planning state shared by every screen; it lives in the shell so it survives navigation. */
export function useFinSight(): FinSightState {
  const ctx = useContext(FinSightContext);
  if (!ctx) throw new Error('useFinSight must be used inside AppShell');
  return ctx;
}

const DEFAULT_PLAN_DRAFT =
  'Welche zwei Faktoren erklären die Veränderung des EBITDA gegenüber 2026 am stärksten? Zeige die Beträge und antworte in höchstens 80 Wörtern.';
const EN_DEFAULT_PLAN_DRAFT =
  'Which two factors best explain the change in EBITDA versus 2026? Show the amounts and answer in no more than 80 words.';
const DEFAULT_STATUS = 'Lokaler Modus · Verbindung über das Zahnrad-Symbol oben rechts konfigurieren.';
const EN_DEFAULT_STATUS = 'Local mode · Set up the connection via the settings icon at the top right.';

function nowTime(): string {
  return new Date().toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
}

const isPublic = import.meta.env.MODE === 'public';
export function AppShell({ children,pathname }: { children: ReactNode; pathname:string }) {
  const activePage = pageFromPath(pathname);
  // German on the server and first render; the saved language is applied after mount.
  const lang = useSyncExternalStore(subscribeLang, getLang, getServerLang);
  // Saved preferences are read after mount so the server and first client render agree.
  const [prefsReady, setPrefsReady] = useState(false);
  const [darkMode, setDarkMode] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [importEverOpened, setImportEverOpened] = useState(false);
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
    tr('Welche zwei Faktoren erklären die Veränderung des EBITDA gegenüber 2026 am stärksten? Zeige die Beträge und antworte in höchstens 80 Wörtern.')
  );
  const [researchDraft, setResearchDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState(
    tr('Lokaler Modus · Verbindung über das Zahnrad-Symbol oben rechts konfigurieren.')
  );

  // Research page state
  const [researchResult, setResearchResult] = useState<ResearchResultState | null>(null);
  const [researchLoading, setResearchLoading] = useState(false);
  const [researchError, setResearchError] = useState<string | null>(null);

  // Mobile-only: collapse header Row 2 (KI-Assistent / Excel) on scroll down, reveal on scroll up
  const [mobileActionsHidden, setMobileActionsHidden] = useState(false);
  const scrollStateRef = useRef({ lastY: 0, delta: 0, lastToggle: 0 });

  useEffect(() => {
    setMobileActionsHidden(false);
    scrollStateRef.current.lastY = window.scrollY;
    scrollStateRef.current.delta = 0;
  }, [activePage]);

  useEffect(() => {
    if (mobileMenuOpen || assistantOpen || importOpen) {
      setMobileActionsHidden(false);
    }
  }, [mobileMenuOpen, assistantOpen, importOpen]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onScroll = () => {
      if (!mq.matches) {
        setMobileActionsHidden(false);
        return;
      }
      const now = performance.now();
      const y = Math.max(0, window.scrollY);
      const s = scrollStateRef.current;
      const diff = y - s.lastY;
      s.lastY = y;

      if (y <= 32) {
        s.delta = 0;
        setMobileActionsHidden(false);
        return;
      }

      if (now - s.lastToggle < 280) return;

      if ((diff > 0 && s.delta < 0) || (diff < 0 && s.delta > 0)) {
        s.delta = diff;
      } else {
        s.delta += diff;
      }

      if (s.delta > 24 && y > 96) {
        s.delta = 0;
        s.lastToggle = now;
        setMobileActionsHidden(true);
      } else if (s.delta < -18) {
        s.delta = 0;
        s.lastToggle = now;
        setMobileActionsHidden(false);
      }
    };

    const onMediaChange = () => {
      if (!mq.matches) setMobileActionsHidden(false);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    mq.addEventListener('change', onMediaChange);
    return () => {
      window.removeEventListener('scroll', onScroll);
      mq.removeEventListener('change', onMediaChange);
    };
  }, []);

  // Detect runtime once on boot
  useEffect(() => {
    if (isPublic) return;
    let active = true;
    detectRuntime().then((rt) => {
      if (!active) return;
      setRuntime(rt);
      setStored(rt.vaultReady);
      if (rt.vaultReady) {
        setStatusMessage(tr('Gesicherter Zugang geladen · Bereit für Ihre Anfrage.'));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      setDarkMode(localStorage.getItem('fs-theme') !== 'light');
      setSidebarCollapsed(localStorage.getItem('fs-collapsed') === '1');
      setLang(readStoredLang());
    } catch {
      // ignore storage errors
    }
    setPrefsReady(true);
  }, []);

  // Keep the page language and browser tab title in step with the chosen language.
  useEffect(() => {
    document.documentElement.lang = lang;
    const label = NAV_ITEMS.find((item) => item.id === activePage)?.label ?? 'Dashboard';
    document.title =
      activePage === 'dashboard'
        ? tr('FinSight AI · Finanzplanung & Analyse 2027')
        : `${tr(label)} · FinSight AI`;
  }, [lang, activePage]);

  // The sample question in the assistant follows the language while it is untouched.
  useEffect(() => {
    setPlanDraft((d) => (d === DEFAULT_PLAN_DRAFT || d === EN_DEFAULT_PLAN_DRAFT ? tr(DEFAULT_PLAN_DRAFT) : d));
    setStatusMessage((m) => (m === DEFAULT_STATUS || m === EN_DEFAULT_STATUS ? tr(DEFAULT_STATUS) : m));
  }, [lang]);

  // Sync theme to document root
  useEffect(() => {
    if (!prefsReady) return;
    const root = document.documentElement;
    root.classList.toggle('dark', darkMode);
    root.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    try {
      localStorage.setItem('fs-theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode, prefsReady]);

  // Sync sidebar collapse preference
  useEffect(() => {
    if (!prefsReady) return;
    try {
      localStorage.setItem('fs-collapsed', sidebarCollapsed ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [sidebarCollapsed, prefsReady]);

  const navigate = (page: PageId) => {
    window.location.hash = PAGE_PATHS[page];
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
    if (isPublic) {setAssistantOpen(true); return;}
    if (aiBriefLoading || busy) return;
    if (!isConfigured) {
      setAssistantMode('plan');
      setAssistantOpen(true);
      setStatusMessage(
        tr('Für das KI-Kurzfazit bitte zuerst die Verbindung im Einstellungsbereich konfigurieren.')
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
        tr(`Kurzfazit zu bereits berechneten Planzahlen, keine weitere Recherche. `) +
        tr(`Antworte nur mit einem einfachen deutschen Satz, höchstens 14 Wörter, ohne Überschrift, ohne Zahlen. `) +
        tr(`Erkläre die EBITDA-Entwicklung anhand des stärksten Treibers. Keine erfundenen Gründe. `) +
        tr(
          `${fiscalYear} ${SCENARIO_TITLES[selectedScenario]} gegenüber 2026 in EUR: EBITDA-Veränderung ${active[6] - prior[6]}. `,
          `${fiscalYear} ${SCENARIO_TITLES[selectedScenario]} versus 2026 in EUR: EBITDA change ${active[6] - prior[6]}. `,
        ) +
        `${tr('Beiträge zum EBITDA', 'Contributions to EBITDA')}: ${LINE_NAMES.map((n, i) => `${n} ${(active[i] - baseValues[i]) * (i ? -1 : 1)}`).join(', ')}`;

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
        throw new Error(res.error || tr('Keine Antwort erhalten.'));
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
            /EBITDA|Ergebnis|Marge|Gewinn|margin|profit|earnings|result/i.test(x)
        );

      if (!candidate || candidate.length > 140) {
        throw new Error(tr('Antwortformat nicht eindeutig.'));
      }

      setAiBriefMap((prev) => ({ ...prev, [key]: candidate }));
      setAiBriefNote('');
    } catch {
      setAiBriefNote(tr('KI-Antwort derzeit nicht verfügbar. Berechnete Kurzfassung bleibt aktiv.'));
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
    if (isPublic) {setAssistantOpen(true); return;}
    if (busy) return;
    const trimmed = userQuestion.trim();
    if (!trimmed) return;

    if (!isConfigured) {
      const msg =
        tr('Kein aktiver Analysedienst verbunden. Bitte öffnen Sie „Verbindung konfigurieren“ im KI-Assistenten und tragen Sie URL sowie Zugangsdaten ein.');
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
    setStatusMessage(tr('Analyse läuft …'));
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
        const errText = res.error || tr('Analyse konnte nicht abgeschlossen werden.');
        setMessages((prev) => [
          ...prev,
          { id: crypto.randomUUID(), role: 'error', text: errText, timestamp: nowTime() },
        ]);
        setStatusMessage(tr('Keine Antwort übernommen. Bitte Verbindung prüfen.'));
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
          period: extracted.data?.period || tr('Rechercheergebnis'),
          text: extracted.cleanText || res.output,
          data: extracted.data,
          query: trimmed,
          timestamp: nowTime(),
        });
      }

      setStatusMessage(
        res.storage === 'saved'
          ? tr('Antwort erhalten · Zugang sicher gespeichert.')
          : res.storage === 'failed'
          ? tr('Antwort erhalten · Speicherung nicht verfügbar.')
          : tr('Antwort erhalten. Zahlen mit den Originalquellen abgleichen.')
      );
    } catch {
      const msg = tr('Die Anfrage konnte nicht verarbeitet werden.');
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
    setStatusMessage(tr('Neue Sitzung bereit.'));
  };

  const handleForgetCredentials = async () => {
    if (busy) return;
    const ok = await forgetStoredCredentials(runtime);
    if (ok) {
      setStored(false);
      setCreds({ url: '', user: '', pw: '', remember: true });
      setStatusMessage(tr('Gespeicherter Zugang wurde entfernt.'));
    } else {
      setStatusMessage(tr('Gespeicherter Zugang konnte nicht entfernt werden.'));
    }
  };

  const currentNavLabel =
    NAV_ITEMS.find((item) => item.id === activePage)?.label ?? 'Dashboard';
  const currentNavLabelText = tr(currentNavLabel);

  const custom = isCustomRates(rates, selectedScenario);
  const scenarioLabel = `${SCENARIO_TITLES[selectedScenario]}${custom ? tr(' · angepasst') : ''}`;

  const state: FinSightState = {
    companyName,
    companyLogo,
    setCompanyName,
    setCompanyLogo,
    fiscalYear,
    setFiscalYear,
    selectedScenario,
    selectScenario: handleSelectScenario,
    rates,
    changeRate: handleRateChange,
    resetRates: handleResetRates,
    baseValues,
    importFileName,
    clearImport: handleClearImport,
    aiBrief: activeBrief,
    aiBriefLoading,
    aiBriefNote,
    requestAiBrief: () => void handleRequestAiBrief(),
    researchResult,
    researchLoading,
    researchError,
    startResearch: (q) => {
      setAssistantMode('research');
      setResearchDraft(q);
      void executeAssistantSend('research', q, { fromResearchPage: true });
    },
    openAssistantResearch: (q) => {
      setAssistantMode('research');
      if (q) setResearchDraft(q);
      setAssistantOpen(true);
    },
    renameResearchResult: (name) =>
      setResearchResult((prev) => (prev ? { ...prev, name } : prev)),
  };

  return (
    <div className="min-h-screen flex bg-[var(--fs-bg)] text-[var(--fs-ink)]">
      <Sidebar
        activePage={activePage}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Responsive header: clean 2-row native bar on mobile (<md), balanced 3-zone bar on md+ */}
        <header className="no-print sticky top-0 z-30 flex flex-col md:grid md:grid-cols-[1fr_auto_1fr] md:items-center md:h-16 md:px-6 lg:px-8 md:gap-3 border-b border-[var(--fs-line)] bg-[var(--fs-surface)]/95 backdrop-blur-sm shrink-0">
          {/* Mobile Row 1 / Desktop Zone 1: Menu + Brand (mobile) or Page Title (md+) */}
          <div className="flex items-center justify-between md:justify-start gap-2 min-w-0 h-14 px-3 sm:px-4 md:h-auto md:px-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label={tr("Menü öffnen")}
                aria-expanded={mobileMenuOpen}
                className="lg:hidden w-9 h-9 grid place-items-center rounded-lg border border-[var(--fs-line)] bg-[var(--fs-surface)] text-[var(--fs-ink-2)] hover:text-[var(--fs-accent)] hover:border-[var(--fs-accent)] active:scale-95 transition-all duration-200 cursor-pointer shrink-0"
              >
                <Menu
                  className={[
                    'w-4 h-4 transition-transform duration-300',
                    mobileMenuOpen ? 'rotate-90 scale-95' : '',
                  ].join(' ')}
                />
              </button>

              {/* Compact FinSight brand on mobile for clear top-bar identity */}
              <a
                href="#/"
                className="flex md:hidden items-center gap-2 min-w-0"
                title="FinSight AI"
              >
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 64 64"
                  aria-hidden="true"
                  className="shrink-0 rounded-[6px] ring-1 ring-[var(--fs-line)]"
                >
                  <rect width="64" height="64" rx="15" fill="#ffffff" />
                  <path d="M14 48V34l9-5v19Z" fill="#0b1426" />
                  <path d="M27 48V25l9-5v28Z" fill="#2748b8" />
                  <path d="M40 48V16l9-5v37Z" fill="#0d9488" />
                </svg>
                <span className="font-display font-bold text-[14.5px] tracking-tight text-[var(--fs-ink)] truncate">
                  FinSight AI
                </span>
              </a>

              {/* Page title + scenario on md+ */}
              <div className="hidden md:flex items-center gap-2 min-w-0 text-[13.5px]">
                <span className="font-display font-semibold text-[var(--fs-ink)] truncate">
                  {currentNavLabelText}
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

            {/* Mobile right utilities (aligned strictly to h-9 with Menu) */}
            <div className="flex md:hidden items-center gap-1.5 shrink-0">
              <LanguageMenu lang={lang} onSelect={setLang} compact />
              <button
                type="button"
                onClick={() => setDarkMode((v) => !v)}
                aria-label={darkMode ? tr('Helles Design aktivieren') : tr('Dunkles Design aktivieren')}
                title={darkMode ? tr('Helles Design') : tr('Dunkles Design')}
                className="w-9 h-9 rounded-lg border border-[var(--fs-line)] bg-[var(--fs-surface)] grid place-items-center text-[var(--fs-ink-2)] hover:text-[var(--fs-ink)] hover:border-[var(--fs-line-strong)] transition-colors cursor-pointer shrink-0"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Mobile Row 2 / Desktop Zone 2: Primary analyst actions (auto-collapses on mobile scroll down) */}
          <div
            className={[
              'grid transition-[grid-template-rows,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] md:block md:opacity-100 md:pointer-events-auto',
              mobileActionsHidden
                ? 'grid-rows-[0fr] opacity-0 pointer-events-none'
                : 'grid-rows-[1fr] opacity-100 pointer-events-auto',
            ].join(' ')}
          >
            <div className="overflow-hidden md:overflow-visible">
              <div className="px-3 sm:px-4 pb-2.5 pt-2 border-t border-[var(--fs-line)]/70 bg-[var(--fs-surface-2)]/35 md:border-t-0 md:bg-transparent md:p-0">
                <div className="grid grid-cols-2 gap-2 md:flex md:items-center md:justify-center md:gap-1.5 md:p-1 md:rounded-xl md:border md:border-[var(--fs-line-strong)] md:bg-[var(--fs-surface-2)]/80">
                  <button
                    type="button"
                    onClick={() => {
                      if (activePage === 'research' || activePage === 'market') {
                        setAssistantMode('research');
                      }
                      setAssistantOpen(true);
                    }}
                    className="inline-flex items-center justify-center gap-2 h-9 md:h-auto px-3 md:px-4 md:py-1.5 rounded-lg bg-[var(--fs-accent)] text-white dark:text-[#070d1c] text-[13px] font-semibold hover:opacity-90 active:scale-[0.99] transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <AiLogo className="w-[17px] h-[17px] shrink-0" />
                    <span className="truncate">{tr("KI-Assistent")}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setImportEverOpened(true);
                      setImportOpen(true);
                    }}
                    title={tr("Finanzdaten aus Excel oder CSV importieren")}
                    aria-label={tr("Excel importieren")}
                    className={[
                      'inline-flex items-center justify-center gap-1.5 h-9 md:h-auto px-3 md:px-3.5 md:py-1.5 rounded-lg border border-[var(--fs-line)] md:border-0 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                      importFileName
                        ? 'bg-[var(--fs-pos-soft)] text-[var(--fs-pos)] border-[var(--fs-pos)]/30'
                        : 'bg-[var(--fs-surface)] md:bg-transparent text-[var(--fs-ink)] hover:bg-[var(--fs-surface)]',
                    ].join(' ')}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                    <span className="min-[390px]:hidden truncate">
                      {importFileName ? tr('Excel aktiv') : 'Excel'}
                    </span>
                    <span className="hidden min-[390px]:inline truncate">
                      {importFileName ? tr('Excel aktiv') : tr('Excel importieren')}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Desktop Zone 3: Language + Theme utilities */}
          <div className="hidden md:flex items-center justify-end gap-2 shrink-0">
            <LanguageMenu lang={lang} onSelect={setLang} />
            <button
              type="button"
              onClick={() => setDarkMode((v) => !v)}
              aria-label={darkMode ? tr('Helles Design aktivieren') : tr('Dunkles Design aktivieren')}
              title={darkMode ? tr('Helles Design') : tr('Dunkles Design')}
              className="w-9 h-9 rounded-lg border border-[var(--fs-line)] bg-[var(--fs-surface)] grid place-items-center text-[var(--fs-ink-2)] hover:text-[var(--fs-ink)] hover:border-[var(--fs-line-strong)] transition-colors cursor-pointer shrink-0"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          <FinSightContext.Provider key={lang} value={state}>{children}</FinSightContext.Provider>
        </main>

        {/* Clean minimal footer */}
        <footer className="mt-auto px-4 sm:px-6 lg:px-8 py-5 border-t border-[var(--fs-line)] text-center text-[12.5px] text-[var(--fs-ink-3)]">
          © 2026 Mohammed Amine Smali
        </footer>
      </div>

      {/* Discreet mobile floating AI Assistant button when header Row 2 is collapsed */}
      <button
        type="button"
        onClick={() => {
          if (activePage === 'research' || activePage === 'market') {
            setAssistantMode('research');
          }
          setAssistantOpen(true);
        }}
        aria-label={tr("KI-Assistent")}
        title={tr("KI-Assistent")}
        className={[
          'no-print md:hidden fixed bottom-5 right-4 z-30 h-12 w-12 rounded-full bg-[var(--fs-accent)] text-[var(--fs-surface)] shadow-[0_10px_28px_-6px_rgba(15,23,42,0.5)] ring-1 ring-white/20 grid place-items-center transition-all duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-95 cursor-pointer',
          mobileActionsHidden && !assistantOpen && !mobileMenuOpen && !importOpen
            ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
            : 'opacity-0 translate-y-3 scale-90 pointer-events-none',
        ].join(' ')}
      >
        <AiLogo className="w-6 h-6" />
      </button>

      {/* Expandable AI Financial Assistant */}
      {isPublic ? (assistantOpen && <Unavailable close={()=>setAssistantOpen(false)} />) : <AssistantDrawer fiscalYear={chatYear}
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
      />}

      {/* Client-side Excel / CSV Import Modal */}
      {importEverOpened && (
        <Suspense fallback={null}>
          <ExcelImportModal
            open={importOpen}
            onClose={() => setImportOpen(false)}
            currentBase={baseValues}
            currentCompanyName={companyName}
            activeImportName={importFileName}
            onApply={handleApplyExcelImport}
            onClearImport={handleClearImport}
          />
        </Suspense>
      )}
    </div>
  );
}
