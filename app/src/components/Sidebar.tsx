import { tr } from '@/lib/i18n';
import React, { useEffect, useRef, useState } from 'react';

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
} from 'lucide-react';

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
  { id: 'szenarien', label: 'Szenarioanalyse', icon: GitCompareArrows },
  { id: 'sensitivitaet', label: 'Sensitivitätsanalyse', icon: SlidersHorizontal },
  { id: 'research', label: 'Financial Research', icon: SearchCheck },
  { id: 'market', label: 'Marktintelligenz', icon: TrendingUp },
  { id: 'berichte', label: 'Finanzberichte', icon: FileSpreadsheet },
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
            href="https://www.linkedin.com/in/mohammed-amine-smali/"
            target="_blank"
            rel="noopener noreferrer"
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
    </>
  );
}
