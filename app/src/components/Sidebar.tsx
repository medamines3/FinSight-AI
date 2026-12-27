import { tr } from '@/lib/i18n';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import {
  LayoutDashboard,
  GitCompareArrows,
  SlidersHorizontal,
  SearchCheck,
  TrendingUp,
  FileSpreadsheet,
  PanelLeftClose,
  PanelLeftOpen,
  ExternalLink,
  X,
} from 'lucide-react';

const LINKEDIN_URL = 'https://www.linkedin.com/in/mohammed-amine-smali/';
const LINKEDIN_DISPLAY_URL = 'linkedin.com/in/mohammed-amine-smali';

export type PageId =
  | 'dashboard'
  | 'szenarien'
  | 'sensitivitaet'
  | 'research'
  | 'market'
  | 'berichte';

export const PAGE_PATHS = {
  dashboard: '/',
  szenarien: '/szenarien',
  sensitivitaet: '/sensitivitaet',
  research: '/research',
  market: '/market',
  berichte: '/berichte',
} as const satisfies Record<PageId, string>;

export const NAV_ITEMS: Array<{
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'szenarien', label: 'Szenarioplanung', icon: GitCompareArrows },
  { id: 'sensitivitaet', label: 'Risiko & Sensitivität', icon: SlidersHorizontal },
  { id: 'research', label: 'Unternehmensanalyse', icon: SearchCheck },
  { id: 'market', label: 'Markt & Wettbewerb', icon: TrendingUp },
  { id: 'berichte', label: 'Finanzreporting', icon: FileSpreadsheet },
];

interface SidebarProps {
  activePage: PageId;
  collapsed: boolean;
  mobileOpen: boolean;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
}

