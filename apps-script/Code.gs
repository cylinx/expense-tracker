/**
 * 記帳本 v3 - Google Sheets 後端 (Google Apps Script)
 *
 * 部署方式：
 * 1. 建立一個新的 Google 試算表（例如命名為「2026 個人記帳本」）。
 * 2. 點擊上方選單「擴充功能」→「Apps Script」。
 * 3. 清空編輯器原本的內容，將本檔案完整貼上。
 * 4. 修改下方 API_TOKEN 成你自己專屬的密碼（英數字皆可）。
 * 5. 點擊右上角「部署」→「新增部署作業」：
 *    - 類型選擇「網頁應用程式」
 *    - 執行身分：「我」
 *    - 誰可以存取：「任何人」（放心，已透過 API_TOKEN 保護）
 * 6. 完成授權後，複製產生的「網頁應用程式網址」（結尾是 /exec），
 *    貼到 記帳本v3.html 的「☁️ 雲端同步設定」即可！
 */

// ⚠️ 請務必改成你自己的專屬密碼，並與網頁端設定一致
const API_TOKEN = 'CHANGE_ME_2026_EXPENSE_SECRET';

const EXPENSES_SHEET_NAME = 'Expenses';
const CATEGORIES_SHEET_NAME = 'Categories';

function getOrCreateSheets_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let expSheet = ss.getSheetByName(EXPENSES_SHEET_NAME);
  if (!expSheet) {
    expSheet = ss.insertSheet(EXPENSES_SHEET_NAME);
    expSheet.getRange(1, 1, 1, 6).setValues([['id', 'date', 'category', 'desc', 'amount', 'updatedAt']]);
    expSheet.setFrozenRows(1);
    expSheet.getRange('A:A').setNumberFormat('@');
    expSheet.getRange('B:B').setNumberFormat('@');
    expSheet.getRange('E:E').setNumberFormat('#,##0');
    expSheet.getRange(1, 1, 1, 6).setFontWeight('bold').setBackground('#f1f5f9');
  }

  let catSheet = ss.getSheetByName(CATEGORIES_SHEET_NAME);
  if (!catSheet) {
    catSheet = ss.insertSheet(CATEGORIES_SHEET_NAME);
    catSheet.getRange(1, 1).setValue('category');
    catSheet.setFrozenRows(1);
    catSheet.getRange(1, 1).setFontWeight('bold').setBackground('#f1f5f9');
  }

  return { expSheet, catSheet };
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function normalizeDate_(val) {
  if (val instanceof Date && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  const s = String(val || '').trim().replace(/\//g, '-');
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) {
    return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  }
  return s;
}

function readAllData_(expSheet, catSheet) {
  const expLastRow = expSheet.getLastRow();
  const records = [];

  if (expLastRow >= 2) {
    const values = expSheet.getRange(2, 1, expLastRow - 1, 6).getValues();
    for (let i = 0; i < values.length; i++) {
      const row = values[i];
      let rawId = row[0];
      const dateStr = normalizeDate_(row[1]);
      const category = String(row[2] || '').trim();
      const desc = String(row[3] || '').trim();
      const amount = Number(row[4]);

      // 略過完全空白列
      if (!rawId && !dateStr && !desc && !amount) continue;

      // 若使用者直接在 Google 試算表手動新增列而沒填 id，自動補發並寫回
      if (!rawId) {
        rawId = String(Date.now() + i);
        expSheet.getRange(i + 2, 1).setNumberFormat('@').setValue(rawId);
      }

      const idNum = Number(rawId);
      records.push({
        id: Number.isFinite(idNum) && String(idNum) === String(rawId).trim() ? idNum : String(rawId).trim(),
        date: dateStr,
        category: category || '其他',
        desc: desc || category || '未分類',
        amount: Number.isFinite(amount) ? amount : 0,
        updatedAt: row[5] ? String(row[5]) : ''
      });
    }
  }

  const catLastRow = catSheet.getLastRow();
  const customCategories = [];
  if (catLastRow >= 2) {
    const catValues = catSheet.getRange(2, 1, catLastRow - 1, 1).getValues();
    const seen = new Set();
    for (let i = 0; i < catValues.length; i++) {
      const c = String(catValues[i][0] || '').trim();
      if (c && !seen.has(c)) {
        seen.add(c);
        customCategories.push(c);
      }
    }
  }

  return { records, customCategories };
}

function findRowById_(expSheet, targetId) {
  const lastRow = expSheet.getLastRow();
  if (lastRow < 2) return -1;
  const ids = expSheet.getRange(2, 1, lastRow - 1, 1).getValues();
  const targetStr = String(targetId).trim();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]).trim() === targetStr) {
      return i + 2; // 1-based sheet row
    }
  }
  return -1;
}

function addRecordOp_(expSheet, rec) {
  if (!rec || rec.id === undefined || rec.id === null) return;
  const existingRow = findRowById_(expSheet, rec.id);
  const now = new Date().toISOString();
  const rowData = [
    String(rec.id),
    normalizeDate_(rec.date),
    String(rec.category || '其他'),
    String(rec.desc || rec.category || ''),
    Number(rec.amount) || 0,
    rec.updatedAt || now
  ];

  if (existingRow !== -1) {
    // Idempotent: 若重試造成重複 id，改為更新而非重複新增
    const range = expSheet.getRange(existingRow, 1, 1, 6);
    expSheet.getRange(existingRow, 1, 1, 2).setNumberFormat('@');
    range.setValues([rowData]);
  } else {
    const nextRow = expSheet.getLastRow() + 1;
    expSheet.getRange(nextRow, 1, 1, 2).setNumberFormat('@');
    expSheet.getRange(nextRow, 1, 1, 6).setValues([rowData]);
  }
}

