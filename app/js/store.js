(function () {
  const STORAGE_KEY = 'haredi-budget-v1';

  function uid() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function defaultState() {
    return {
      version: 1,
      lang: 'he',
      entries: [],
      holidays: window.HOLIDAY_PRESETS.map((h) => ({
        id: h.id,
        categoryId: h.categoryId,
        year: new Date().getFullYear(),
        planned: 0,
      })),
      gemachs: [],
      goals: [],
      limits: {},
      recurring: [],
      maaserRate: 0.1,
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return Object.assign(defaultState(), parsed, {
        entries: Array.isArray(parsed.entries) ? parsed.entries : [],
        holidays: Array.isArray(parsed.holidays) ? parsed.holidays : defaultState().holidays,
        gemachs: Array.isArray(parsed.gemachs) ? parsed.gemachs : [],
        goals: Array.isArray(parsed.goals) ? parsed.goals : [],
        limits: parsed.limits && typeof parsed.limits === 'object' ? parsed.limits : {},
        recurring: Array.isArray(parsed.recurring) ? parsed.recurring : [],
      });
    } catch (e) {
      console.warn('Failed to load state, using defaults', e);
      return defaultState();
    }
  }

  function save(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function monthKey(dateStr) {
    return String(dateStr || '').slice(0, 7);
  }

  function entriesForMonth(state, ym) {
    return state.entries.filter((e) => monthKey(e.date) === ym);
  }

  function sumByType(entries, type) {
    return entries.filter((e) => e.type === type).reduce((s, e) => s + Number(e.amount || 0), 0);
  }

  function categorySpend(state, categoryId, ym) {
    return state.entries
      .filter((e) => e.type === 'expense' && e.categoryId === categoryId && monthKey(e.date) === ym)
      .reduce((s, e) => s + Number(e.amount || 0), 0);
  }

  function maaserSummary(state, ymOrYear, mode) {
    const rate = state.maaserRate || 0.1;
    let entries = state.entries;
    if (mode === 'month') {
      entries = entries.filter((e) => monthKey(e.date) === ymOrYear);
    } else {
      entries = entries.filter((e) => String(e.date).startsWith(String(ymOrYear)));
    }
    const income = sumByType(entries, 'income');
    const given = entries
      .filter((e) => e.type === 'expense' && window.TZEDAKAH_CATEGORY_IDS.has(e.categoryId))
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    const due = Math.max(0, income * rate - given);
    return { income, given, due, obligation: income * rate, rate };
  }

  function exportBackup(state) {
    return JSON.stringify(state, null, 2);
  }

  function importBackup(jsonText) {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object') throw new Error('Invalid backup');
    const next = Object.assign(defaultState(), parsed);
    save(next);
    return next;
  }

  function parseImportRows(rows) {
    const cats = window.BUDGET_CATEGORIES;
    function matchCat(name, type) {
      const n = String(name || '').trim().toLowerCase();
      if (!n) return null;
      let found = cats.find((c) => c.he.toLowerCase() === n || c.ru.toLowerCase() === n || c.id === n);
      if (!found) found = cats.find((c) => c.he.toLowerCase().includes(n) || c.ru.toLowerCase().includes(n));
      if (!found && type) found = cats.find((c) => c.type === type && (c.he.includes(name) || c.ru.includes(name)));
      return found;
    }

    const out = [];
    for (const row of rows) {
      const date = String(row.date || row.תאריך || row.Date || '').slice(0, 10);
      const typeRaw = String(row.type || row.סוג || row.Type || '').toLowerCase();
      let type = 'expense';
      if (typeRaw.includes('inc') || typeRaw.includes('הכנס') || typeRaw.includes('доход')) type = 'income';
      if (typeRaw.includes('exp') || typeRaw.includes('הוצ') || typeRaw.includes('расход')) type = 'expense';
      const catName = row.category || row.קטגוריה || row.Category || '';
      const amount = Number(String(row.amount || row.סכום || row.Amount || '0').replace(/,/g, ''));
      const note = row.note || row.תיאור || row.description || row.Description || '';
      if (!date || !amount || Number.isNaN(amount)) continue;
      const cat = matchCat(catName, type) || (type === 'income' ? cats.find((c) => c.id === 'inc-other') : cats.find((c) => c.id === 'exp-other'));
      out.push({
        id: uid(),
        type,
        categoryId: cat.id,
        amount: Math.abs(amount),
        date,
        note: String(note || ''),
        createdAt: new Date().toISOString(),
      });
    }
    return out;
  }

  window.BudgetStore = {
    STORAGE_KEY,
    uid,
    defaultState,
    load,
    save,
    monthKey,
    entriesForMonth,
    sumByType,
    categorySpend,
    maaserSummary,
    exportBackup,
    importBackup,
    parseImportRows,
  };
})();
