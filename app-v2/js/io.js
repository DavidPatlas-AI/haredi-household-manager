/* Files in and out: backup JSON, CSV (safe for Excel), bank CSV import with
   duplicate check and a reason for every skipped row, and the three saving modes. */
(function () {
  const M = () => window.Money;

  // A cell that starts with = + - @ could run as a formula in Excel. Prefix it.
  function safeCell(v) {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCSV(rows) { return '\ufeff' + rows.map(r => r.map(safeCell).join(',')).join('\r\n'); }

  // CSV parser that keeps quoted commas and line breaks.
  function parseCSV(text) {
    text = String(text).replace(/^\ufeff/, '');
    const delim = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : (text.indexOf('\t') > -1 && text.indexOf(',') < 0 ? '\t' : ',');
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(c => String(c).trim() !== ''));
  }

  function hashTx(t) { return [t.date, t.kind, t.amount, (t.note || '').trim().toLowerCase()].join('|'); }

  // Turn a bank or card CSV into entries. Finds date / amount / description columns by header words.
  function importRows(rows, state, guessCat) {
    const res = { added: [], skipped: [] };
    if (!rows.length) { res.error = 'empty'; return res; }
    const head = rows[0].map(h => String(h).trim().toLowerCase());
    const find = words => head.findIndex(h => words.some(w => h.includes(w)));
    let iDate = find(['תאריך', 'date', 'дата']), iAmt = find(['סכום', 'amount', 'סכום חיוב', 'сумма']), iDesc = find(['תיאור', 'פירוט', 'שם בית', 'description', 'описание', 'הערה']);
    let iDebit = find(['חובה', 'debit', 'חיוב']), iCredit = find(['זכות', 'credit']);
    const hasHead = iDate > -1 || iAmt > -1 || iDebit > -1;
    if (!hasHead) { iDate = 0; iAmt = 1; iDesc = 2; }
    const existing = new Set(state.tx.map(hashTx)), seen = new Set();
    rows.slice(hasHead ? 1 : 0).forEach((r, n) => {
      const line = n + (hasHead ? 2 : 1);
      const date = normDate(r[iDate]);
      if (!date) return res.skipped.push({ line, why: 'date', raw: r.join(' | ') });
      let p, kind;
      if (iAmt > -1 && String(r[iAmt] || '').trim()) { p = M().parse(r[iAmt]); kind = p.ok && p.negative ? 'neg' : 'pos'; }
      else if (iDebit > -1 && String(r[iDebit] || '').trim()) { p = M().parse(r[iDebit]); kind = 'pos'; }
      else if (iCredit > -1 && String(r[iCredit] || '').trim()) { p = M().parse(r[iCredit]); kind = 'credit'; }
      if (!p || !p.ok || !p.agorot) return res.skipped.push({ line, why: 'amount', raw: r.join(' | ') });
      const note = String(r[iDesc] || '').trim().slice(0, 120);
      // Card files list purchases as positive and refunds as negative. A credit column is income or a refund.
      const t = { id: uid(), date, kind: kind === 'pos' ? 'exp' : 'refund', amount: p.agorot, cat: guessCat(note) || 'misc', member: null, pay: 'card', cls: null, note, src: 'import' };
      if (kind === 'credit') t.kind = 'inc', t.cat = 'irregular-in';
      const h = hashTx(t);
      if (existing.has(h) || seen.has(h)) return res.skipped.push({ line, why: 'dup', raw: r.join(' | ') });
      seen.add(h); res.added.push(t);
    });
    return res;
  }
  function normDate(v) {
    const s = String(v || '').trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
    m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
    if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; if (+m[2] > 12) return null; return y + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'); }
    return null;
  }
  function uid() { return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4); }

  // Deliver a file: the share sheet (Mail, Drive, Files) where the phone offers it, a download otherwise.
  async function deliver(name, text, mime, how) {
    // Inside an embedded preview frame downloads are blocked: let the caller offer Copy instead.
    let framed = false; try { framed = window.top !== window.self; } catch (e) { framed = true; }
    if (framed) return 'failed';
    const blob = new Blob([text], { type: mime });
    if (how !== 'download' && navigator.canShare) {
      try {
        const file = new File([blob], name, { type: mime });
        if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return 'shared'; }
      } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
    }
    try {
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      return 'downloaded';
    } catch (e) { return 'failed'; }
  }

  // Google Drive auto-save needs a Google client id, set once in js/config.js.
  const Drive = {
    ready() { return !!(window.APP_CONFIG && window.APP_CONFIG.googleClientId); },
    async token() {
      if (!this.ready()) throw new Error('no-client-id');
      await loadScript('https://accounts.google.com/gsi/client');
      return new Promise((res, rej) => {
        const c = google.accounts.oauth2.initTokenClient({ client_id: APP_CONFIG.googleClientId, scope: 'https://www.googleapis.com/auth/drive.file', callback: r => r.access_token ? res(r.access_token) : rej(new Error('denied')) });
        c.requestAccessToken();
      });
    },
    async save(state) {
      const tok = await this.token(), meta = { name: 'תקציב-משפחתי.json', mimeType: 'application/json' };
      const body = new FormData();
      body.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
      body.append('file', new Blob([JSON.stringify(state)], { type: 'application/json' }));
      const id = state.settings.driveFileId;
      const url = id ? `https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=multipart` : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';
      const r = await fetch(url, { method: id ? 'PATCH' : 'POST', headers: { Authorization: 'Bearer ' + tok }, body });
      if (!r.ok) throw new Error('drive-' + r.status);
      return (await r.json()).id;
    },
    async load(id) {
      const tok = await this.token();
      const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`, { headers: { Authorization: 'Bearer ' + tok } });
      if (!r.ok) throw new Error('drive-' + r.status);
      return r.json();
    }
  };
  function loadScript(src) {
    return new Promise((res, rej) => { if (document.querySelector(`script[src="${src}"]`)) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('offline')); document.head.appendChild(s); });
  }

  window.IO = { toCSV, parseCSV, importRows, deliver, Drive, uid, hashTx, normDate, safeCell };
})();
