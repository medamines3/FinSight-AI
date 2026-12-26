import React, { useEffect, useLayoutEffect, useRef } from 'react';

interface AnimatedNumberProps {
  /** Target numerical value to display */
  value: number;
  /** Formatter converting a number to its final display string */
  format: (n: number) => string;
  /** Duration of the initial count-up animation in ms (default: 650) */
  duration?: number;
  /** Duration when transitioning from an existing value to a new one in ms (default: 380) */
  updateDuration?: number;
  /** Optional delay before starting the initial mount animation in ms */
  delay?: number;
  className?: string;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * High-performance animated statistic number.
 * Updates DOM textContent directly via requestAnimationFrame for 60fps+
 * smoothness across dozens of numbers without React re-render overhead.
 */
export function AnimatedNumber({
  value,
  format,
  duration = 650,
  updateDuration = 380,
  delay = 0,
  className,
}: AnimatedNumberProps) {
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const formatRef = useRef(format);
  formatRef.current = format;

  const hasMountedRef = useRef(false);
  const settledRef = useRef(false);
  const displayedRef = useRef(0);
  const lastTargetRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const timeoutRef = useRef<number | null>(null);

  const safeValue = Number.isFinite(value) ? value : 0;
  const finalLabel = format(safeValue);

  // Set initial text synchronously before first paint to avoid flashing the final value
  useLayoutEffect(() => {
    const el = spanRef.current;
    if (!el || hasMountedRef.current) return;
    const reduced = prefersReducedMotion();
    const startVal = reduced ? safeValue : 0;
    displayedRef.current = startVal;
    el.textContent = formatRef.current(startVal);
  }, [safeValue]);

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    const isInitial = !hasMountedRef.current;
    hasMountedRef.current = true;

    if (settledRef.current && lastTargetRef.current === safeValue) {
      el.textContent = formatRef.current(safeValue);
      return;
    }
    lastTargetRef.current = safeValue;
    settledRef.current = false;

    if (prefersReducedMotion() || !Number.isFinite(value)) {
      displayedRef.current = safeValue;
      settledRef.current = true;
      el.textContent = formatRef.current(safeValue);
      return;
    }

    const from = isInitial ? 0 : displayedRef.current;
    const to = safeValue;
    const animDuration = Math.round((isInitial || from === 0 ? duration : updateDuration) * 1.4);

    if (from === to || animDuration <= 0) {
      displayedRef.current = to;
      settledRef.current = true;
      el.textContent = formatRef.current(to);
      return;
    }

    const startAnimation = () => {
      const startTime = performance.now();
      const tick = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, Math.max(0, elapsed / animDuration));
        // Ease-out cubic: energetic start, slightly more legible rolling finish
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = from + (to - from) * eased;
        displayedRef.current = current;
        if (spanRef.current) {
          spanRef.current.textContent = formatRef.current(progress >= 1 ? to : current);
        }
        if (progress < 1) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          displayedRef.current = to;
          settledRef.current = true;
          rafRef.current = null;
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    };

    if (isInitial && delay > 0) {
      timeoutRef.current = window.setTimeout(() => {
        timeoutRef.current = null;
        startAnimation();
      }, delay);
    } else {
      startAnimation();
    }

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [safeValue, value, duration, updateDuration, delay]);

  return (
    <span ref={spanRef} className={className} aria-label={finalLabel} />
  );
}
