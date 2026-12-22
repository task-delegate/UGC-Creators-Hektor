import {
  ColumnKey,
  EMPTY_ROW_VALUES,
  SHEET_COLUMNS,
  SheetRow,
  SpreadsheetInfo,
} from '../types/sheet';

export class AuthExpiredError extends Error {
  constructor(message = 'Google session expired. Please sign in again.') {
    super(message);
    this.name = 'AuthExpiredError';
  }
}

export class SheetsApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'SheetsApiError';
    this.status = status;
  }
}

export function extractSpreadsheetId(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1];
  }

  if (/^[a-zA-Z0-9-_]{15,}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export function formatTimestamp(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  const seconds = pad(date.getSeconds());
  return `${day}/${month}/${year} ${hours}:${minutes}:${seconds}`;
}

export function isTimestampEditableRow(
  row: { isNew: boolean; sheetRowNumber: number | null },
  tabTitle: string
): boolean {
  if (row.isNew) return false;
  if (row.sheetRowNumber === null) return false;
  if (row.sheetRowNumber < 2 || row.sheetRowNumber > 8) return false;
  const parsed = parseTabDefaultMonthYear(tabTitle, 2026);
  return parsed !== null && parsed.month === 12 && parsed.year === 2026;
}

export function toDateTimeLocalValue(raw: string): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const trimmed = (raw ?? '').trim();

  if (trimmed && !isSerialNumberValue(trimmed)) {
    const dmy = trimmed.match(
      /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/
    );
    if (dmy) {
      const dd = Number(dmy[1]);
      const mm = Number(dmy[2]);
      const yyyy = Number(dmy[3]);
      const hh = dmy[4] !== undefined ? Number(dmy[4]) : 0;
      const mi = dmy[5] !== undefined ? Number(dmy[5]) : 0;
      const ss = dmy[6] !== undefined ? Number(dmy[6]) : 0;
      if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
        return `${yyyy}-${pad(mm)}-${pad(dd)}T${pad(hh)}:${pad(mi)}:${pad(ss)}`;
      }
    }

    const iso = trimmed.match(
      /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/
    );
    if (iso) {
      const yyyy = Number(iso[1]);
      const mm = Number(iso[2]);
      const dd = Number(iso[3]);
      const hh = iso[4] !== undefined ? Number(iso[4]) : 0;
      const mi = iso[5] !== undefined ? Number(iso[5]) : 0;
      const ss = iso[6] !== undefined ? Number(iso[6]) : 0;
      if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
        return `${yyyy}-${pad(mm)}-${pad(dd)}T${pad(hh)}:${pad(mi)}:${pad(ss)}`;
      }
    }

    const parsedMs = Date.parse(trimmed);
    if (!Number.isNaN(parsedMs)) {
      const d = new Date(parsedMs);
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    }
  }

  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

export function fromDateTimeLocalValue(localStr: string): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const trimmed = (localStr ?? '').trim();
  const match = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/
  );
  if (match) {
    const [, yyyy, mm, dd, hh, mi, ss] = match;
    return `${dd}/${mm}/${yyyy} ${hh}:${mi}:${ss ?? '00'}`;
  }
  const d = new Date(trimmed);
  if (!Number.isNaN(d.getTime())) {
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }
  return trimmed;
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

export function detectSheetDateOrder(timestamps: string[]): 'DMY' | 'MDY' {
  let dmyEvidence = 0;
  let mdyEvidence = 0;

  for (const ts of timestamps) {
    const trimmed = ts.trim();
    if (!trimmed) continue;
    // Skip ISO YYYY-MM-DD
    if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(trimmed)) continue;

    const match = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
    if (match) {
      const first = Number(match[1]);
      const second = Number(match[2]);
      if (first > 12 && second >= 1 && second <= 12) {
        dmyEvidence += 1;
      } else if (second > 12 && first >= 1 && first <= 12) {
        mdyEvidence += 1;
      }
    }
  }

  return mdyEvidence > dmyEvidence ? 'MDY' : 'DMY';
}

export const MONTH_NAMES_UPPER = [
  'JANUARY',
  'FEBRUARY',
  'MARCH',
  'APRIL',
  'MAY',
  'JUNE',
  'JULY',
  'AUGUST',
  'SEPTEMBER',
  'OCTOBER',
  'NOVEMBER',
  'DECEMBER',
] as const;

export function isSerialNumberValue(raw: string): boolean {
  const trimmed = (raw ?? '').trim();
  return /^\d+$/.test(trimmed);
}

export function getMonthTabTitle(month: number): string {
  return MONTH_NAMES_UPPER[month - 1] ?? 'DECEMBER';
}

export function parseTabDefaultMonthYear(
  tabTitle: string,
  defaultYear: number = 2026
): { month: number; year: number } | null {
  const trimmed = tabTitle.trim();
  if (!trimmed) return null;

  const match = trimmed.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i
  );
  if (!match) return null;

  const month = MONTH_NAME_MAP[match[1].toLowerCase()];
  if (!month) return null;

  const yearMatch = trimmed.match(/\b(20\d{2}|19\d{2})\b/);
  const year = yearMatch ? Number(yearMatch[1]) : defaultYear;
  return { month, year };
}

