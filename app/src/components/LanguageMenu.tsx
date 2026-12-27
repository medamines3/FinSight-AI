import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { tr, type Lang } from '@/lib/i18n';

const LANGUAGES: Array<{ code: Lang; name: string; badge: string }> = [
  { code: 'de', name: 'Deutsch', badge: 'DE' },
  { code: 'en', name: 'English', badge: 'EN' },
];

interface LanguageMenuProps {
  lang: Lang;
  onSelect: (lang: Lang) => void;
  /** Compact square icon-only trigger (ideal for mobile headers). */
  compact?: boolean;
}

export function LanguageMenu({ lang, onSelect, compact = false }: LanguageMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const current = LANGUAGES.find((item) => item.code === lang) ?? LANGUAGES[0];

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={tr('Sprache wählen', 'Select language')}
        title={`${tr('Sprache', 'Language')}: ${current.name}`}
        className={[
          'inline-flex items-center justify-center h-9 rounded-lg border transition-colors cursor-pointer shrink-0',
          compact ? 'w-9' : 'gap-1.5 px-2.5 text-[12px] font-semibold',
          open
            ? 'border-[var(--fs-accent)] bg-[var(--fs-surface-2)] text-[var(--fs-accent)]'
            : 'border-[var(--fs-line)] bg-[var(--fs-surface)] text-[var(--fs-ink-2)] hover:text-[var(--fs-ink)] hover:border-[var(--fs-line-strong)]',
        ].join(' ')}
      >
        <Globe className="w-4 h-4 shrink-0" aria-hidden="true" />
        {!compact && (
          <>
            <span className="uppercase tracking-wide text-[var(--fs-ink)]">
              {current.badge}
            </span>
            <ChevronDown
              className={[
                'w-3.5 h-3.5 shrink-0 text-[var(--fs-ink-3)] transition-transform duration-200',
                open ? 'rotate-180 text-[var(--fs-accent)]' : '',
              ].join(' ')}
              aria-hidden="true"
            />
          </>
        )}
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={tr('Sprache', 'Language')}
          className="fs-pop-in absolute right-0 top-[calc(100%+8px)] z-50 w-44 origin-top-right rounded-xl border border-[var(--fs-line-strong)] bg-[var(--fs-surface)] p-1.5 shadow-[var(--fs-shadow-modal)]"
        >
          <div className="px-2.5 pt-1 pb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--fs-ink-3)]">
            {tr('Sprache', 'Language')}
          </div>
          <div className="space-y-0.5">
            {LANGUAGES.map((item) => {
              const active = item.code === lang;
              return (
                <button
                  key={item.code}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    onSelect(item.code);
                    setOpen(false);
                  }}
                  className={[
                    'w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition-colors cursor-pointer text-left',
                    active
                      ? 'bg-[var(--fs-accent)]/10 text-[var(--fs-accent)] font-semibold'
                      : 'text-[var(--fs-ink)] hover:bg-[var(--fs-surface-2)] font-medium',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'inline-flex items-center justify-center w-6 h-5 rounded text-[10.5px] font-semibold tracking-wide shrink-0 border',
                      active
                        ? 'border-[var(--fs-accent)]/35 bg-[var(--fs-accent)] text-[var(--fs-surface)]'
                        : 'border-[var(--fs-line)] bg-[var(--fs-surface-2)] text-[var(--fs-ink-3)]',
                    ].join(' ')}
                  >
                    {item.badge}
                  </span>
                  <span className="flex-1 truncate">{item.name}</span>
                  {active && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
