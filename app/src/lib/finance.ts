/**
 * FinSight AI 3.0 – Zentrale Finanzberechnungen
 * Exakte Bewahrung aller Berechnungsformeln aus dem Original-Quellcode.
 */

import { getLang, locale, localizedList, tr } from './i18n.ts';
/** Labels read in the active language; German is the source text. */
export const SCENARIO_TITLES = localizedList(['Optimistisch', 'Basis', 'Pessimistisch'] as const);
export type ScenarioIndex = 0 | 1 | 2;

export const LINE_NAMES = localizedList(['Umsatz', 'Material', 'Personal', 'Energie', 'Sonstiges'] as const);
export const COST_NAMES = localizedList(['Material', 'Personal', 'Energie', 'Sonstiges'] as const);

/** Ausgangswerte Basisjahr 2026 in EUR (Demonstrationsdaten) */
export const BASE_2026 = [5000000, 1800000, 1200000, 400000, 600000] as const;

export type BaseTuple = [number, number, number, number, number];

/** Szenario-Veränderungsraten 2027 gegenüber 2026 in % */
export const DEFAULT_RATES: readonly [
  readonly [number, number, number, number, number],
  readonly [number, number, number, number, number],
  readonly [number, number, number, number, number],
] = [
  [8, -2, 2, -20, 0],   // Optimistisch
  [4, 2, 3, -5, 2],     // Basis
  [-4, 8, 6, 25, 5],    // Pessimistisch
];

export type RatesTuple = [number, number, number, number, number];

/**
 * Ergebnis-Tupel wie im Original:
 * [0] Umsatz, [1] Material, [2] Personal, [3] Energie, [4] Sonstiges,
 * [5] Aufwendungen (Gesamtkosten), [6] EBITDA, [7] EBITDA-Marge in %
 */
export type CalcResult = [number, number, number, number, number, number, number, number];

/**
 * Exakte Originalfunktion calc(r), optional mit importierten Basiswerten
 */
export function calc(r: readonly number[], baseValues: readonly number[] = BASE_2026): CalcResult {
  const a = baseValues.map((x, i) => Math.round((x * (100 + r[i])) / 100));
  const c = a.slice(1).reduce((x, y) => x + y, 0);
  const e = a[0] - c;
  const margin = a[0] === 0 ? 0 : (e / a[0]) * 100;
  return [a[0], a[1], a[2], a[3], a[4], c, e, margin];
}

export function calcPrior(baseValues: readonly number[] = BASE_2026): CalcResult {
  return calc([0, 0, 0, 0, 0], baseValues);
}

export const PRIOR_2026: CalcResult = calc([0, 0, 0, 0, 0], BASE_2026);

/**
 * Berechnet einen unverbindlichen Modellausblick für 2028 auf Basis der gewählten
 * 2027-Raten (exakt ausgewiesen als fortgeschriebene Modellprojektion).
 */
export function calcYearProjection(
  r: readonly number[],
  year: 2026 | 2027 | 2028,
  baseValues: readonly number[] = BASE_2026,
): CalcResult {
  if (year === 2026) return calcPrior(baseValues);
  if (year === 2027) return calc(r, baseValues);
  const y2027 = calc(r, baseValues);
  const a = [0, 1, 2, 3, 4].map((i) => Math.round((y2027[i] * (100 + r[i])) / 100));
  const c = a.slice(1).reduce((x, y) => x + y, 0);
  const e = a[0] - c;
  const margin = a[0] === 0 ? 0 : (e / a[0]) * 100;
  return [a[0], a[1], a[2], a[3], a[4], c, e, margin];
}

/** Formatierungshelfer: de-DE im Deutschen, en-GB im Englischen */
const en = () => getLang() === 'en';

