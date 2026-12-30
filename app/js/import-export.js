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

  function parseCsv(text) {
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
    if (!lines.length) return [];
    const split = (line) => {
      const out = [];
      let cur = '';
      let q = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (q && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else q = !q;
        } else if (ch === ',' && !q) {
          out.push(cur);
          cur = '';
        } else cur += ch;
      }
      out.push(cur);
      return out;
    };
    const headers = split(lines[0]).map((h) => h.trim());
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = split(lines[i]);
      const obj = {};
      headers.forEach((h, idx) => {
        obj[h] = cols[idx];
      });
      rows.push(obj);
    }
    return rows;
  }

  async function importFile(file) {
    const name = (file.name || '').toLowerCase();
    if (name.endsWith('.json')) {
      const text = await file.text();
      return { kind: 'backup', state: window.BudgetStore.parseBackup(text) };
    }
    let rows = [];
    if (name.endsWith('.csv') || file.type.includes('csv') || file.type.includes('text')) {
      rows = parseCsv(await file.text());
    } else {
      if (typeof XLSX === 'undefined') throw new Error('XLSX missing');
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
      // Normalize excel date serials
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
    }
    const entries = window.BudgetStore.parseImportRows(rows);
    return { kind: 'entries', entries };
  }

  window.BudgetIO = { exportCsv, exportExcel, exportJson, importFile, parseCsv, downloadBlob };
})();
