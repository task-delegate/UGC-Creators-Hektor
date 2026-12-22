import {
  EMPTY_ROW_VALUES,
  SHEET_COLUMNS,
  SheetRow,
  SpreadsheetInfo,
} from '../types/sheet';
import { isSerialNumberValue, rowValuesToArray } from './googleSheetsApi';

export const DEFAULT_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbxIcJK93USbfYNQ_WwuYMMnXNo4zyryO7H67sEYqn-fIhRujREHwefrXOlPtFkENgjb/exec';

export class AppsScriptUnsupportedActionError extends Error {
  constructor(message = 'Deployed Apps Script needs update to send emails directly.') {
    super(message);
    this.name = 'AppsScriptUnsupportedActionError';
  }
}

export const APPS_SCRIPT_CODE = `function authorizeMail() {
  return MailApp.getRemainingDailyQuota();
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheets = ss.getSheets();
    const requestedTab = (e && e.parameter && e.parameter.tab) || '';
    const sheet = requestedTab ? ss.getSheetByName(requestedTab) : sheets[0];
    if (!sheet) return jsonResponse({ error: 'Tab not found' });

    const lastRow = sheet.getLastRow();
    const colCount = Math.max(13, sheet.getLastColumn());
    const values = lastRow > 0
      ? sheet.getRange(1, 1, lastRow, Math.min(colCount, 13)).getDisplayValues()
      : [];

    return jsonResponse({
      spreadsheetId: ss.getId(),
      title: ss.getName(),
      activeTab: sheet.getName(),
      columnCount: 13,
      tabs: sheets.map(function(s, idx) {
        return { sheetId: s.getSheetId(), title: s.getName(), index: idx };
      }),
      values: values
    });
  } catch (err) {
    return jsonResponse({ error: err.message || String(err) });
  }
}

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (payload.action === 'ensureMonthTab') {
      var targetTabName = String(payload.tab || '').trim();
      if (!targetTabName) return jsonResponse({ error: 'Tab name is required' });
      var existingSheet = ss.getSheetByName(targetTabName);
      if (!existingSheet) {
        existingSheet = ss.insertSheet(targetTabName, 0);
        var monthHeaders = [
          'Timestamp', 'Name', 'Contact', 'Address', 'Instagram Handle',
          'Email ID', 'Collab Type / Pay', 'Product', 'Color Name',
          'Size', 'Confirmation Mail Received', 'Tracking Details', 'Mail Send'
        ];
        var headerRange = existingSheet.getRange(1, 1, 1, monthHeaders.length);
        headerRange.setValues([monthHeaders]);
        headerRange.setBackground('#065f46');
        headerRange.setFontColor('#ffffff');
        headerRange.setFontWeight('bold');
        headerRange.setFontFamily('Calibri');
        headerRange.setFontSize(12);
        headerRange.setHorizontalAlignment('center');
        existingSheet.setFrozenRows(1);
      }
      return jsonResponse({ ok: true, tab: existingSheet.getName() });
    }

    const sheet = payload.tab ? ss.getSheetByName(payload.tab) : ss.getSheets()[0];
    if (!sheet) return jsonResponse({ error: 'Tab not found' });

    if (payload.action === 'initHeaders') {
      const headers = [
        'Timestamp', 'Name', 'Contact', 'Address', 'Instagram Handle',
        'Email ID', 'Collab Type / Pay', 'Product', 'Color Name',
        'Size', 'Confirmation Mail Received', 'Tracking Details', 'Mail Send'
      ];
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      return jsonResponse({ ok: true });
    }

    if (payload.action === 'sync') {
      if (Array.isArray(payload.updates)) {
        payload.updates.forEach(function(item) {
          var width = Array.isArray(item.values) ? item.values.length : 12;
          sheet.getRange(item.rowNumber, 1, 1, width).setValues([item.values]);
        });
      }
      if (Array.isArray(payload.appends) && payload.appends.length > 0) {
        var appendWidth = payload.appends[0].length || 12;
        const startRow = Math.max(2, sheet.getLastRow() + 1);
        sheet.getRange(startRow, 1, payload.appends.length, appendWidth).setValues(payload.appends);
      }
      return jsonResponse({ ok: true });
    }

    if (payload.action === 'deleteRows') {
      const sorted = (payload.rowNumbers || []).slice().sort(function(a, b) { return b - a; });
      sorted.forEach(function(r) {
        if (r >= 2) sheet.deleteRow(r);
      });
      return jsonResponse({ ok: true });
    }

    if (payload.action === 'sendMail') {
      if (!payload.to || String(payload.to).trim() === '') {
        return jsonResponse({ error: 'At least one recipient email is required.' });
      }
      var mailOptions = {
        to: String(payload.to),
        subject: String(payload.subject || 'UGC Creator -'),
        htmlBody: String(payload.htmlBody || ''),
        body: String(payload.textBody || '')
      };
      if (payload.cc && String(payload.cc).trim() !== '') {
        mailOptions.cc = String(payload.cc);
      }
      MailApp.sendEmail(mailOptions);

      if (payload.rowNumber && payload.rowNumber >= 2) {
        if (!sheet.getRange(1, 13).getValue()) {
          sheet.getRange(1, 13).setValue('Mail Send');
        }
        sheet.getRange(payload.rowNumber, 13).setValue(String(payload.statusText || 'Mail Sent'));
      }
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: 'Unknown action' });
  } catch (err) {
    return jsonResponse({ error: err.message || String(err) });
  }
}`;

