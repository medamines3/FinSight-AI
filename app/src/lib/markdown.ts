/**
 * Sichere Struktur- und Markdown-Zerlegung ohne HTML-Injection.
 * Extrahiert außerdem strukturierte FINJSON-Kennzahlen aus KI-Antworten.
 */

export interface ResearchMetricRow {
  label: string;
  unit: string;
  current: number | null;
  previous: number | null;
}

export interface ResearchPayload {
  name: string;
  period: string;
  rows: ResearchMetricRow[];
}

export function extractFinJson(raw: string): { cleanText: string; data: ResearchPayload | null } {
  const match = raw.match(/FINJSON\s*(\{[^\r\n]+\})/);
  if (!match) {
    return { cleanText: raw.trim(), data: null };
  }
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(match[1]);
  } catch {
    return { cleanText: raw.trim(), data: null };
  }

  const cleanText = raw
    .replace(match[0], '')
    .replace(/```(?:json)?/gi, '')
    .trim();

  if (!parsed || typeof parsed !== 'object') {
    return { cleanText, data: null };
  }

  const obj = parsed as Record<string, unknown>;
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 90) : '';
  const period = typeof obj.period === 'string' && obj.period.trim() ? obj.period.trim().slice(0, 120) : '';
  const rows: ResearchMetricRow[] = [];

  if (Array.isArray(obj.rows)) {
    for (const row of obj.rows.slice(0, 6)) {
      if (!Array.isArray(row)) continue;
      const label = typeof row[0] === 'string' ? row[0].trim() : '';
      const unit = typeof row[1] === 'string' ? row[1].trim() : '';
      if (!label) continue;
      const current = typeof row[2] === 'number' && Number.isFinite(row[2]) ? row[2] : null;
      const previous = typeof row[3] === 'number' && Number.isFinite(row[3]) ? row[3] : null;
      if (current === null && previous === null) continue;
      rows.push({ label, unit, current, previous });
    }
  }

  return {
    cleanText,
    data: name || period || rows.length > 0 ? { name, period, rows } : null,
  };
}

export type InlineToken =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'link'; href: string; text: string };

export function sanitizeHttpsUrl(url: string): string | null {
  try {
    const cleaned = url.replace(/[.,;)\]]+$/, '');
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function tokenizeInline(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  const boldParts = text.split(/(\*\*[^*]+\*\*)/g);
  for (const part of boldParts) {
    if (!part) continue;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      tokens.push({ type: 'bold', value: part.slice(2, -2) });
      continue;
    }
    const urlParts = part.split(/(https?:\/\/[^\s<>()"]+)/g);
    for (const seg of urlParts) {
      if (!seg) continue;
      if (seg.startsWith('https://') || seg.startsWith('http://')) {
        const href = sanitizeHttpsUrl(seg);
        if (href) {
          tokens.push({ type: 'link', href, text: seg.replace(/[.,;)\]]+$/, '') });
          const trailing = seg.slice(seg.replace(/[.,;)\]]+$/, '').length);
          if (trailing) tokens.push({ type: 'text', value: trailing });
          continue;
        }
      }
      tokens.push({ type: 'text', value: seg });
    }
  }
  return tokens;
}

export type MarkdownBlock =
  | { type: 'heading'; level: number; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'table'; headers: string[]; rows: string[][] };

export function parseMarkdownBlocks(input: string): MarkdownBlock[] {
  const lines = input.split(/\r?\n/);
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const t = lines[i].trim();
    if (!t || t === '---' || t === '***') {
      i++;
      continue;
    }

    // Markdown table
    if (t.startsWith('|') && t.endsWith('|')) {
      const tableLines: string[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (cur.startsWith('|') && cur.endsWith('|')) {
          if (!/^[:|\-\s]+$/.test(cur)) {
            tableLines.push(cur);
          }
          i++;
        } else {
          break;
        }
      }
      if (tableLines.length > 0) {
        const splitRow = (line: string) =>
          line
            .slice(1, -1)
            .split('|')
            .map((cell) => cell.trim());
        const headers = splitRow(tableLines[0]);
        const rows = tableLines.slice(1).map(splitRow);
        blocks.push({ type: 'table', headers, rows });
      }
      continue;
    }

    // Heading
    const headingMatch = t.match(/^(#{1,4})\s+(.+)/);
    if (headingMatch) {
      blocks.push({ type: 'heading', level: headingMatch[1].length, text: headingMatch[2] });
      i++;
      continue;
    }

    // Bullet list
    if (/^[-•*]\s+/.test(t)) {
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (/^[-•*]\s+/.test(cur)) {
          items.push(cur.replace(/^[-•*]\s+/, ''));
          i++;
        } else {
          break;
        }
      }
      blocks.push({ type: 'list', items });
      continue;
    }

    // Paragraph
    blocks.push({ type: 'paragraph', text: t.replace(/^>\s*/, '') });
    i++;
  }

  return blocks;
}

export function extractSources(input: string): string[] {
  const seen = new Set<string>();
  const matches = input.match(/https?:\/\/[^\s<>()"]+/g) || [];
  for (const m of matches) {
    const safe = sanitizeHttpsUrl(m);
    if (safe) seen.add(safe);
  }
  return Array.from(seen);
}
