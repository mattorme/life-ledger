import type { ImportContext, IntegrationProvider, NormalisedEntry } from './types';

export interface CsvRow {
  readonly date: string;
  readonly metric: string;
  readonly value: string;
  readonly line: number;
}

const REQUIRED_HEADERS = ['date', 'metric', 'value'] as const;

/** Handles quoted fields and escaped quotes; not a full RFC 4180 parser. */
function splitLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"' && line[i + 1] === '"') { current += '"'; i++; }
      else if (char === '"') inQuotes = false;
      else current += char;
    } else if (char === '"') inQuotes = true;
    else if (char === ',') { fields.push(current); current = ''; }
    else current += char;
  }
  fields.push(current);
  return fields.map((f) => f.trim());
}

export class CsvParseError extends Error {}

/**
 * Manual CSV import. No third-party credentials, so it is the one provider
 * that can ship and be tested end to end today — and it exercises the same
 * interface an OAuth provider will use.
 *
 * Expected shape:  date,metric,value
 *                  2026-08-01,sleep.duration_s,27000
 */
export const csvProvider: IntegrationProvider<CsvRow> = {
  id: 'csv',
  displayName: 'CSV import',
  description: 'Import history from a spreadsheet export. Columns: date, metric, value.',
  authKind: 'none',
  capabilities: [],   // Whatever the file contains, validated against the registry.
  isAvailable: true,

  parse(input: string): readonly CsvRow[] {
    const lines = input.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length === 0) throw new CsvParseError('The file is empty.');

    const headers = splitLine(lines[0] as string).map((h) => h.toLowerCase());
    const missing = REQUIRED_HEADERS.filter((h) => !headers.includes(h));
    if (missing.length > 0) {
      throw new CsvParseError(
        `Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. ` +
        'The first row must be a header of date, metric, value.',
      );
    }

    const index = {
      date: headers.indexOf('date'),
      metric: headers.indexOf('metric'),
      value: headers.indexOf('value'),
    };

    return lines.slice(1).map((line, i) => {
      const fields = splitLine(line);
      return {
        date: fields[index.date] ?? '',
        metric: fields[index.metric] ?? '',
        value: fields[index.value] ?? '',
        line: i + 2,
      };
    });
  },

  normalise(raw: CsvRow, ctx: ImportContext): NormalisedEntry | { skipped: string } {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw.date)) {
      return { skipped: `Line ${raw.line}: "${raw.date}" is not a YYYY-MM-DD date` };
    }
    // Unknown metrics are skipped, never invented — the registry is the
    // authority on what this app can measure.
    if (!ctx.knownMetricSlugs.has(raw.metric)) {
      return { skipped: `Line ${raw.line}: unknown metric "${raw.metric}"` };
    }
    const value = Number(raw.value);
    if (!Number.isFinite(value)) {
      return { skipped: `Line ${raw.line}: "${raw.value}" is not a number` };
    }

    return {
      metricSlug: raw.metric,
      localDate: raw.date,
      occurredAt: `${raw.date}T12:00:00Z`,
      value,
      // Stable across re-imports of the same file, so a repeat run upserts.
      externalId: `csv:${raw.metric}:${raw.date}`,
    };
  },
};
