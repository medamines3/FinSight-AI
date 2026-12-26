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
} from 'lucide-react';
import {
  BASE_2026,
  LINE_NAMES,
  calcPrior,
  money,
  pct,
  type BaseTuple,
} from '../lib/finance';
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
  /umsatz|erl[oö]se|revenue|sales|gesamtleistung/i,
  /material|wareneinsatz|rohstoff|cogs|cost of goods/i,
  /personal|lohn|gehalt|staff|payroll|personnel/i,
  /energie|strom|gas|kraftstoff|energy|utilities/i,
  /sonstig|übrige|other|opex|betrieblich|gemeinkosten|admin|marketing/i,
];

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
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraftValues(currentBase.map((n) => String(n)));
    setDraftCompany(currentCompanyName);
    setError(null);
    setMatchedInfo(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, currentBase, currentCompanyName, onClose]);

  if (!open) return null;

  const parseSheet = (wb: XLSX.WorkBook, sheetName: string) => {
    const ws = wb.Sheets[sheetName];
    if (!ws) return;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
    const extracted = extractBaseFromRows(rows);
    if (extracted.matchedCount === 0) {
      setError(
        'In diesem Tabellenblatt wurden keine passenden Positionen erkannt (Umsatz, Material, Personal, Energie, Sonstiges). Sie können die Werte unten manuell anpassen oder die Excel-Vorlage herunterladen.',
      );
      setMatchedInfo(null);
      return;
    }
    setError(null);
    setDraftValues((prev) =>
      prev.map((p, idx) => (extracted.values[idx] !== null ? String(extracted.values[idx]) : p)),
    );
    setDraftCompany(extracted.companyName ?? '');
    setMatchedInfo(
      `${extracted.matchedCount} von 5 Positionen automatisch aus „${sheetName}“ erkannt. Bitte kurz prüfen und übernehmen.`,
    );
  };

  const handleFile = async (file: File) => {
    setError(null);
    setMatchedInfo(null);

    const ext = file.name.toLowerCase().split('.').pop() ?? '';
    if (!['xlsx', 'xls', 'csv'].includes(ext)) {
      setError('Bitte eine Excel- oder CSV-Datei auswählen (.xlsx, .xls oder .csv).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Die Datei ist größer als 5 MB. Bitte eine kompaktere Tabelle importieren.');
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      if (!wb.SheetNames.length) {
        setError('Die Datei enthält keine lesbaren Tabellenblätter.');
        return;
      }
      setFileName(file.name);
      setWorkbook(wb);
      setSheetNames(wb.SheetNames);
      setSelectedSheet(wb.SheetNames[0]);
      parseSheet(wb, wb.SheetNames[0]);
    } catch {
      setError('Die Datei konnte nicht gelesen werden. Bitte Format und Kodierung prüfen.');
    }
  };

  const handleDownloadTemplate = () => {
    const templateRows = [
      ['Position', 'Wert (EUR)'],
      ['Unternehmen', currentCompanyName],
      ['Umsatz', BASE_2026[0]],
      ['Material', BASE_2026[1]],
      ['Personal', BASE_2026[2]],
      ['Energie', BASE_2026[3]],
      ['Sonstiges', BASE_2026[4]],
    ];
    const ws = XLSX.utils.aoa_to_sheet(templateRows);
    ws['!cols'] = [{ wch: 24 }, { wch: 18 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Basisdaten');
    XLSX.writeFile(wb, 'FinSight_Vorlage_Basisdaten.xlsx');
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
      setError('Bitte für alle fünf Positionen gültige Zahlen größer oder gleich 0 eintragen.');
      return;
    }
    onApply({
      baseValues: parsedTuple,
      companyName: draftCompany.trim().slice(0, 72) || undefined,
      fileName: fileName || 'Manuell angepasst',
    });
    onClose();
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="excel-import-title"
    >
      <div
        className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto fs-scroll rounded-2xl border border-[var(--fs-line-strong)] bg-[var(--fs-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-[var(--fs-line)]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--fs-pos-soft)] text-[var(--fs-pos)] grid place-items-center">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 id="excel-import-title" className="font-display font-semibold text-[16.5px] text-[var(--fs-ink)]">
                Daten aus Excel / CSV importieren
              </h2>
              <p className="text-[12px] text-[var(--fs-ink-3)]">
                Lokal im Browser verarbeitet · Keine Daten werden nach außen gesendet
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="p-2 rounded-lg text-[var(--fs-ink-2)] hover:text-[var(--fs-ink)] hover:bg-[var(--fs-surface-2)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="p-6 space-y-5">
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
            className={[
              'rounded-xl border-2 border-dashed p-5 text-center transition-colors',
              dragging
                ? 'border-[var(--fs-accent)] bg-[var(--fs-accent-soft)]/50'
                : 'border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)]/50',
            ].join(' ')}
          >
            <Upload className="w-6 h-6 text-[var(--fs-accent)] mx-auto mb-2" />
            <p className="text-[13.5px] font-medium text-[var(--fs-ink)]">
              {fileName ? `Geladene Datei: ${fileName}` : 'Excel- oder CSV-Datei hier ablegen'}
            </p>
            <p className="text-[12px] text-[var(--fs-ink-3)] mt-0.5 mb-3">
              Unterstützt .xlsx, .xls und .csv (max. 5 MB)
            </p>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--fs-accent)] text-white dark:text-[#070d1c] text-[12.5px] font-medium hover:opacity-90 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Datei auswählen</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface)] text-[12.5px] font-medium text-[var(--fs-ink-2)] hover:text-[var(--fs-ink)] hover:border-[var(--fs-accent)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Vorlage herunterladen (.xlsx)</span>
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
            <div className="flex items-center gap-3 text-[13px]">
              <label htmlFor="excel-sheet" className="font-medium text-[var(--fs-ink)] shrink-0">
                Tabellenblatt:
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
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--fs-pos-soft)] text-[var(--fs-pos)] text-[12.5px]">
              <Check className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{matchedInfo}</span>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[var(--fs-neg-soft)] text-[var(--fs-neg)] text-[12.5px]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Editable Preview Fields */}
          <div className="space-y-3">
            <div>
              <label htmlFor="imp-company" className="block text-[12.5px] font-medium text-[var(--fs-ink-2)] mb-1">
                Unternehmensname
              </label>
              <input
                id="imp-company" placeholder="Optional – sonst wird der Dateiname verwendet"
                type="text"
                maxLength={72}
                value={draftCompany}
                onChange={(e) => setDraftCompany(e.target.value)}
                className="w-full rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)] px-3 py-2 text-[13.5px] text-[var(--fs-ink)]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {LINE_NAMES.map((label, idx) => (
                <div key={label}>
                  <label
                    htmlFor={`imp-line-${idx}`}
                    className="block text-[12px] font-medium text-[var(--fs-ink-2)] mb-1"
                  >
                    {label} (EUR)
                  </label>
                  <input
                    id={`imp-line-${idx}`}
                    type="text"
                    value={draftValues[idx]}
                    onChange={(e) =>
                      setDraftValues((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                    }
                    className="w-full rounded-lg border border-[var(--fs-line-strong)] bg-[var(--fs-surface-2)] px-3 py-2 text-[13px] font-mono-num text-[var(--fs-ink)]"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Live Calculated Preview */}
          <div className="grid grid-cols-3 gap-3 p-3.5 rounded-xl bg-[var(--fs-surface-2)] border border-[var(--fs-line)] text-[12.5px]">
            <div>
              <div className="text-[var(--fs-ink-3)]">Aufwendungen</div>
              <div className="font-mono-num font-semibold text-[var(--fs-ink)] mt-0.5">
                <AnimatedNumber value={preview[5]} format={money} duration={560} />
              </div>
            </div>
            <div>
              <div className="text-[var(--fs-ink-3)]">EBITDA (Basis)</div>
              <div
                className={[
                  'font-mono-num font-semibold mt-0.5',
                  preview[6] < 0 ? 'text-[var(--fs-neg)]' : 'text-[var(--fs-pos)]',
                ].join(' ')}
              >
                <AnimatedNumber value={preview[6]} format={money} duration={560} />
              </div>
            </div>
            <div className="text-right">
              <div className="text-[var(--fs-ink-3)]">EBITDA-Marge</div>
              <div className="font-mono-num font-semibold text-[var(--fs-ink)] mt-0.5">
                <AnimatedNumber value={preview[7]} format={pct} duration={560} />
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--fs-line)]">
            {activeImportName ? (
              <button
                type="button"
                onClick={() => {
                  onClearImport();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--fs-ink-3)] hover:text-[var(--fs-neg)] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Import entfernen und Werte auf null setzen</span>
              </button>
            ) : (
              <span className="text-[12px] text-[var(--fs-ink-3)]">
                Aktualisiert alle Analysen, Szenarien und Berichte sofort
              </span>
            )}

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-[var(--fs-line-strong)] text-[13px] font-medium text-[var(--fs-ink-2)] hover:text-[var(--fs-ink)] cursor-pointer"
              >
                Abbrechen
              </button>
              <button
                type="submit"
                disabled={hasInvalid}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--fs-accent)] text-white dark:text-[#070d1c] text-[13px] font-medium hover:opacity-90 cursor-pointer disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                <span>Daten übernehmen</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
