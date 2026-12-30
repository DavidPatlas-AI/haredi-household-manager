(function () {
  function downloadBlob(filename, blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function entriesToRows(state, lang) {
    return state.entries.map((e) => ({
      date: e.date,
      type: e.type,
      category: window.catLabel(e.categoryId, lang),
      categoryId: e.categoryId,
      amount: e.amount,
      note: e.note || '',
      classification: e.classification || '',
    }));
  }

  function exportCsv(state, lang) {
    const rows = entriesToRows(state, lang);
    const headers = ['date', 'type', 'category', 'categoryId', 'amount', 'note', 'classification'];
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push(
        [r.date, r.type, `"${String(r.category).replace(/"/g, '""')}"`, r.categoryId, r.amount, `"${String(r.note).replace(/"/g, '""')}"`, r.classification].join(',')
      );
    }
    const bom = '\uFEFF';
    downloadBlob(`budget-export-${new Date().toISOString().slice(0, 10)}.csv`, new Blob([bom + lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
  }

  function exportExcel(state, lang) {
    if (typeof XLSX === 'undefined') throw new Error('XLSX missing');
    const rows = entriesToRows(state, lang);
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Budget');
    XLSX.writeFile(wb, `budget-export-${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  function exportJson(state) {
    const text = window.BudgetStore.exportBackup(state);
    downloadBlob(`budget-backup-${new Date().toISOString().slice(0, 10)}.json`, new Blob([text], { type: 'application/json' }));
  }

  function csvHeaderLine(text) {
    return String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).find((line) => String(line).trim()) || '';
  }

  function isAppCsvExport(text) {
    const header = csvHeaderLine(text).toLowerCase();
    if (!header) return false;
    const hasCategoryId = header.includes('categoryid') || header.includes('category_id');
    const hasCategory = /(^|,)\s*category\s*(,|$)/.test(header) || header.includes('קטגוריה');
    const hasClassification = header.includes('classification') || header.includes('סיווג');
    return hasCategoryId || (hasCategory && hasClassification);
  }

  function csvTextToObjects(text) {
    const Store = window.BudgetStore;
    const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    if (!lines.length) return [];
    const header = Store.csvCols(lines[0]);
    return lines.slice(1).map((line) => {
      const cols = Store.csvCols(line);
      const obj = {};
      header.forEach((name, i) => {
        obj[String(name || '').trim()] = cols[i] == null ? '' : cols[i];
      });
      return obj;
    });
  }

  function parseCsv(text) {
    const Store = window.BudgetStore;
    if (isAppCsvExport(text)) {
      const entries = Store.parseImportRows(csvTextToObjects(text));
      const objects = entries.map((row) => ({
        date: row.date,
        type: row.type,
        amount: row.amount,
        note: row.note || '',
        categoryId: row.categoryId,
        classification: row.classification || '',
        Description: row.note || '',
      }));
      objects.skipped = entries.skipped || 0;
      return objects;
    }
    const bankRows = Store.parseBankCsv(text);
    const skipped = bankRows.skipped || 0;
    const objects = bankRows.map((row) => ({
      date: row.date,
      type: row.type,
      amount: row.amount,
      note: row.note || row.merchant || '',
      categoryId: row.categoryId,
      Description: row.merchant || '',
    }));
    objects.skipped = skipped;
    return objects;
  }

  async function importFile(file) {
    const Store = window.BudgetStore;
    const name = (file.name || '').toLowerCase();
    if (name.endsWith('.json')) {
      const text = await file.text();
      return { kind: 'backup', state: Store.parseBackup(text) };
    }
    if (name.endsWith('.csv') || file.type.includes('csv') || file.type.includes('text')) {
      const text = await file.text();
      if (isAppCsvExport(text)) {
        const entries = Store.parseImportRows(csvTextToObjects(text));
        return { kind: 'entries', entries, imported: entries.length, skipped: entries.skipped || 0 };
      }
      const bankRows = Store.parseBankCsv(text);
      const entries = Store.bankRowsToEntries(bankRows);
      return { kind: 'entries', entries, imported: entries.length, skipped: bankRows.skipped || 0 };
    }
    if (typeof XLSX === 'undefined') throw new Error('XLSX missing');
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    let rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
    rows = rows.map((r) => {
      const next = { ...r };
      const d = next.date || next.תאריך || next.Date;
      if (typeof d === 'number' && XLSX.SSF) {
        const parsed = XLSX.SSF.parse_date_code(d);
        if (parsed) {
          const mm = String(parsed.m).padStart(2, '0');
          const dd = String(parsed.d).padStart(2, '0');
          next.date = `${parsed.y}-${mm}-${dd}`;
        }
      }
      return next;
    });
    const entries = Store.parseImportRows(rows);
    return { kind: 'entries', entries, imported: entries.length, skipped: entries.skipped || 0 };
  }

  window.BudgetIO = { exportCsv, exportExcel, exportJson, importFile, parseCsv, downloadBlob };
})();