export function isMonthTabTitle(tabTitle: string): boolean {
  return parseTabDefaultMonthYear(tabTitle) !== null;
}

export function findTabForMonth<T extends { title: string }>(
  tabs: T[],
  month: number
): T | undefined {
  return tabs.find((tab) => parseTabDefaultMonthYear(tab.title)?.month === month);
}

export function parseTimestampMonthYear(
  ts: string,
  preferredOrder: 'DMY' | 'MDY' = 'DMY'
): { month: number; year: number } | null {
  const trimmed = ts.trim();
  if (!trimmed) return null;

  // Ignore pure serial numbers / plain digits (e.g. SR.NO "1", "2", "12")
  if (/^\d+$/.test(trimmed)) {
    return null;
  }

  // 1. Handle YYYY-MM-DD or YYYY/MM/DD
  const isoLike = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoLike) {
    const year = Number(isoLike[1]);
    const month = Number(isoLike[2]);
    if (year >= 1990 && year <= 2100 && month >= 1 && month <= 12) {
      return { month, year };
    }
  }

  // 2. Handle named month formats like "17-Dec-2026", "17 Dec 2026", "Dec 17, 2026"
  const namedMonthMatch = trimmed.match(
    /(?:^|\b)(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b[\s,-]*(\d{1,2})?[\s,-]*(\d{2,4})/i
  );
  if (namedMonthMatch) {
    const month = MONTH_NAME_MAP[namedMonthMatch[1].toLowerCase()];
    let year = Number(namedMonthMatch[3]);
    if (year < 100) year += 2000;
    if (month && year >= 1990 && year <= 2100) {
      return { month, year };
    }
  }

  // 3. Handle DD/MM/YYYY, DD-MM-YYYY, DD/MM/YY (or MM/DD/YYYY if preferredOrder === 'MDY')
  const slashMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    let year = Number(slashMatch[3]);
    if (year < 100) year += 2000;

    if (year >= 1990 && year <= 2100) {
      let month: number;
      if (first > 12) {
        month = second;
      } else if (second > 12) {
        month = first;
      } else {
        month = preferredOrder === 'MDY' ? first : second;
      }
      if (month >= 1 && month <= 12) {
        return { month, year };
      }
    }
  }

  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) {
    const d = new Date(parsed);
    return { month: d.getMonth() + 1, year: d.getFullYear() };
  }

  return null;
}

function escapeSheetTitle(tabTitle: string): string {
  return `'${tabTitle.replace(/'/g, "''")}'`;
}

async function sheetsFetch<T>(
  url: string,
  token: string,
  options?: RequestInit
): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
  });

  if (res.status === 401) {
    throw new AuthExpiredError();
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const apiMessage =
      data?.error?.message || `Google Sheets API error (HTTP ${res.status})`;
    throw new SheetsApiError(apiMessage, res.status);
  }

  return data as T;
}

interface RawSpreadsheetMetaResponse {
  spreadsheetId: string;
  properties: { title: string };
  sheets: Array<{
    properties: {
      sheetId: number;
      title: string;
      index: number;
    };
  }>;
}

export async function fetchSpreadsheetMetadata(
  token: string,
  spreadsheetId: string
): Promise<SpreadsheetInfo> {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}?fields=spreadsheetId,properties.title,sheets(properties(sheetId,title,index))`;

  const meta = await sheetsFetch<RawSpreadsheetMetaResponse>(url, token);

  return {
    spreadsheetId: meta.spreadsheetId,
    title: meta.properties?.title || 'Untitled Spreadsheet',
    tabs: (meta.sheets || []).map((s) => ({
      sheetId: s.properties.sheetId,
      title: s.properties.title,
      index: s.properties.index,
    })),
  };
}

export async function createCollabSpreadsheet(
  token: string,
  title: string
): Promise<SpreadsheetInfo> {
  const tabTitle = 'Collab Tracker';
  const created = await sheetsFetch<RawSpreadsheetMetaResponse>(
    'https://sheets.googleapis.com/v4/spreadsheets',
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        properties: { title: title.trim() || 'Collab & Apparel Tracker' },
        sheets: [
          {
            properties: {
              title: tabTitle,
              gridProperties: {
                frozenRowCount: 1,
                columnCount: SHEET_COLUMNS.length,
                rowCount: 1000,
              },
            },
          },
        ],
      }),
    }
  );

  await initializeSheetHeaders(token, created.spreadsheetId, tabTitle);

  return {
    spreadsheetId: created.spreadsheetId,
    title: created.properties.title,
    tabs: created.sheets.map((s) => ({
      sheetId: s.properties.sheetId,
      title: s.properties.title,
      index: s.properties.index,
    })),
  };
}

export async function initializeSheetHeaders(
  token: string,
  spreadsheetId: string,
  tabTitle: string
): Promise<void> {
  const lastLetter = SHEET_COLUMNS[SHEET_COLUMNS.length - 1].letter;
  const range = `${escapeSheetTitle(tabTitle)}!A1:${lastLetter}1`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`;

  await sheetsFetch(url, token, {
    method: 'PUT',
    body: JSON.stringify({
      range,
      majorDimension: 'ROWS',
      values: [SHEET_COLUMNS.map((c) => c.label)],
    }),
  });
}