export function Sidebar({
  activePage,
  collapsed,
  mobileOpen,
  onToggleCollapse,
  onCloseMobile,
}: SidebarProps) {
  const [closing, setClosing] = useState(false);
  const wasOpenRef = useRef(mobileOpen);
  const [linkedinOpen, setLinkedinOpen] = useState(false);
  const [linkedinClosing, setLinkedinClosing] = useState(false);
  const linkedinTimerRef = useRef<number | null>(null);

  const openLinkedInModal = useCallback(() => {
    if (linkedinTimerRef.current !== null) {
      window.clearTimeout(linkedinTimerRef.current);
      linkedinTimerRef.current = null;
    }
    setLinkedinClosing(false);
    setLinkedinOpen(true);
  }, []);

  const closeLinkedInModal = useCallback(() => {
    setLinkedinClosing(true);
    if (linkedinTimerRef.current !== null) {
      window.clearTimeout(linkedinTimerRef.current);
    }
    linkedinTimerRef.current = window.setTimeout(() => {
      setLinkedinOpen(false);
      setLinkedinClosing(false);
      linkedinTimerRef.current = null;
    }, 210);
  }, []);

  useEffect(() => {
    return () => {
      if (linkedinTimerRef.current !== null) {
        window.clearTimeout(linkedinTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!linkedinOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLinkedInModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [linkedinOpen, closeLinkedInModal]);

  useEffect(() => {
    if (mobileOpen) {
      wasOpenRef.current = true;
      setClosing(false);
      return;
    }
    if (!wasOpenRef.current) return;
    wasOpenRef.current = false;
    setClosing(true);
    const timer = window.setTimeout(() => setClosing(false), 400);
    return () => window.clearTimeout(timer);
  }, [mobileOpen]);

  const showMobileEffects = mobileOpen || closing;

  return (
    <>
      {/* Animated blurred backdrop */}
      <div
        className={[
          'fixed inset-0 z-40 lg:hidden no-print transition-all',
          mobileOpen
            ? 'duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] opacity-100 bg-slate-950/65 backdrop-blur-[6px] pointer-events-auto'
            : 'duration-[340ms] ease-[cubic-bezier(0.4,0,1,1)] opacity-0 bg-slate-950/0 backdrop-blur-none pointer-events-none',
        ].join(' ')}
        onClick={onCloseMobile}
        aria-hidden="true"
      />

      <aside
        aria-label={tr("Hauptnavigation")}
        className={[
          'no-print fixed lg:sticky top-0 left-0 z-50 lg:z-30 h-screen flex flex-col border-r overflow-hidden shrink-0',
          mobileOpen
            ? 'transition-[width,transform,box-shadow] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] translate-x-0 shadow-[0_24px_80px_-12px_rgba(3,7,18,0.85)]'
            : 'transition-[width,transform,box-shadow] duration-[360ms] ease-[cubic-bezier(0.32,0.72,0,1)] -translate-x-full lg:translate-x-0 shadow-none',
          'bg-[var(--fs-sidebar)] border-[var(--fs-sidebar-border)] text-[var(--fs-sidebar-ink)]',
          collapsed ? 'lg:w-[74px]' : 'lg:w-[248px]',
          'w-[272px]',
        ].join(' ')}
      >
        {/* Subtle luminous sweep along right edge when mobile drawer opens or closes */}
        {showMobileEffects && (
          <>
            <div
              aria-hidden="true"
              className="lg:hidden pointer-events-none absolute inset-y-0 right-0 w-[1.5px] overflow-hidden z-20"
            >
              <div
                key={mobileOpen ? 'edge-open' : 'edge-close'}
                className={[
                  'h-1/2 w-full bg-gradient-to-b from-transparent via-[#7f9cff] to-transparent',
                  mobileOpen ? 'fs-drawer-edge' : 'fs-drawer-edge-out',
                ].join(' ')}
              />
            </div>
            <div
              aria-hidden="true"
              className={[
                'lg:hidden pointer-events-none absolute -top-20 -left-16 h-56 w-56 rounded-full bg-[#2748b8]/25 blur-3xl transition-opacity duration-300',
                mobileOpen ? 'opacity-100' : 'opacity-0',
              ].join(' ')}
            />
          </>
        )}

        {/* Brand */}
        <div
          className={[
            'relative flex items-center h-16 border-b border-[var(--fs-sidebar-border)] px-4 shrink-0',
            collapsed ? 'lg:justify-center lg:px-0' : 'justify-between',
          ].join(' ')}
        >
          <a
            href="#/"
            onClick={onCloseMobile}
            className="flex items-center gap-3 text-left min-w-0 cursor-pointer group"
            title="FinSight AI"
          >
            <svg
              width="30"
              height="30"
              viewBox="0 0 64 64"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect width="64" height="64" rx="15" fill="#ffffff" />
              <path d="M14 48V34l9-5v19Z" fill="#0b1426" />
              <path d="M27 48V25l9-5v28Z" fill="#2748b8" />
              <path d="M40 48V16l9-5v37Z" fill="#0d9488" />
            </svg>
            <span
              className={[
                'font-display font-bold text-[15.5px] tracking-tight text-white whitespace-nowrap',
                collapsed ? 'lg:hidden' : '',
              ].join(' ')}
            >
              FinSight AI
            </span>
          </a>

          <button
            type="button"
            onClick={onCloseMobile}
            title={tr("Menü schließen")}
            aria-label={tr("Menü schließen")}
            className={[
              'lg:hidden absolute right-3 top-1/2 -translate-y-1/2 z-30 w-8 h-8 grid place-items-center group rounded-lg text-[var(--fs-sidebar-ink)]/85 hover:text-white hover:bg-white/[0.08] transition-all duration-200 cursor-pointer',
              closing ? '-translate-x-1 opacity-0' : 'translate-x-0 opacity-100',
            ].join(' ')}
          >
            <PanelLeftClose className="w-[17px] h-[17px] transition-transform duration-200 group-hover:-translate-x-0.5" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="relative z-10 flex-1 overflow-y-auto fs-scroll px-3 py-5 flex flex-col gap-1">
          {NAV_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            const delay = mobileOpen
              ? `${60 + idx * 42}ms`
              : closing
                ? `${(NAV_ITEMS.length - 1 - idx) * 26}ms`
                : undefined;
            return (
              <a
                key={`${item.id}-${mobileOpen ? 'open' : closing ? 'closing' : 'idle'}`}
                href={'#'+PAGE_PATHS[item.id]}
                onClick={onCloseMobile}
                title={tr(item.label)}
                aria-current={active ? 'page' : undefined}
                style={delay ? { animationDelay: delay } : undefined}
                className={[
                  'w-full flex items-center gap-3 rounded-lg text-[13.5px] font-medium whitespace-nowrap transition-[color,background-color,transform] duration-150 hover:translate-x-0.5 cursor-pointer',
                  mobileOpen
                    ? 'fs-nav-cascade lg:animate-none'
                    : closing
                      ? 'fs-nav-cascade-out lg:animate-none'
                      : '',
                  collapsed ? 'lg:justify-center lg:px-0 lg:py-2.5 px-3 py-2.5' : 'px-3 py-2.5',
                  active
                    ? 'bg-[var(--fs-sidebar-active)] text-white'
                    : 'text-[var(--fs-sidebar-ink)] hover:bg-white/[0.06] hover:text-white',
                ].join(' ')}
              >
                <Icon
                  className={[
                    'w-[17px] h-[17px] shrink-0 transition-transform duration-200',
                    active ? 'text-[#8fa9ff]' : 'text-current',
                  ].join(' ')}
                />
                <span className={collapsed ? 'lg:hidden truncate' : 'truncate'}>
                  {tr(item.label)}
                </span>
              </a>
            );
          })}
        </nav>

        {/* Footer controls */}
        <div
          className={[
            'border-t border-[var(--fs-sidebar-border)] p-3 flex flex-col gap-2 shrink-0 transition-all duration-250 lg:opacity-100 lg:translate-x-0',
            closing ? 'opacity-0 -translate-x-2' : 'opacity-100 translate-x-0',
          ].join(' ')}
        >
          <button
            type="button"
            onClick={onToggleCollapse}
            title={collapsed ? tr('Seitenleiste ausklappen') : tr('Seitenleiste einklappen')}
            aria-label={collapsed ? tr('Seitenleiste ausklappen') : tr('Seitenleiste einklappen')}
            className={[
              'hidden lg:flex w-full items-center gap-3 rounded-lg text-[13px] font-medium text-[var(--fs-sidebar-ink)] hover:bg-white/[0.06] hover:text-white transition-colors cursor-pointer whitespace-nowrap',
              collapsed ? 'justify-center px-0 py-2' : 'px-3 py-2',
            ].join(' ')}
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4 shrink-0" />
            ) : (
              <>
                <PanelLeftClose className="w-4 h-4 shrink-0" />
                <span>{tr("Einklappen")}</span>
              </>
            )}
          </button>

          <a
            href={LINKEDIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              e.preventDefault();
              openLinkedInModal();
            }}
            title={tr("LinkedIn-Profil von Mohammed Amine Smali öffnen")}
            aria-label={tr("LinkedIn-Profil von Mohammed Amine Smali öffnen")}
            className={[
              'group flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-white/[0.06] transition-colors cursor-pointer',
              collapsed ? 'lg:justify-center lg:px-0' : '',
            ].join(' ')}
          >
            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-full bg-[#1a2c56] border border-[#2c447e] group-hover:border-[#7f9cff] text-white font-display font-semibold text-xs grid place-items-center shrink-0 transition-colors"
            >
              MS
            </span>
            <span
              className={[
                'text-[12.5px] font-medium text-[#d4ddf2] group-hover:text-white truncate flex-1 transition-colors',
                collapsed ? 'lg:hidden' : '',
              ].join(' ')}
            >
              Mohammed Amine Smali
            </span>
            <ExternalLink
              aria-hidden="true"
              className={[
                'fs-ext-arrow w-3.5 h-3.5 shrink-0 text-[var(--fs-sidebar-ink)] group-hover:text-[#8fa9ff] transition-colors',
                collapsed ? 'lg:hidden' : '',
              ].join(' ')}
            />
          </a>
        </div>
      </aside>

      {linkedinOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="no-print fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="linkedin-redirect-title"
          >
            <div
              className={[
                'absolute inset-0 bg-[var(--fs-sidebar)]/65 backdrop-blur-[6px]',
                linkedinClosing ? 'fs-backdrop-fade-out' : 'fs-backdrop-fade',
              ].join(' ')}
              onClick={closeLinkedInModal}
              aria-hidden="true"
            />

            <div
              className={[
                'relative z-10 w-full max-w-[440px] overflow-hidden rounded-2xl border border-[var(--fs-line-strong)] bg-[var(--fs-surface)] shadow-[var(--fs-shadow-modal)]',
                linkedinClosing ? 'fs-modal-exit' : 'fs-modal-spring',
              ].join(' ')}
            >
              {/* Hero header */}
              <div className="relative overflow-hidden bg-[var(--fs-hero-bg)] px-5 pt-4 pb-4 text-[var(--fs-hero-ink)]">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-0 right-0 h-[1.5px] overflow-hidden"
                >
                  <div className="fs-sheen-bar h-full w-1/3 bg-linear-to-r from-transparent via-[var(--fs-hero-accent)] to-transparent" />
                </div>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-14 -right-10 h-36 w-36 rounded-full bg-[#0a66c2] opacity-30 blur-3xl"
                />

                <div className="relative flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      aria-hidden="true"
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#0a66c2] text-white shadow-sm ring-1 ring-white/20"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="h-5 w-5 fill-current"
                        aria-hidden="true"
                      >
                        <path d="M6.94 8.5H3.56V19.5H6.94V8.5ZM5.25 3.5C4.14 3.5 3.25 4.39 3.25 5.5C3.25 6.6 4.14 7.5 5.25 7.5C6.35 7.5 7.25 6.6 7.25 5.5C7.25 4.39 6.35 3.5 5.25 3.5ZM20.44 13.02C20.44 9.88 18.76 8.22 16.16 8.22C14.37 8.22 13.48 9.2 13.02 9.93V8.5H9.65C9.7 9.48 9.65 19.5 9.65 19.5H13.02V13.36C13.02 13.02 13.05 12.69 13.15 12.45C13.42 11.78 14.03 11.09 15.07 11.09C16.41 11.09 17.06 12.11 17.06 13.61V19.5H20.44V13.02Z" />
                      </svg>
                    </div>
                    <div className="min-w-0">
                      <h2
                        id="linkedin-redirect-title"
                        className="font-display text-[16px] font-semibold tracking-[-0.01em] text-[var(--fs-hero-ink)]"
                      >
                        {tr('Weiterleitung zu LinkedIn', 'Redirecting to LinkedIn')}
                      </h2>
                      <p className="mt-0.5 text-[12px] text-[var(--fs-hero-ink)]/80">
                        {tr('Externer Link · linkedin.com', 'External link · linkedin.com')}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={closeLinkedInModal}
                    aria-label={tr('Schließen', 'Close')}
                    className="shrink-0 cursor-pointer rounded-lg p-1.5 text-[var(--fs-hero-muted)] transition-colors hover:bg-[var(--fs-hero-ink)]/10 hover:text-[var(--fs-hero-ink)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Body */}
              <div className="space-y-4 p-5">
                <p className="text-[13.5px] leading-relaxed text-[var(--fs-ink-2)]">
                  {tr(
                    'Dieser Link leitet Sie weiter zu linkedin.com zum LinkedIn-Profil von Mohammed Amine Smali – für weitere Informationen, Projekte und direkten Kontakt.',
                    'This link will redirect you to linkedin.com to the LinkedIn profile of Mohammed Amine Smali — for more information, projects, and direct contact.'
                  )}
                </p>

                <div className="flex items-center gap-3 rounded-xl border border-[var(--fs-line)] bg-[var(--fs-surface-2)] px-3.5 py-2.5">
                  <span
                    aria-hidden="true"
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#1a2c56] border border-[#2c447e] font-display text-xs font-semibold text-white"
                  >
                    MS
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-semibold text-[var(--fs-ink)]">
                      Mohammed Amine Smali
                    </div>
                    <div className="truncate font-mono-num text-[11.5px] text-[var(--fs-ink-3)]">
                      {LINKEDIN_DISPLAY_URL}
                    </div>
                  </div>
                  <ExternalLink
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-[var(--fs-ink-3)]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={closeLinkedInModal}
                    className="inline-flex h-10 cursor-pointer items-center justify-center rounded-xl border border-[var(--fs-line-strong)] bg-[var(--fs-surface)] px-4 text-[13px] font-medium text-[var(--fs-ink)] transition-colors hover:border-[var(--fs-accent)] hover:bg-[var(--fs-surface-2)]"
                  >
                    {tr('Abbrechen', 'Cancel')}
                  </button>
                  <a
                    href={LINKEDIN_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={closeLinkedInModal}
                    className="fs-btn-lift inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--fs-accent)] px-4 text-[13px] font-semibold text-[var(--fs-surface)] transition-opacity hover:opacity-90"
                  >
                    <span className="truncate">{tr('Zu LinkedIn', 'Open LinkedIn')}</span>
                    <ExternalLink aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                  </a>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
