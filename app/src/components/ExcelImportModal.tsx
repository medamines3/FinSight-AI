import { tr } from '@/lib/i18n';
import React, { useEffect, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  X,
  FileSpreadsheet,
  Upload,
  Download,
  Check,
  AlertCircle,
  RotateCcw,
  ShieldCheck,
  Building2,
  TrendingUp,
  Package,
  Users,
  Zap,
  Layers,
  ArrowRight,
} from 'lucide-react';
import {
  BASE_2026,
  LINE_NAMES,
  calcPrior,
  money,
  pct,
  type BaseTuple,
} from '@/lib/finance';
import { AnimatedNumber } from './AnimatedNumber';

export interface ExcelImportResult {
  baseValues: BaseTuple;
  companyName?: string;
  fileName: string;
}

interface ExcelImportModalProps {
  open: boolean;
  onClose: () => void;
  currentBase: BaseTuple;
  currentCompanyName: string;
  activeImportName: string | null;
  onApply: (data: ExcelImportResult) => void;
  onClearImport: () => void;
}

const MATCHERS: readonly RegExp[] = [
  /umsatz|erl[oö]se|revenue|sales|turnover|gesamtleistung/i,
  /material|wareneinsatz|rohstoff|cogs|cost of goods/i,
  /personal|lohn|gehalt|staff|payroll|personnel|wages|salar/i,
  /energie|strom|gas|kraftstoff|energy|utilities|electricity|fuel/i,
  /sonstig|übrige|other|opex|betrieblich|gemeinkosten|admin|marketing/i,
];

const LINE_ICONS = [TrendingUp, Package, Users, Zap, Layers] as const;
const NONE_MATCHED = [false, false, false, false, false];

function parseLocalizedNumber(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.round(raw) : null;
  }
  if (typeof raw !== 'string') return null;
  let cleaned = raw.trim().replace(/[€$£\s\u00A0]/g, '');
  if (!cleaned) return null;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');
  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      // German format: 1.800.000,50
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // US format: 1,800,000.50
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = cleaned.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      cleaned = parts[0] + '.' + parts[1];
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasDot) {
    const parts = cleaned.split('.');
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      cleaned = cleaned.replace(/\./g, '');
    }
  }

  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.round(num) : null;
}

function extractBaseFromRows(rows: unknown[][]): {
  values: (number | null)[];
  companyName: string | null;
  matchedCount: number;
} {
  const values: (number | null)[] = [null, null, null, null, null];
  let companyName: string | null = null;

  // 1) Row-based scan: label in first text cell, value in next numeric cell
  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const firstText = String(row[0] ?? '').trim();
    if (!firstText) continue;

    if (!companyName && /^(unternehmen|firma|company|mandant|name)$/i.test(firstText)) {
      const candidate = String(row[1] ?? '').trim().slice(0, 72);
      if (candidate) companyName = candidate;
      continue;
    }

    for (let idx = 0; idx < MATCHERS.length; idx++) {
      if (values[idx] !== null) continue;
      if (MATCHERS[idx].test(firstText)) {
        for (let c = 1; c < row.length; c++) {
          const parsed = parseLocalizedNumber(row[c]);
          if (parsed !== null) {
            values[idx] = parsed;
            break;
          }
        }
      }
    }
  }

  // 2) Column-based fallback: headers across row 0..4, numeric values in next row
  if (values.filter((v) => v !== null).length < 2) {
    for (let r = 0; r < Math.min(rows.length - 1, 5); r++) {
      const headerRow = rows[r];
      const dataRow = rows[r + 1];
      if (!Array.isArray(headerRow) || !Array.isArray(dataRow)) continue;
      for (let c = 0; c < headerRow.length; c++) {
        const h = String(headerRow[c] ?? '').trim();
        if (!h) continue;
        for (let idx = 0; idx < MATCHERS.length; idx++) {
          if (values[idx] !== null) continue;
          if (MATCHERS[idx].test(h)) {
            const parsed = parseLocalizedNumber(dataRow[c]);
            if (parsed !== null) {
              values[idx] = parsed;
            }
          }
        }
      }
    }
  }

  return {
    values,
    companyName,
    matchedCount: values.filter((v) => v !== null).length,
  };
}