export function isValidAppsScriptUrl(url: string): boolean {
  const trimmed = url.trim();
  return /^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec/.test(
    trimmed
  );
}

interface AppsScriptGetResponse {
  spreadsheetId: string;
  title: string;
  activeTab: string;
  columnCount?: number;
  tabs: Array<{ sheetId: number; title: string; index: number }>;
  values: string[][];
  error?: string;
}

const detectedColumnCountByUrl = new Map<string, number>();

export async function fetchAppsScriptSheet(
  webAppUrl: string,
  tabTitle?: string
): Promise<{
  info: SpreadsheetInfo;
  activeTab: string;
  hasHeaders: boolean;
  rows: SheetRow[];
}> {
  const separator = webAppUrl.includes('?') ? '&' : '?';
  const url = tabTitle
    ? `${webAppUrl}${separator}tab=${encodeURIComponent(tabTitle)}`
    : webAppUrl;

  const res = await fetch(url, {
    method: 'GET',
    redirect: 'follow',
  });

  if (!res.ok) {
    throw new Error(`Apps Script request failed (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as AppsScriptGetResponse;
  if (data.error) {
    throw new Error(data.error);
  }

  const allValues = data.values || [];
  const maxRowLength = allValues.reduce((max, row) => Math.max(max, row.length), 0);
  const detectedCols =
    typeof data.columnCount === 'number'
      ? data.columnCount
      : maxRowLength >= 13
      ? 13
      : 12;
  detectedColumnCountByUrl.set(webAppUrl, Math.min(SHEET_COLUMNS.length, Math.max(12, detectedCols)));

  const firstRow = allValues[0] || [];
  const hasHeaders = firstRow.some((cell) => String(cell ?? '').trim() !== '');
  const dataRows = allValues.slice(1);

  const parsedRows: SheetRow[] = [];
  dataRows.forEach((rawRow, idx) => {
    const sheetRowNumber = idx + 2;
    const values = EMPTY_ROW_VALUES();
    SHEET_COLUMNS.forEach((col, colIdx) => {
      values[col.key] = String(rawRow[colIdx] ?? '');
    });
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
    info: {
      spreadsheetId: data.spreadsheetId,
      title: data.title || 'Google Sheet',
      tabs: data.tabs || [],
    },
    activeTab: data.activeTab || (data.tabs?.[0]?.title ?? 'Sheet1'),
    hasHeaders,
    rows: parsedRows,
  };
}

async function postToAppsScript(
  webAppUrl: string,
  payload: Record<string, unknown>
): Promise<void> {
  const res = await fetch(webAppUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(`Apps Script sync failed (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as { ok?: boolean; error?: string };
  if (data.error) {
    if (data.error === 'Unknown action') {
      throw new AppsScriptUnsupportedActionError();
    }
    throw new Error(data.error);
  }
}

export async function appsScriptInitHeaders(
  webAppUrl: string,
  tabTitle: string
): Promise<void> {
  await postToAppsScript(webAppUrl, {
    action: 'initHeaders',
    tab: tabTitle,
  });
}

export async function appsScriptSyncBatch(
  webAppUrl: string,
  tabTitle: string,
  updatedRows: SheetRow[],
  newRows: SheetRow[]
): Promise<void> {
  const colCount = detectedColumnCountByUrl.get(webAppUrl) ?? 12;
  await postToAppsScript(webAppUrl, {
    action: 'sync',
    tab: tabTitle,
    updates: updatedRows
      .filter((r) => r.sheetRowNumber !== null)
      .map((r) => ({
        rowNumber: r.sheetRowNumber,
        values: rowValuesToArray(r.values, colCount),
      })),
    appends: newRows.map((r) => rowValuesToArray(r.values, colCount)),
  });
}

export async function appsScriptDeleteRows(
  webAppUrl: string,
  tabTitle: string,
  rowNumbers: number[]
): Promise<void> {
  await postToAppsScript(webAppUrl, {
    action: 'deleteRows',
    tab: tabTitle,
    rowNumbers,
  });
}

export interface SendMailPayload {
  tabTitle: string;
  rowNumber: number | null;
  to: string;
  cc?: string;
  subject: string;
  htmlBody: string;
  textBody: string;
  statusText: string;
}

export async function appsScriptSendMail(
  webAppUrl: string,
  payload: SendMailPayload
): Promise<void> {
  await postToAppsScript(webAppUrl, {
    action: 'sendMail',
    tab: payload.tabTitle,
    rowNumber: payload.rowNumber,
    to: payload.to,
    cc: payload.cc || '',
    subject: payload.subject,
    htmlBody: payload.htmlBody,
    textBody: payload.textBody,
    statusText: payload.statusText,
  });
}

export async function appsScriptEnsureMonthTab(
  webAppUrl: string,
  tabTitle: string
): Promise<void> {
  await postToAppsScript(webAppUrl, {
    action: 'ensureMonthTab',
    tab: tabTitle,
  });
}
