import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Clock,
  ExternalLink,
  Globe,
  Minus,
  Radio,
  RefreshCw,
} from 'lucide-react';
import { getLang, locale, tr } from '@/lib/i18n';
import { AiLogo } from '@/components/AiLogo';

export type NewsRegion = 'de' | 'eu' | 'global';
export type NewsCategory = 'all' | 'energy' | 'commodities' | 'macro' | 'risks';
type NewsSentiment = 'positive' | 'neutral' | 'risk';

interface NewsItem {
  title: string;
  category: Exclude<NewsCategory, 'all'>;
  dateLabel: string;
  summary: string;
  impact: string;
  sentiment: NewsSentiment;
  sourceName: string;
  sourceUrl: string;
}

interface NewsSource {
  url: string;
  title: string;
}

interface MarketNewsPayload {
  region: NewsRegion;
  category: NewsCategory;
  lang: 'de' | 'en';
  provider?: 'gemini' | 'rss';
  updatedAt: string;
  summary: string;
  items: NewsItem[];
  sources: NewsSource[];
}

interface MarketNewsSectionProps {
  onAnalyzeImpact: (prompt: string) => void;
}

const CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_PREFIX = 'fs-market-news-v4:';

const REGIONS: ReadonlyArray<{ id: NewsRegion; de: string; en: string }> = [
  { id: 'de', de: 'Deutschland', en: 'Germany' },
  { id: 'eu', de: 'Europa', en: 'Europe' },
  { id: 'global', de: 'Welt', en: 'Global' },
];

const CATEGORIES: ReadonlyArray<{ id: NewsCategory; de: string; en: string }> = [
  { id: 'all', de: 'Alle', en: 'All' },
  { id: 'energy', de: 'Energie', en: 'Energy' },
  { id: 'commodities', de: 'Rohstoffe', en: 'Commodities' },
  { id: 'macro', de: 'Makrotrends', en: 'Macro' },
  { id: 'risks', de: 'Risiken', en: 'Risks' },
];

const CATEGORY_LABEL: Record<Exclude<NewsCategory, 'all'>, { de: string; en: string }> = {
  energy: { de: 'Energiepreise', en: 'Energy prices' },
  commodities: { de: 'Rohstoffe & Industrie', en: 'Commodities & industry' },
  macro: { de: 'Makrotrends', en: 'Macro trends' },
  risks: { de: 'Risiken', en: 'Risks' },
};

function isSafeHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function readClientCache(key: string): MarketNewsPayload | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; payload?: MarketNewsPayload };
    if (!parsed.savedAt || !parsed.payload) return null;
    if (Date.now() - parsed.savedAt > CACHE_TTL_MS) {
      localStorage.removeItem(CACHE_PREFIX + key);
      return null;
    }
    return parsed.payload;
  } catch {
    return null;
  }
}

function writeClientCache(key: string, payload: MarketNewsPayload): void {
  try {
    localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ savedAt: Date.now(), payload }));
  } catch {
    // ignore quota errors
  }
}

function formatUpdatedAt(iso: string): string {
  try {
    return new Date(iso).toLocaleString(locale(), {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function SentimentLabel({ sentiment }: { sentiment: NewsSentiment }) {
  if (sentiment === 'positive') {
    return (
      <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--fs-pos)] whitespace-nowrap shrink-0">
        <ArrowUpRight className="h-3.5 w-3.5" />
        <span>{tr('Günstig', 'Favourable')}</span>
      </span>
    );
  }
  if (sentiment === 'risk') {
    return (
      <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--fs-neg)] whitespace-nowrap shrink-0">
        <AlertTriangle className="h-3.5 w-3.5" />
        <span>{tr('Risiko', 'Risk')}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--fs-ink-3)] whitespace-nowrap shrink-0">
      <Minus className="h-3.5 w-3.5" />
      <span>{tr('Neutral', 'Neutral')}</span>
    </span>
  );
}

