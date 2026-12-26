import { EN } from "./i18n-en.ts";

export type Lang = "de" | "en";

const STORAGE_KEY = "fs-lang";
let current: Lang = "de";
const listeners = new Set<() => void>();

export function getLang(): Lang {
  return current;
}

/** Server render is always German; the saved choice is applied after mount. */
export function getServerLang(): Lang {
  return "de";
}

export function subscribeLang(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setLang(lang: Lang): void {
  if (lang === current) return;
  current = lang;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // ignore storage errors
  }
  listeners.forEach((fn) => fn());
}

export function readStoredLang(): Lang {
  try {
    return localStorage.getItem(STORAGE_KEY) === "en" ? "en" : "de";
  } catch {
    return "de";
  }
}

/** Locale used for numbers and times. */
export function locale(): string {
  return current === "en" ? "en-GB" : "de-DE";
}

/**
 * Translates German source text. With `en` given, that English text is used;
 * otherwise the dictionary is consulted and surrounding whitespace is kept.
 * Unknown texts fall back to German.
 */
export function tr(de: string, en?: string): string {
  if (current === "de") return de;
  if (en !== undefined) return en;
  const core = de.trim();
  const hit = EN[core];
  if (hit === undefined) return de;
  const start = de.indexOf(core);
  return de.slice(0, start) + hit + de.slice(start + core.length);
}

/** A list of German labels that reads in the active language wherever it is used. */
export function localizedList<T extends readonly string[]>(de: T): readonly string[] {
  return new Proxy(de as readonly string[], {
    get(target, prop) {
      const list = target.map((s) => tr(s));
      const value = Reflect.get(list, prop);
      return typeof value === "function" ? value.bind(list) : value;
    },
  });
}