interface RawValuesResponse {
  range: string;
  values?: string[][];
}

export interface FetchedSheetData {
  hasHeaders: boolean;
  headerRow: string[];
  rows: SheetRow[];
}

export async function fetchSheetValues(
  token: string,
  spreadsheetId: string,
  tabTitle: string
): Promise<FetchedSheetData> {
  const lastLetter = SHEET_COLUMNS[SHEET_COLUMNS.length - 1].letter;
  const range = `${escapeSheetTitle(tabTitle)}!A1:${lastLetter}2000`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    spreadsheetId
  )}/values/${encodeURIComponent(range)}?valueRenderOption=FORMATTED_VALUE`;

  const response = await sheetsFetch<RawValuesResponse>(url, token);
  const allValues = response.values || [];

  if (allValues.length === 0) {
    return {
      hasHeaders: false,
      headerRow: [],
      rows: [],
    };
  }

  const firstRow = allValues[0] || [];
  const firstRowNonEmpty = firstRow.some((cell) => String(cell ?? '').trim() !== '');
  // Treat Row 1 as header if it has content (standard spreadsheet table structure)
  const dataRows = allValues.slice(1);

  const parsedRows: SheetRow[] = [];
  dataRows.forEach((rawRow, idx) => {
    const sheetRowNumber = idx + 2; // Row 1 is headers, data starts at Row 2
    const values = EMPTY_ROW_VALUES();
    SHEET_COLUMNS.forEach((col, colIdx) => {
      values[col.key] = String(rawRow[colIdx] ?? '');
    });

    // Skip blank template rows that only contain a serial number in Column A
    const hasContentBeyondColA = SHEET_COLUMNS.slice(1).some(
      (col) => values[col.key].trim() !== ''
    );
    const hasValidTimestamp =
      values.timestamp.trim() !== '' && !isSerialNumberValue(values.timestamp);
    if (hasContentBeyondColA || hasValidTimestamp) {
      parsedRows.push({
        clientId: `row-${sheetRowNumber}`,
        sheetRowNumber,
        values: { ...values },
        remoteValues: { ...values },
        isNew: false,
      });
    }
  });

  return {
    hasHeaders: firstRowNonEmpty,
    headerRow: firstRow.map((c) => String(c ?? '')),
    rows: parsedRows,
  };
}

export function rowValuesToArray(
  values: Record<ColumnKey, string>,
  columnCount: number = SHEET_COLUMNS.length
): string[] {
  return SHEET_COLUMNS.slice(0, columnCount).map((col) => values[col.key] ?? '');
}

export async function syncBatchChangesToSheet(
  token: string,
  spreadsheetId: string,
  tabTitle: string,
  updatedRows: SheetRow[],
  newRows: SheetRow[]
): Promise<void> {
  const escapedTab = escapeSheetTitle(tabTitle);
  const lastLetter = SHEET_COLUMNS[SHEET_COLUMNS.length - 1].letter;

  // 1. Update existing rows in a single batchUpdate call
  if (updatedRows.length > 0) {
    const data = updatedRows
      .filter((r) => r.sheetRowNumber !== null)
      .map((r) => ({
        range: `${escapedTab}!A${r.sheetRowNumber}:${lastLetter}${r.sheetRowNumber}`,
        majorDimension: 'ROWS',
        values: [rowValuesToArray(r.values)],
      }));

    if (data.length > 0) {
      await sheetsFetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
          spreadsheetId
        )}/values:batchUpdate`,
        token,
        {
          method: 'POST',
          body: JSON.stringify({
            valueInputOption: 'USER_ENTERED',
            data,
          }),
        }
      );
    }
  }

  // 2. Append new rows
  if (newRows.length > 0) {
    const appendRange = `${escapedTab}!A1:${lastLetter}1`;
    await sheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(
        appendRange
      )}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({
          range: appendRange,
          majorDimension: 'ROWS',
          values: newRows.map((r) => rowValuesToArray(r.values)),
        }),
      }
    );
  }
}

export async function deleteSheetRows(
  token: string,
  spreadsheetId: string,
  sheetId: number,
  sheetRowNumbers: number[]
): Promise<void> {
  const sortedDescending = [...sheetRowNumbers]
    .filter((n) => n >= 2)
    .sort((a, b) => b - a);

  if (sortedDescending.length === 0) return;

  const requests = sortedDescending.map((rowNumber) => ({
    deleteDimension: {
      range: {
        sheetId,
        dimension: 'ROWS',
        startIndex: rowNumber - 1,
        endIndex: rowNumber,
      },
    },
  }));

  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}:batchUpdate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ requests }),
    }
  );
}