export function fmt(n: number, decimals = 0): string {
  return n.toLocaleString(locale(), {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Währungsbetrag: „1.234 €" bzw. "€1,234" (Vorzeichen vor dem Symbol). */
function eur(n: number, decimals: number, suffix = '', forceSign = false): string {
  if (!en()) return `${forceSign && n > 0 ? '+' : ''}${fmt(n, decimals)}${suffix ? ` ${suffix}` : ''} €`;
  const sign = n < 0 ? '-' : forceSign && n > 0 ? '+' : '';
  return `${sign}€${fmt(Math.abs(n), decimals)}${suffix}`;
}

export function money(n: number): string {
  return eur(n, 0);
}

export function moneyShort(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return eur(n / 1_000_000, 2, en() ? 'M' : 'Mio.');
  if (abs >= 1_000) return eur(n / 1_000, 0, en() ? 'K' : 'Tsd.');
  return eur(n, 0);
}

/** Betrag in Mio. €, z. B. „4,06 Mio. €" bzw. "€4.06M". */
export function mioEur(nMillions: number, decimals = 2): string {
  return eur(nMillions, decimals, en() ? 'M' : 'Mio.');
}

/** Achsenbeschriftung in Tausend Euro: „1.050 T€" bzw. "€1,050K". */
export function kEur(nThousands: number): string {
  return en() ? eur(nThousands, 0, 'K') : `${fmt(nThousands, 0)} T€`;
}

/** Achsenbeschriftung in Mio. Euro: „4,5 M€" bzw. "€4.5M". */
export function mEurAxis(nMillions: number, decimals = 1): string {
  return en() ? eur(nMillions, decimals, 'M') : `${fmt(nMillions, decimals)} M€`;
}

/** Achsenbeschriftung in Mio. ohne Währung: „4,5 Mio." bzw. "4.5M". */
export function mioAxis(nMillions: number, decimals = 1): string {
  return en() ? `${fmt(nMillions, decimals)}M` : `${fmt(nMillions, decimals)} Mio.`;
}

/** Einheit nach einer Zahl: „ %" bzw. "%". */
export function pctUnit(): string {
  return en() ? '%' : ' %';
}

/** Einheit Prozentpunkte: „ Pp." bzw. " pp". */
export function ppUnit(): string {
  return en() ? ' pp' : ' Pp.';
}

export function signed(n: number, decimals = 0): string {
  return `${n > 0 ? '+' : ''}${fmt(n, decimals)}`;
}

export function signedMoney(n: number): string {
  return eur(n, 0, '', true);
}

export function pct(n: number, decimals = 2): string {
  return `${fmt(n, decimals)}${pctUnit()}`;
}

export function signedPct(n: number, decimals = 1): string {
  return `${n > 0 ? '+' : ''}${fmt(n, decimals)}${pctUnit()}`;
}

/** EBITDA-Beiträge ggü. 2026: Umsatz positiv, Kosten invertiert */
export function computeWaterfallSteps(result: CalcResult, baseValues: readonly number[] = BASE_2026) {
  const dif = baseValues.map((x, i) => (result[i] - x) * (i === 0 ? 1 : -1));
  const startEbitda = baseValues[0] - baseValues.slice(1).reduce((s, v) => s + v, 0);
  const steps: Array<{
    key: string;
    name: string;
    delta: number;
    start: number;
    end: number;
    range: [number, number];
    isTotal: boolean;
    kind: 'total' | 'up' | 'down' | 'zero';
    ratePct?: number;
  }> = [];

  steps.push({
    key: '2026',
    name: '2026',
    delta: startEbitda,
    start: 0,
    end: startEbitda,
    range: [Math.min(0, startEbitda), Math.max(0, startEbitda)],
    isTotal: true,
    kind: 'total',
  });

  let running = startEbitda;
  LINE_NAMES.forEach((name, i) => {
    const d = dif[i];
    const next = running + d;
    steps.push({
      key: name,
      name,
      delta: d,
      start: running,
      end: next,
      range: [Math.min(running, next), Math.max(running, next)],
      isTotal: false,
      kind: d > 0 ? 'up' : d < 0 ? 'down' : 'zero',
    });
    running = next;
  });

  steps.push({
    key: '2027',
    name: '2027',
    delta: result[6],
    start: 0,
    end: result[6],
    range: [Math.min(0, result[6]), Math.max(0, result[6])],
    isTotal: true,
    kind: 'total',
  });

  return { steps, dif, startEbitda };
}

/** Berechnete Kurzfazit-Aussage (wie im Original, ohne erfundene Gründe) */
export function buildCalculatedBrief(result: CalcResult, prior: CalcResult = PRIOR_2026) {
  const change = result[6] - prior[6];
  const marginDiff = result[7] - prior[7];
  const direction =
    change > 0 ? tr('steigt', 'rises') : change < 0 ? tr('sinkt', 'falls') : tr('bleibt', 'stays');
  const amount = money(Math.abs(change));
  const effect = change ? tr(`um ${amount}`, `by ${amount}`) : tr('unverändert');

  if (change && Math.abs(marginDiff) >= 0.005 && Math.sign(change) === Math.sign(marginDiff)) {
    return {
      before: tr(`Das EBITDA ${direction} um `, `EBITDA ${direction} by `),
      highlight: change ? amount : '',
      after: tr(` und die Marge erreicht ${pct(result[7])}.`, ` and the margin reaches ${pct(result[7])}.`),
      fullText: tr(
        `Das EBITDA ${direction} ${effect} und die Marge auf ${pct(result[7])}.`,
        `EBITDA ${direction} ${effect} and the margin reaches ${pct(result[7])}.`,
      ),
      direction: change > 0 ? 'up' : 'down',
    };
  }

  const marginNote =
    Math.abs(marginDiff) < 0.005
      ? tr('bleibt stabil')
      : marginDiff > 0
      ? tr('steigt', 'rises')
      : tr('sinkt', 'falls');

  return {
    before: change
      ? tr(`Das EBITDA ${direction} um `, `EBITDA ${direction} by `)
      : tr(`Das EBITDA bleibt `, `EBITDA stays `),
    highlight: change ? amount : tr('unverändert'),
    after: tr(`, die Marge ${marginNote}.`, `, the margin ${marginNote}.`),
    fullText: tr(
      `Das EBITDA ${direction} ${effect}, die Marge ${marginNote}.`,
      `EBITDA ${direction} ${effect}, the margin ${marginNote}.`,
    ),
    direction: change > 0 ? 'up' : change < 0 ? 'down' : 'flat',
  };
}

/** CSV-Export exakt im Originalformat (Semikolon, UTF-8 BOM) */
export function buildScenarioCsv(
  custom: boolean,
  activeResult: CalcResult,
  baseValues: readonly number[] = BASE_2026,
): string {
  const prior = calcPrior(baseValues);
  const data: CalcResult[] = [
    prior,
    ...DEFAULT_RATES.map((r) => calc(r, baseValues)),
    ...(custom ? [activeResult] : []),
  ];
  const header = [tr('Position'), '2026', ...SCENARIO_TITLES, ...(custom ? [tr('Angepasst')] : [])];
  const labels = [...LINE_NAMES, tr('Aufwendungen'), 'EBITDA', tr('Marge')];
  const rows = labels.map((label, i) => [
    label,
    ...data.map((d) => (i === 7 ? `${fmt(d[7], 2)}%` : String(d[i]))),
  ]);
  return [header.join(';'), ...rows.map((r) => r.join(';'))].join('\r\n');
}

export function isCustomRates(rates: readonly number[], sel: ScenarioIndex): boolean {
  return rates.some((x, i) => x !== DEFAULT_RATES[sel][i]);
}

/** Tornado-Daten für einen symmetrischen Schock (±shockPp Prozentpunkte) */
export function buildTornadoData(
  baseRates: readonly number[],
  shockPp: number,
  baseValues: readonly number[] = BASE_2026,
) {
  const current = calc(baseRates, baseValues);
  return LINE_NAMES.map((name, i) => {
    const upRates = baseRates.slice();
    upRates[i] += shockPp;
    const downRates = baseRates.slice();
    downRates[i] -= shockPp;

    const upEbitda = calc(upRates, baseValues)[6] - current[6];
    const downEbitda = calc(downRates, baseValues)[6] - current[6];
    return {
      name,
      index: i,
      low: Math.min(upEbitda, downEbitda),
      high: Math.max(upEbitda, downEbitda),
      plusShock: upEbitda,
      minusShock: downEbitda,
      spread: Math.abs(upEbitda - downEbitda),
      per1Pp: (baseValues[i] / 100) * (i === 0 ? 1 : -1),
    };
  }).sort((a, b) => b.spread - a.spread);
}

/** Umsatz-vs-Kosten Sensitivitätsmatrix (5×5 oder beliebig) */
export function buildSensitivityMatrix(
  baseResult: CalcResult,
  revDeltas: readonly number[],
  costDeltas: readonly number[],
) {
  return costDeltas.map((costPct) => {
    const cost = Math.round(baseResult[5] * (1 + costPct / 100));
    const cells = revDeltas.map((revPct) => {
      const rev = Math.round(baseResult[0] * (1 + revPct / 100));
      const ebitda = rev - cost;
      const margin = rev > 0 ? (ebitda / rev) * 100 : 0;
      return { revPct, costPct, rev, cost, ebitda, margin };
    });
    return { costPct, cells };
  });
}

/** Break-even / Zielumsatz-Kurve bei konstanten Plankosten (transparent modelliert) */
export function buildBreakEvenSeries(result: CalcResult) {
  const fixedPlanCost = result[5];
  const minRev = Math.round(Math.max(2_000_000, fixedPlanCost * 0.6) / 250_000) * 250_000;
  const maxRev = Math.round(Math.max(result[0] * 1.25, fixedPlanCost + 2_000_000) / 250_000) * 250_000;
  const step = Math.max(250_000, Math.round((maxRev - minRev) / 8 / 100_000) * 100_000);
  const points: Array<{ revenue: number; cost: number; ebitda: number; targetCostPlus1M: number }> = [];
  for (let r = minRev; r <= maxRev; r += step) {
    points.push({
      revenue: r,
      cost: fixedPlanCost,
      ebitda: r - fixedPlanCost,
      targetCostPlus1M: fixedPlanCost + 1_000_000,
    });
  }
  return {
    points,
    breakEvenRevenue: fixedPlanCost,
    targetRevenueFor1M: fixedPlanCost + 1_000_000,
  };
}
