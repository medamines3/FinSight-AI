import { useCallback, useState } from 'react';

export interface ChartFocusState<T extends string> {
  /** Currently emphasized key: hover previews temporarily, otherwise stays on pinned. */
  active: T | null;
  hovered: T | null;
  pinned: T | null;
  setHovered: (key: T | null) => void;
  clearHover: () => void;
  toggle: (key: T) => void;
  clear: () => void;
  isPinned: (key: T) => boolean;
  isActive: (key: T) => boolean;
  isDimmed: (key: T) => boolean;
}

/**
 * Shared hover + click-to-pin focus controller for charts.
 * Hovering previews a series/category; clicking pins it so the user can
 * inspect it without holding the pointer in place. Clicking again clears it.
 */
export function useChartFocus<T extends string>(): ChartFocusState<T> {
  const [state, setState] = useState<{ hovered: T | null; pinned: T | null }>({
    hovered: null,
    pinned: null,
  });

  const active = state.hovered ?? state.pinned;

  const setHovered = useCallback((key: T | null) => {
    setState((prev) => (prev.hovered === key ? prev : { ...prev, hovered: key }));
  }, []);

  const clearHover = useCallback(() => {
    setState((prev) => (prev.hovered === null ? prev : { ...prev, hovered: null }));
  }, []);

  const toggle = useCallback((key: T) => {
    setState((prev) =>
      prev.pinned === key
        ? { hovered: null, pinned: null }
        : { ...prev, pinned: key },
    );
  }, []);

  const clear = useCallback(() => {
    setState((prev) =>
      prev.hovered === null && prev.pinned === null ? prev : { hovered: null, pinned: null },
    );
  }, []);

  const isPinned = useCallback((key: T) => state.pinned === key, [state.pinned]);
  const isActive = useCallback((key: T) => active === key, [active]);
  const isDimmed = useCallback((key: T) => active !== null && active !== key, [active]);

  return {
    active,
    hovered: state.hovered,
    pinned: state.pinned,
    setHovered,
    clearHover,
    toggle,
    clear,
    isPinned,
    isActive,
    isDimmed,
  };
}
