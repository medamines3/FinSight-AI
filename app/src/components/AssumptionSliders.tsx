import React from 'react';
import { RotateCcw } from 'lucide-react';
import { LINE_NAMES, signedPct, type RatesTuple } from '../lib/finance';

interface AssumptionSlidersProps {
  rates: RatesTuple;
  onChange: (index: number, value: number) => void;
  onReset: () => void;

  title?: string;
  subtitle?: string;
}

export function AssumptionSliders({
  rates,
  onChange,
  onReset,

  title = 'Annahmen für 2027',
  subtitle = 'Veränderung gegenüber 2026 in %',
}: AssumptionSlidersProps) {
  const canReset = rates.some(v => v !== 0);
  return (
    <article className="bg-[var(--fs-surface)] border border-[var(--fs-line)] rounded-xl p-5 flex flex-col">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h2 className="text-[16px] font-semibold text-[var(--fs-ink)]">{title}</h2>
          <p className="text-[12.5px] text-[var(--fs-ink-3)] mt-0.5">{subtitle}</p>
        </div>
        <button
          type="button"
          title="Alle Annahmen auf 0 % setzen" onClick={onReset}
          disabled={!canReset}
          className={[
            'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer',
            canReset
              ? 'text-[var(--fs-accent)] hover:bg-[var(--fs-accent-soft)]'
              : 'text-[var(--fs-ink-3)] opacity-50 cursor-not-allowed',
          ].join(' ')}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Zurücksetzen</span>
        </button>
      </div>

      <div className="space-y-4 flex-1">
        {LINE_NAMES.map((name, i) => {
          const val = rates[i];
          const lo = ((30 + Math.min(0, val)) / 70) * 100;
          const hi = ((30 + Math.max(0, val)) / 70) * 100;
          const isPositiveEffect = i === 0 ? val > 0 : val < 0;
          const isNegativeEffect = i === 0 ? val < 0 : val > 0;

          return (
            <div key={name} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[13.5px]">
                <label
                  htmlFor={`slider-${name}`}
                  className="font-medium text-[var(--fs-ink)]"
                >
                  {name}
                </label>
                <span
                  className={[
                    'font-mono-num text-[12.5px] font-medium min-w-[68px] text-right',
                    isPositiveEffect
                      ? 'text-[var(--fs-pos)]'
                      : isNegativeEffect
                      ? 'text-[var(--fs-neg)]'
                      : 'text-[var(--fs-ink-2)]',
                  ].join(' ')}
                >
                  {signedPct(val, 1)}
                </span>
              </div>
              <input
                id={`slider-${name}`}
                type="range"
                min={-30}
                max={40}
                step={0.5}
                value={val}
                aria-label={`${name} Veränderung in Prozent`}
                onChange={(e) => onChange(i, Number(e.target.value))}
                style={
                  {
                    '--lo': `${lo}%`,
                    '--hi': `${hi}%`,
                  } as React.CSSProperties
                }
                className="fs-slider"
              />
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[11px] font-mono-num text-[var(--fs-ink-3)] mt-3 pt-3 border-t border-[var(--fs-line)]">
        <span>−30 %</span>
        <span>0 %</span>
        <span>+40 %</span>
      </div>
    </article>
  );
}