export function MarketNewsSection({ onAnalyzeImpact }: MarketNewsSectionProps) {
  const lang = getLang();
  const [region, setRegion] = useState<NewsRegion>('de');
  const [category, setCategory] = useState<NewsCategory>('all');
  const [data, setData] = useState<MarketNewsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const fetchNews = useCallback(
    async (targetRegion: NewsRegion, targetCategory: NewsCategory, forceRefresh: boolean) => {
      const cacheKey = `${targetRegion}:${targetCategory}:${lang}`;
      if (!forceRefresh) {
        const cached = readClientCache(cacheKey);
        if (cached && cached.items.length > 0) {
          setData(cached);
          setError(null);
          setLoading(false);
          return;
        }
      }

      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      setLoading(true);
      setError(null);

      try {
        const {fetchRssNews} = await import('@/lib/feeds');
        const payload = await fetchRssNews(ctrl.signal, targetRegion, targetCategory, lang);
        if (ctrl.signal.aborted) return;
        setData(payload);
        if (payload.items.length > 0) {
          writeClientCache(cacheKey, payload);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(
          tr(
            'Verbindung zum Nachrichtendienst fehlgeschlagen. Bitte später erneut versuchen.',
            'Could not connect to the news service. Please try again later.',
          ),
        );
        setData(null);
      } finally {
        if (abortRef.current === ctrl) {
          setLoading(false);
        }
      }
    },
    [lang],
  );

  useEffect(() => {
    void fetchNews(region, category, false);
    return () => {
      abortRef.current?.abort();
    };
  }, [region, category, fetchNews]);

  const activeRegionLabel = REGIONS.find((r) => r.id === region)?.[lang] ?? region;
  const activeCategoryLabel = CATEGORIES.find((c) => c.id === category)?.[lang] ?? category;

  return (
    <section
      aria-labelledby="live-news-heading"
      className="bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 sm:p-6 space-y-5"
    >
      {/* Header + Symmetrical Full-Width Live Ticker Bar */}
      <div className="space-y-3">
        <div className="grid grid-cols-2 lg:grid-cols-[1.15fr_0.85fr_1.25fr_0.95fr] items-stretch gap-1 p-1 rounded-xl border border-[var(--fs-line)] bg-[var(--fs-surface-2)] text-[12px] sm:text-[12.5px]">
          <div className="flex items-center justify-center gap-1.5 min-h-9 lg:min-h-8 px-2 py-1 rounded-lg text-[var(--fs-ink)] font-semibold min-w-0 lg:border-r lg:border-[var(--fs-line)] lg:rounded-r-none">
            <Radio
              className={[
                'h-3.5 w-3.5 shrink-0 text-[var(--fs-pos)]',
                !error ? 'animate-pulse' : 'opacity-50',
              ].join(' ')}
              aria-hidden="true"
            />
            <span className="whitespace-nowrap">
              {data?.provider === 'rss'
                ? tr('Live-Marktfeed', 'Live Market Feed')
                : tr('Live-Marktbriefing', 'Live Market Briefing')}
            </span>
          </div>

          <div className="flex items-center justify-center gap-1.5 min-h-9 lg:min-h-8 px-2 py-1 rounded-lg text-[var(--fs-ink-2)] font-medium min-w-0 lg:border-r lg:border-[var(--fs-line)] lg:rounded-none">
            <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--fs-ink-3)]" aria-hidden="true" />
            <span className="whitespace-nowrap">{activeRegionLabel}</span>
          </div>

          <div className="flex items-center justify-center gap-1.5 min-h-9 lg:min-h-8 px-2 py-1 rounded-lg font-mono-num text-[var(--fs-ink-2)] sm:text-[var(--fs-ink-3)] min-w-0">
            <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--fs-ink-3)]" aria-hidden="true" />
            <span className="whitespace-nowrap text-[11.5px] sm:text-[12px]">
              {data?.updatedAt && !loading ? (
                <>
                  <span className="hidden min-[440px]:inline">{tr('Stand', 'Updated')} </span>
                  {formatUpdatedAt(data.updatedAt)}
                </>
              ) : loading ? (
                tr('Lade …', 'Loading …')
              ) : (
                <>
                  <span className="hidden min-[440px]:inline">{tr('Stand', 'Updated')} </span>—
                </>
              )}
            </span>
          </div>

          <button
            type="button"
            onClick={() => void fetchNews(region, category, true)}
            disabled={loading}
            aria-label={loading ? tr('Aktualisiere …', 'Refreshing …') : tr('Aktualisieren', 'Refresh')}
            className="flex items-center justify-center gap-1.5 min-h-9 lg:min-h-8 px-2.5 py-1 rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface)] text-[12px] sm:text-[12.5px] font-medium text-[var(--fs-ink)] hover:border-[var(--fs-accent)] hover:text-[var(--fs-accent)] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 disabled:cursor-wait shadow-2xs"
          >
            <RefreshCw className={['h-3.5 w-3.5 shrink-0', loading ? 'animate-spin text-[var(--fs-accent)]' : ''].join(' ')} />
            <span>
              {loading ? tr('Aktualisiere …', 'Refreshing …') : tr('Aktualisieren', 'Refresh')}
            </span>
          </button>
        </div>

        <h2 id="live-news-heading" className="font-display text-[19px] sm:text-[20px] font-semibold tracking-tight text-balance">
          {tr('Aktuelle Wirtschaftsnachrichten & Risiken', 'Latest economic news & risks')}
        </h2>
      </div>

      {/* Controls Toolbar: Symmetrical Region switch + Category filters */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,320px)_1fr] items-stretch gap-2.5 sm:gap-3 pb-4 border-b border-[var(--fs-line)]">
        <div
          role="group"
          aria-label={tr('Region wählen', 'Select region')}
          className="grid grid-cols-3 items-stretch h-10 w-full gap-0.5 p-1 rounded-xl bg-[var(--fs-surface-2)] border border-[var(--fs-line)]"
        >
          {REGIONS.map((item) => {
            const active = region === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setRegion(item.id)}
                className={[
                  'flex items-center justify-center h-full px-1.5 rounded-lg border text-[12.5px] font-medium transition-all duration-200 whitespace-nowrap cursor-pointer',
                  active
                    ? 'bg-[var(--fs-surface)] text-[var(--fs-ink)] border-[var(--fs-line-strong)] shadow-xs'
                    : 'border-transparent text-[var(--fs-ink-2)] hover:text-[var(--fs-ink)]',
                ].join(' ')}
              >
                <span className="truncate">{tr(item.de, item.en)}</span>
              </button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label={tr('Kategorie filtern', 'Filter category')}
          className="grid grid-cols-6 sm:grid-cols-5 items-stretch sm:h-10 w-full gap-0.5 p-1 rounded-xl bg-[var(--fs-surface-2)] border border-[var(--fs-line)]"
        >
          {CATEGORIES.map((item, idx) => {
            const active = category === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(item.id)}
                className={[
                  'flex items-center justify-center h-9 sm:h-full px-2 rounded-lg text-[12.5px] font-medium transition-all duration-200 whitespace-nowrap cursor-pointer',
                  idx < 3 ? 'col-span-2 sm:col-span-1' : 'col-span-3 sm:col-span-1',
                  active
                    ? 'bg-[var(--fs-accent)] text-white dark:text-[#070d1c] shadow-sm'
                    : 'text-[var(--fs-ink-2)] hover:text-[var(--fs-ink)] hover:bg-[var(--fs-surface)]/70',
                ].join(' ')}
              >
                <span className="truncate">{tr(item.de, item.en)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Loading Skeletons */}
      {loading && (
        <div className="space-y-4" aria-busy="true" aria-live="polite">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="rounded-xl border border-[var(--fs-line)] p-4 space-y-3 animate-pulse"
              >
                <div className="h-3 w-40 rounded bg-[var(--fs-surface-3)]" />
                <div className="h-5 w-11/12 rounded bg-[var(--fs-surface-3)]" />
                <div className="space-y-1.5">
                  <div className="h-3.5 w-full rounded bg-[var(--fs-surface-3)]" />
                  <div className="h-3.5 w-5/6 rounded bg-[var(--fs-surface-3)]" />
                </div>
                <div className="h-3 w-3/4 rounded bg-[var(--fs-surface-3)]" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Error State */}
      {!loading && error && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-[var(--fs-neg)]/25 bg-[var(--fs-neg-soft)] p-4 text-[13px] text-[var(--fs-neg)]">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <p className="leading-relaxed">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => void fetchNews(region, category, true)}
            className="self-start sm:self-auto px-3.5 py-1.5 rounded-lg border border-[var(--fs-neg)]/35 bg-[var(--fs-surface)] text-[12.5px] font-medium text-[var(--fs-neg)] hover:bg-[var(--fs-neg-soft)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {tr('Erneut versuchen', 'Try again')}
          </button>
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && data && data.items.length === 0 && (
        <div className="rounded-xl border border-dashed border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)]/50 p-6 text-center space-y-2">
          <p className="text-[14px] font-medium text-[var(--fs-ink)]">
            {tr(
              `Keine verifizierten Meldungen für ${activeRegionLabel} (${activeCategoryLabel}) gefunden.`,
              `No verified news items found for ${activeRegionLabel} (${activeCategoryLabel}).`,
            )}
          </p>
          <p className="text-[12.5px] text-[var(--fs-ink-3)]">
            {tr(
              'Versuchen Sie eine andere Region oder aktualisieren Sie den Abruf.',
              'Try selecting a different region or refreshing the feed.',
            )}
          </p>
        </div>
      )}

      {/* Populated State */}
      {!loading && !error && data && data.items.length > 0 && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {data.items.map((item, idx) => {
              const catText = CATEGORY_LABEL[item.category];
              const safeUrl = isSafeHttpUrl(item.sourceUrl) ? item.sourceUrl : '';
              return (
                <article
                  key={`${item.sourceUrl}-${idx}`}
                  style={{ animationDelay: `${Math.min(idx, 5) * 45}ms` }}
                  className="fs-stagger flex flex-col justify-between gap-3 rounded-xl border border-[var(--fs-line)] bg-[var(--fs-surface)] p-4 hover:border-[var(--fs-line-strong)] transition-colors"
                >
                  <div className="space-y-2">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-semibold text-[var(--fs-ink-2)] leading-snug">
                          {tr(catText.de, catText.en)}
                        </span>
                        <SentimentLabel sentiment={item.sentiment} />
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] sm:text-[12px] text-[var(--fs-ink-3)] leading-snug">
                        <span className="font-mono-num whitespace-nowrap">{item.dateLabel}</span>
                        {item.sourceName && (
                          <>
                            <span aria-hidden="true" className="text-[var(--fs-line-strong)]">·</span>
                            <span className="font-medium text-[var(--fs-ink-2)]/85">{item.sourceName}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <h3 className="font-display text-[15.5px] font-semibold leading-snug text-[var(--fs-ink)] text-balance">
                      {item.title}
                    </h3>

                    <p className="text-[13px] leading-relaxed text-[var(--fs-ink-2)] line-clamp-3">
                      {item.summary}
                    </p>

                    {item.impact && (
                      <p className="text-[12.5px] leading-relaxed text-[var(--fs-ink-2)] pt-2 border-t border-[var(--fs-line)]">
                        <strong className="font-medium text-[var(--fs-ink)]">
                          {tr('Planungsimpuls:', 'Planning impact:')}{' '}
                        </strong>
                        {item.impact}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-[12.5px]">
                    {safeUrl ? (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group inline-flex items-center gap-1.5 font-medium text-[var(--fs-accent)] hover:underline whitespace-nowrap shrink-0"
                      >
                        <span>{tr('Quelle öffnen', 'Open source')}</span>
                        <ExternalLink className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </a>
                    ) : (
                      <span className="text-[var(--fs-ink-3)]">{tr('Quelle nicht verfügbar', 'Source unavailable')}</span>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        onAnalyzeImpact(
                          tr(
                            `Analysiere die wirtschaftlichen Auswirkungen folgender aktueller Meldung auf Kosten, Umsatz und EBITDA-Marge (inkl. konkreter Planungsannahmen): "${item.title}" (${item.sourceName}, ${item.dateLabel}). Quelle: ${safeUrl}`,
                            `Analyse the economic impact of this recent news item on costs, revenue, and EBITDA margin (including concrete planning assumptions): "${item.title}" (${item.sourceName}, ${item.dateLabel}). Source: ${safeUrl}`,
                          ),
                        )
                      }
                      className="inline-flex items-center gap-1.5 font-medium text-[var(--fs-ink-2)] hover:text-[var(--fs-accent)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <AiLogo className="h-3.5 w-3.5" animated={false} />
                      <span>{tr('Impact analysieren', 'Analyse impact')}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {data.sources.length > 0 && (
            <div className="pt-3 border-t border-[var(--fs-line)] space-y-1.5">
              <div className="text-[12px] font-medium text-[var(--fs-ink-3)]">
                {data.provider === 'rss'
                  ? tr('Direkte RSS-Quellen', 'Direct RSS sources')
                  : tr('Verwendete Webquellen', 'Grounded web sources')}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                {data.sources.filter((s) => isSafeHttpUrl(s.url)).map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[var(--fs-ink-2)] hover:text-[var(--fs-accent)] hover:underline max-w-[260px] truncate"
                  >
                    <span className="truncate">{src.title}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