function updateRecordOp_(expSheet, rec) {
  if (!rec || rec.id === undefined || rec.id === null) return false;
  const rowIdx = findRowById_(expSheet, rec.id);
  if (rowIdx === -1) {
    // 若該筆尚未在雲端，改為新增避免資料遺失
    addRecordOp_(expSheet, rec);
    return true;
  }
  const now = new Date().toISOString();
  expSheet.getRange(rowIdx, 2).setNumberFormat('@');
  expSheet.getRange(rowIdx, 2, 1, 5).setValues([[
    normalizeDate_(rec.date),
    String(rec.category || '其他'),
    String(rec.desc || rec.category || ''),
    Number(rec.amount) || 0,
    rec.updatedAt || now
  ]]);
  return true;
}

function deleteRecordOp_(expSheet, id) {
  const rowIdx = findRowById_(expSheet, id);
  if (rowIdx !== -1) {
    expSheet.deleteRow(rowIdx);
    return true;
  }
  return false;
}

function addCategoryOp_(catSheet, categoryName) {
  const name = String(categoryName || '').trim();
  if (!name) return;
  const lastRow = catSheet.getLastRow();
  if (lastRow >= 2) {
    const existing = catSheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < existing.length; i++) {
      if (String(existing[i][0]).trim() === name) return;
    }
  }
  catSheet.getRange(lastRow + 1, 1).setValue(name);
}

function bulkImportOp_(expSheet, incomingRecords) {
  if (!Array.isArray(incomingRecords) || incomingRecords.length === 0) {
    return { importedCount: 0, skippedCount: 0 };
  }

  const existingIds = new Set();
  const lastRow = expSheet.getLastRow();
  if (lastRow >= 2) {
    const ids = expSheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) {
      const idStr = String(ids[i][0]).trim();
      if (idStr) existingIds.add(idStr);
    }
  }

  const now = new Date().toISOString();
  const rowsToInsert = [];
  let skippedCount = 0;

  for (let i = 0; i < incomingRecords.length; i++) {
    const r = incomingRecords[i];
    if (!r || !r.date) {
      skippedCount++;
      continue;
    }
    const idStr = String(r.id !== undefined && r.id !== null ? r.id : (Date.now() + i)).trim();
    if (existingIds.has(idStr)) {
      skippedCount++;
      continue;
    }
    existingIds.add(idStr);
    rowsToInsert.push([
      idStr,
      normalizeDate_(r.date),
      String(r.category || '其他'),
      String(r.desc || r.category || ''),
      Number(r.amount) || 0,
      r.updatedAt || now
    ]);
  }

  if (rowsToInsert.length > 0) {
    const startRow = expSheet.getLastRow() + 1;
    expSheet.getRange(startRow, 1, rowsToInsert.length, 2).setNumberFormat('@');
    expSheet.getRange(startRow, 1, rowsToInsert.length, 6).setValues(rowsToInsert);
  }

  return { importedCount: rowsToInsert.length, skippedCount };
}

function doGet(e) {
  try {
    const token = (e && e.parameter && e.parameter.token) ? String(e.parameter.token) : '';
    if (token !== API_TOKEN) {
      return jsonResponse_({ ok: false, error: 'Unauthorized: 密鑰錯誤' });
    }

    const action = (e.parameter.action || 'list').toLowerCase();
    const { expSheet, catSheet } = getOrCreateSheets_();

    if (action === 'ping') {
      return jsonResponse_({ ok: true, message: 'pong', serverTime: new Date().toISOString() });
    }

    const data = readAllData_(expSheet, catSheet);
    return jsonResponse_({
      ok: true,
      records: data.records,
      customCategories: data.customCategories,
      serverTime: new Date().toISOString()
    });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);

    if (!body || String(body.token || '') !== API_TOKEN) {
      return jsonResponse_({ ok: false, error: 'Unauthorized: 密鑰錯誤' });
    }

    const { expSheet, catSheet } = getOrCreateSheets_();
    const action = body.action;

    if (action === 'add') {
      addRecordOp_(expSheet, body.record);
      return jsonResponse_({ ok: true, id: body.record && body.record.id });
    }

    if (action === 'update') {
      updateRecordOp_(expSheet, body.record);
      return jsonResponse_({ ok: true, id: body.record && body.record.id });
    }

    if (action === 'delete') {
      const deleted = deleteRecordOp_(expSheet, body.id);
      return jsonResponse_({ ok: true, deleted });
    }

    if (action === 'addCategory') {
      addCategoryOp_(catSheet, body.category);
      return jsonResponse_({ ok: true, category: body.category });
    }

    if (action === 'bulkImport') {
      const result = bulkImportOp_(expSheet, body.records);
      return jsonResponse_({ ok: true, ...result });
    }

    if (action === 'syncBatch') {
      const ops = Array.isArray(body.ops) ? body.ops : [];
      for (let i = 0; i < ops.length; i++) {
        const op = ops[i];
        if (!op || !op.type) continue;
        if (op.type === 'add') addRecordOp_(expSheet, op.payload);
        else if (op.type === 'update') updateRecordOp_(expSheet, op.payload);
        else if (op.type === 'delete') deleteRecordOp_(expSheet, op.payload && op.payload.id);
        else if (op.type === 'addCategory') addCategoryOp_(catSheet, op.payload && op.payload.category);
      }
      const data = readAllData_(expSheet, catSheet);
      return jsonResponse_({
        ok: true,
        applied: ops.length,
        records: data.records,
        customCategories: data.customCategories,
        serverTime: new Date().toISOString()
      });
    }

    return jsonResponse_({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}