export function ExcelImportModal({
  open,
  onClose,
  currentBase,
  currentCompanyName,
  activeImportName,
  onApply,
  onClearImport,
}: ExcelImportModalProps) {
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState<string>('');
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [draftValues, setDraftValues] = useState<string[]>(() =>
    currentBase.map((n) => String(n)),
  );
  const [draftCompany, setDraftCompany] = useState(currentCompanyName);
  const [matchedInfo, setMatchedInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [matched, setMatched] = useState<boolean[]>(NONE_MATCHED);
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setClosing(false);
      setDragging(false);
      setFileName(null);
      setSheetNames([]);
      setSelectedSheet('');
      setWorkbook(null);
      setDraftValues(currentBase.map((n) => String(n)));
      setDraftCompany(currentCompanyName);
      setError(null);
      setMatchedInfo(null);
      setMatched(NONE_MATCHED);
      return;
    }
    if (!rendered) return;
    setClosing(true);
    const timer = window.setTimeout(() => {
      setRendered(false);
      setClosing(false);
    }, 220);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!rendered) return null;

  const parseSheet = (wb: XLSX.WorkBook, sheetName: string) => {
    const ws = wb.Sheets[sheetName];
    if (!ws) return;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
    const extracted = extractBaseFromRows(rows);
    if (extracted.matchedCount === 0) {
      setError(
        tr('In diesem Tabellenblatt wurden keine passenden Positionen erkannt (Umsatz, Material, Personal, Energie, Sonstiges). Sie können die Werte unten manuell anpassen oder die Excel-Vorlage herunterladen.'),
      );
      setMatchedInfo(null);
      setMatched(NONE_MATCHED);
      return;
    }
    setError(null);
    setMatched(extracted.values.map((v) => v !== null));
    setDraftValues((prev) =>
      prev.map((p, idx) => (extracted.values[idx] !== null ? String(extracted.values[idx]) : p)),
    );
    setDraftCompany(extracted.companyName ?? '');
    setMatchedInfo(
      tr(
        `${extracted.matchedCount} von 5 Positionen automatisch aus „${sheetName}“ erkannt. Bitte kurz prüfen und übernehmen.`,
        `${extracted.matchedCount} of 5 items recognised automatically from “${sheetName}”. Please check briefly and apply.`,
      ),
    );
  };

  const handleFile = async (file: File) => {
    setError(null);
    setMatchedInfo(null);
    setMatched(NONE_MATCHED);

    const ext = file.name.toLowerCase().split('.').pop() ?? '';
    if (!['xlsx', 'xls', 'csv'].includes(ext)) {
      setError(tr('Bitte eine Excel- oder CSV-Datei auswählen (.xlsx, .xls oder .csv).'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError(tr('Die Datei ist größer als 5 MB. Bitte eine kompaktere Tabelle importieren.'));
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      if (!wb.SheetNames.length) {
        setError(tr('Die Datei enthält keine lesbaren Tabellenblätter.'));
        return;
      }
      setFileName(file.name);
      setWorkbook(wb);
      setSheetNames(wb.SheetNames);
      setSelectedSheet(wb.SheetNames[0]);
      parseSheet(wb, wb.SheetNames[0]);
    } catch {
      setError(tr('Die Datei konnte nicht gelesen werden. Bitte Format und Kodierung prüfen.'));
    }
  };

  const handleDownloadTemplate = () => {
    const templateRows = [
      [tr('Position'), tr('Wert (EUR)')],
      [tr('Unternehmen'), currentCompanyName],
      [tr('Umsatz'), BASE_2026[0]],
      [tr('Material'), BASE_2026[1]],
      [tr('Personal'), BASE_2026[2]],
      [tr('Energie'), BASE_2026[3]],
      [tr('Sonstiges'), BASE_2026[4]],
    ];
    const ws = XLSX.utils.aoa_to_sheet(templateRows);
    ws['!cols'] = [{ wch: 24 }, { wch: 18 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, tr('Basisdaten'));
    XLSX.writeFile(wb, tr('FinSight_Vorlage_Basisdaten.xlsx'));
  };

  const parsedTuple: BaseTuple = draftValues.map((s) => {
    const n = parseLocalizedNumber(s);
    return n !== null && n >= 0 ? n : 0;
  }) as BaseTuple;

  const hasInvalid = draftValues.some((s) => {
    const n = parseLocalizedNumber(s);
    return n === null || n < 0;
  });
  const preview = calcPrior(parsedTuple);

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (hasInvalid) {
      setError(tr('Bitte für alle fünf Positionen gültige Zahlen größer oder gleich 0 eintragen.'));
      return;
    }
    onApply({
      baseValues: parsedTuple,
      companyName: draftCompany.trim().slice(0, 72) || undefined,
      fileName: fileName || tr('Manuell angepasst'),
    });
    onClose();
  };

  const matchedCount = matched.filter(Boolean).length;
  const currentStep = fileName ? 2 : 1;
  const steps = [tr('Datei wählen'), tr('Werte prüfen'), tr('Übernehmen')];
  const marginWidth = Math.max(0, Math.min(100, preview[7]));

  return (
    <div
      className={[
        'no-print fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4',
        closing ? 'pointer-events-none' : '',
      ].join(' ')}
      role="dialog"
      aria-modal="true"
      aria-labelledby="excel-import-title"
    >
      <div
        className={[
          'absolute inset-0 bg-[var(--fs-sidebar)]/65 backdrop-blur-[6px]',
          closing ? 'fs-backdrop-fade-out' : 'fs-backdrop-fade',
        ].join(' ')}
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        className={[
          'relative z-10 flex w-full max-w-2xl max-h-[92vh] flex-col overflow-hidden rounded-2xl border border-[var(--fs-line-strong)] bg-[var(--fs-surface)] shadow-[var(--fs-shadow-modal)]',
          closing ? 'fs-modal-exit' : 'fs-modal-spring',
        ].join(' ')}
      >
        {/* Header */}
        <div className="relative shrink-0 overflow-hidden bg-[var(--fs-hero-bg)] px-4 sm:px-6 pt-5 pb-4 text-[var(--fs-hero-ink)]">
          <div aria-hidden="true" className="pointer-events-none absolute top-0 left-0 right-0 h-[1.5px] overflow-hidden">
            <div className="fs-sheen-bar h-full w-1/3 bg-linear-to-r from-transparent via-[var(--fs-hero-accent)] to-transparent" />
          </div>
          <div
            aria-hidden="true"
            className="fs-orb-a pointer-events-none absolute -top-16 -right-10 h-44 w-44 rounded-full bg-[var(--fs-chart-up)] opacity-25 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="fs-orb-b pointer-events-none absolute -bottom-20 left-1/3 h-40 w-40 rounded-full bg-[var(--fs-lavender)] opacity-25 blur-3xl"
          />

          <div className="relative flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="fs-import-badge grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--fs-hero-border)] bg-[var(--fs-hero-ink)]/10 text-[var(--fs-hero-accent)]">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 id="excel-import-title" className="font-display text-[17px] font-semibold tracking-[-0.01em] text-[var(--fs-hero-ink)]">
                  {tr("Daten aus Excel / CSV importieren")}
                </h2>
                <p className="mt-0.5 flex items-start sm:items-center gap-1.5 text-[12px] leading-snug text-[var(--fs-hero-ink)]/85">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 mt-0.5 sm:mt-0 text-[var(--fs-hero-accent)]" />
                  <span>{tr("Lokal im Browser verarbeitet · Keine Daten werden nach außen gesendet")}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={tr("Schließen")}
              className="shrink-0 cursor-pointer rounded-lg p-2 text-[var(--fs-hero-muted)] transition-colors hover:bg-[var(--fs-hero-ink)]/10 hover:text-[var(--fs-hero-ink)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Steps */}
          <ol className="relative mt-4 flex items-center justify-between gap-1.5 sm:gap-2 text-[11px] sm:text-[12px]">
            {steps.map((label, i) => {
              const n = i + 1;
              const done = n < currentStep;
              const active = n === currentStep;
              return (
                <li
                  key={label}
                  className={[
                    'flex items-center gap-1.5 sm:gap-2 shrink-0',
                    n < steps.length ? 'sm:flex-1 sm:min-w-0' : '',
                  ].join(' ')}
                  aria-current={active ? 'step' : undefined}
                >
                  <span
                    className={[
                      'grid h-5 w-5 sm:h-5.5 sm:w-5.5 shrink-0 place-items-center rounded-full text-[10.5px] sm:text-[11px] font-semibold transition-colors duration-300',
                      done
                        ? 'bg-[var(--fs-chart-up)] text-[var(--fs-hero-bg)]'
                        : active
                          ? 'fs-step-active bg-[var(--fs-hero-accent)] text-[var(--fs-hero-bg)]'
                          : 'border border-[var(--fs-hero-border)] text-[var(--fs-hero-ink)]/70',
                    ].join(' ')}
                  >
                    {done ? <Check className="h-3 w-3" /> : n}
                  </span>
                  <span
                    className={[
                      'whitespace-nowrap transition-colors duration-300',
                      done || active ? 'font-medium text-[var(--fs-hero-ink)]' : 'text-[var(--fs-hero-ink)]/70',
                    ].join(' ')}
                  >
                    {label}
                  </span>
                  {n < steps.length && (
                    <span aria-hidden="true" className="relative mx-1 hidden h-px flex-1 overflow-hidden bg-[var(--fs-hero-border)] sm:block">
                      <span
                        className={[
                          'absolute inset-y-0 left-0 bg-[var(--fs-chart-up)] transition-[width] duration-500 ease-out',
                          done ? 'w-full' : 'w-0',
                        ].join(' ')}
                      />
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        <form onSubmit={handleConfirm} className="flex min-h-0 flex-1 flex-col">
          <div className="fs-scroll min-h-0 flex-1 space-y-5 overflow-y-auto p-6">
            {/* Dropzone + Template Download */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void handleFile(f);
              }}
              style={{ animationDelay: '60ms' }}
              className={[
                'fs-stagger group rounded-xl border-2 border-dashed p-5 text-center transition-all duration-300',
                dragging
                  ? 'fs-drop-active scale-[1.01] border-[var(--fs-accent)] bg-[var(--fs-accent-soft)]'
                  : fileName
                    ? 'border-[var(--fs-pos)]/45 bg-[var(--fs-pos-soft)]/45'
                    : 'border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)]/50 hover:border-[var(--fs-accent)]/60 hover:bg-[var(--fs-accent-soft)]/40',
              ].join(' ')}
            >
              <div
                key={fileName ?? 'empty'}
                className={[
                  'mx-auto mb-2.5 grid h-12 w-12 place-items-center rounded-full',
                  fileName
                    ? 'fs-pop-in bg-[var(--fs-pos)] text-[var(--fs-surface)]'
                    : 'fs-upload-float bg-[var(--fs-accent-soft)] text-[var(--fs-accent)]',
                ].join(' ')}
              >
                {fileName ? <Check className="h-6 w-6" /> : <Upload className="h-5.5 w-5.5" />}
              </div>
              <p className="break-words text-[13.5px] font-medium text-[var(--fs-ink)]">
                {fileName ? tr(`Geladene Datei: ${fileName}`, `Loaded file: ${fileName}`) : tr('Excel- oder CSV-Datei hier ablegen')}
              </p>
              <p className="mt-0.5 mb-3 text-[12px] text-[var(--fs-ink-3)]">
                {tr("Unterstützt .xlsx, .xls und .csv (max. 5 MB)")}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="fs-btn-lift inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--fs-accent)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--fs-surface)]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>{tr("Datei auswählen")}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="fs-btn-lift inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--fs-ink-2)] hover:border-[var(--fs-accent)] hover:text-[var(--fs-ink)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{tr("Vorlage herunterladen (.xlsx)")}</span>
                </button>
              </div>

              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void handleFile(f);
                }}
              />
            </div>

            {/* Multi-sheet selector */}
            {workbook && sheetNames.length > 1 && (
              <div className="fs-stagger flex items-center gap-3 text-[13px]">
                <label htmlFor="excel-sheet" className="shrink-0 font-medium text-[var(--fs-ink)]">
                  {tr("Tabellenblatt:")}
                </label>
                <select
                  id="excel-sheet"
                  value={selectedSheet}
                  onChange={(e) => {
                    const s = e.target.value;
                    setSelectedSheet(s);
                    parseSheet(workbook, s);
                  }}
                  className="rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)] px-3 py-1.5 text-[13px] text-[var(--fs-ink)]"
                >
                  {sheetNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {matchedInfo && (
              <div
                key={matchedInfo}
                className="fs-stagger rounded-xl border border-[var(--fs-pos)]/25 bg-[var(--fs-pos-soft)] p-3 text-[12.5px] text-[var(--fs-pos)]"
              >
                <div className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{matchedInfo}</span>
                </div>
                <div aria-hidden="true" className="mt-2.5 flex gap-1.5">
                  {matched.map((ok, i) => (
                    <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--fs-pos)]/20">
                      <span
                        style={{ animationDelay: `${120 + i * 90}ms` }}
                        className={ok ? 'fs-bar-fill block h-full rounded-full bg-[var(--fs-pos)]' : 'hidden'}
                      />
                    </span>
                  ))}
                </div>
              </div>
            )}

            {error && (
              <div
                key={error}
                className="fs-shake flex items-start gap-2.5 rounded-xl border border-[var(--fs-neg)]/25 bg-[var(--fs-neg-soft)] p-3 text-[12.5px] text-[var(--fs-neg)]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Editable Preview Fields */}
            <div className="space-y-3">
              <div className="fs-stagger" style={{ animationDelay: '120ms' }}>
                <label htmlFor="imp-company" className="mb-1 block text-[12.5px] font-medium text-[var(--fs-ink-2)]">
                  {tr("Unternehmensname")}
                </label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--fs-ink-3)]" />
                  <input
                    id="imp-company" placeholder={tr("Optional – sonst wird der Dateiname verwendet")}
                    type="text"
                    maxLength={72}
                    value={draftCompany}
                    onChange={(e) => setDraftCompany(e.target.value)}
                    className="fs-field w-full rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)] py-2 pr-3 pl-9 text-[13.5px] text-[var(--fs-ink)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {LINE_NAMES.map((label, idx) => {
                  const Icon = LINE_ICONS[idx] ?? Layers;
                  const ok = matched[idx];
                  return (
                    <div key={label} className="fs-stagger" style={{ animationDelay: `${170 + idx * 45}ms` }}>
                      <label
                        htmlFor={`imp-line-${idx}`}
                        className="mb-1 flex items-center justify-between gap-2 text-[12px] font-medium text-[var(--fs-ink-2)]"
                      >
                        <span>{label} {tr("(EUR)")}</span>
                        {ok && (
                          <span className="fs-pop-in inline-flex items-center gap-1 rounded-full bg-[var(--fs-pos-soft)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--fs-pos)]">
                            <Check className="h-3 w-3" />
                            {tr("Erkannt")}
                          </span>
                        )}
                      </label>
                      <div className="relative">
                        <Icon
                          className={[
                            'pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 transition-colors',
                            ok ? 'text-[var(--fs-pos)]' : 'text-[var(--fs-ink-3)]',
                          ].join(' ')}
                        />
                        <input
                          id={`imp-line-${idx}`}
                          type="text"
                          inputMode="decimal"
                          value={draftValues[idx]}
                          onChange={(e) =>
                            setDraftValues((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                          }
                          className={[
                            'fs-field w-full rounded-lg border bg-[var(--fs-surface-2)] py-2 pr-3 pl-9 text-[13px] font-mono-num text-[var(--fs-ink)]',
                            ok ? 'border-[var(--fs-pos)]/50' : 'border-[var(--fs-line-strong)]',
                          ].join(' ')}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Live Calculated Preview */}
            <div
              className="fs-stagger rounded-xl border border-[var(--fs-line)] bg-[var(--fs-surface-2)] p-4"
              style={{ animationDelay: '400ms' }}
            >
              <div className="mb-3 flex items-center gap-2 text-[11.5px] font-medium text-[var(--fs-ink-3)]">
                <span className="relative grid h-2 w-2 place-items-center">
                  <span className="fs-live-ping absolute h-2 w-2 rounded-full bg-[var(--fs-pos)]" />
                  <span className="relative h-1.5 w-1.5 rounded-full bg-[var(--fs-pos)]" />
                </span>
                <span>{tr("Live-Vorschau")}</span>
              </div>
              <div className="grid grid-cols-3 gap-3 text-[12.5px]">
                <div>
                  <div className="text-[var(--fs-ink-3)]">{tr("Aufwendungen")}</div>
                  <div className="mt-0.5 font-mono-num text-[14.5px] font-semibold text-[var(--fs-ink)]">
                    <AnimatedNumber value={preview[5]} format={money} duration={560} />
                  </div>
                </div>
                <div>
                  <div className="text-[var(--fs-ink-3)]">{tr("EBITDA (Basis)")}</div>
                  <div
                    className={[
                      'mt-0.5 font-mono-num text-[14.5px] font-semibold',
                      preview[6] < 0 ? 'text-[var(--fs-neg)]' : 'text-[var(--fs-pos)]',
                    ].join(' ')}
                  >
                    <AnimatedNumber value={preview[6]} format={money} duration={560} />
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[var(--fs-ink-3)]">{tr("EBITDA-Marge")}</div>
                  <div className="mt-0.5 font-mono-num text-[14.5px] font-semibold text-[var(--fs-ink)]">
                    <AnimatedNumber value={preview[7]} format={pct} duration={560} />
                  </div>
                </div>
              </div>
              <div aria-hidden="true" className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--fs-surface-3)]">
                <div
                  style={{ width: `${marginWidth}%` }}
                  className={[
                    'h-full rounded-full transition-[width] duration-700 ease-out',
                    preview[6] < 0 ? 'bg-[var(--fs-neg)]' : 'bg-linear-to-r from-[var(--fs-accent)] to-[var(--fs-chart-up)]',
                  ].join(' ')}
                />
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[var(--fs-line)] bg-[var(--fs-surface)] px-6 py-4">
            {activeImportName ? (
              <button
                type="button"
                onClick={() => {
                  onClearImport();
                  onClose();
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 text-[12.5px] font-medium text-[var(--fs-ink-3)] transition-colors hover:text-[var(--fs-neg)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{tr("Import entfernen und Werte auf null setzen")}</span>
              </button>
            ) : (
              <span className="text-[12px] text-[var(--fs-ink-3)]">
                {tr("Aktualisiert alle Analysen, Szenarien und Berichte sofort")}
              </span>
            )}

            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-xl border border-[var(--fs-line-strong)] px-4 py-2 text-[13px] font-medium text-[var(--fs-ink-2)] transition-colors hover:bg-[var(--fs-surface-2)] hover:text-[var(--fs-ink)]"
              >
                {tr("Abbrechen")}
              </button>
              <button
                type="submit"
                disabled={hasInvalid}
                className="fs-btn-lift group inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--fs-accent)] px-4 py-2 text-[13px] font-medium text-[var(--fs-surface)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                <span>{tr("Daten übernehmen")}</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
