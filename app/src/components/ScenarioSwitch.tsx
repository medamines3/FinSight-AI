import { tr } from '@/lib/i18n';
import React from 'react';
import { SCENARIO_TITLES, type ScenarioIndex } from '@/lib/finance';

interface ScenarioSwitchProps {
  selected: ScenarioIndex;
  onSelect: (index: ScenarioIndex) => void;
  compact?: boolean;
  fullWidth?: boolean;
  className?: string;
}

const SCENARIO_STYLES: Record<
  ScenarioIndex,
  { active: string; inactive: string }
> = {
  0: {
    active: 'bg-[var(--fs-pos)] text-white dark:text-[#070d1c] shadow-sm',
    inactive: 'text-[var(--fs-ink-2)] hover:text-[var(--fs-pos)] hover:bg-[var(--fs-pos-soft)]/70',
  },
  1: {
    active: 'bg-[var(--fs-accent)] text-white dark:text-[#070d1c] shadow-sm',
    inactive: 'text-[var(--fs-ink-2)] hover:text-[var(--fs-accent)] hover:bg-[var(--fs-accent-soft)]/70',
  },
  2: {
    active: 'bg-[var(--fs-neg)] text-white dark:text-[#070d1c] shadow-sm',
    inactive: 'text-[var(--fs-ink-2)] hover:text-[var(--fs-neg)] hover:bg-[var(--fs-neg-soft)]/70',
  },
};

export function ScenarioSwitch({
  selected,
  onSelect,
  compact = false,
  fullWidth = false,
  className = '',
}: ScenarioSwitchProps) {
  return (
    <div
      role="group"
      aria-label={tr("Szenario wählen")}
      className={[
        fullWidth
          ? 'grid grid-cols-3 items-stretch h-10 w-full p-1 rounded-xl bg-[var(--fs-surface-2)] border border-[var(--fs-line)] gap-0.5'
          : 'inline-flex items-center p-1 rounded-xl bg-[var(--fs-surface-2)] border border-[var(--fs-line)] gap-0.5 shrink-0',
        className,
      ].join(' ')}
    >
      {SCENARIO_TITLES.map((title, idx) => {
        const active = selected === idx;
        const style = SCENARIO_STYLES[idx as ScenarioIndex];
        return (
          <button
            key={title}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(idx as ScenarioIndex)}
            className={[
              'rounded-lg font-medium whitespace-nowrap transition-all duration-200 cursor-pointer flex items-center justify-center',
              fullWidth
                ? 'h-full px-1.5 text-[12.5px] min-w-0'
                : compact
                  ? 'px-3 py-1.5 text-[12.5px]'
                  : 'px-4 py-2 text-[13px]',
              active ? style.active : style.inactive,
            ].join(' ')}
          >
            <span className="truncate">{title}</span>
          </button>
        );
      })}
    </div>
  );
}
