(function () {
  const STORAGE_KEY = 'haredi-budget-v1';

  function uid() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  }

  const SAFE_ID = /^[A-Za-z0-9._:-]{1,80}$/;
  const SAFE_DATE = /^\d{4}-\d{2}-\d{2}$/;

  function safeId(raw) {
    const s = String(raw == null ? '' : raw);
    return SAFE_ID.test(s) ? s : uid();
  }

  function safeText(raw, max) {
    return String(raw == null ? '' : raw).slice(0, max || 500);
  }

  function safeDate(raw) {
    const s = String(raw == null ? '' : raw).slice(0, 10);
    return SAFE_DATE.test(s) ? s : new Date().toISOString().slice(0, 10);
  }

  function safeNum(raw, fallback) {
    const n = Number(raw);
    return Number.isFinite(n) ? n : fallback == null ? 0 : fallback;
  }

  function knownCategory(id, type) {
    const cats = window.BUDGET_CATEGORIES || [];
    const s = String(id || '');
    if (cats.some((c) => c.id === s)) return s;
    const fallback = type === 'income' ? 'inc-other' : 'exp-other';
    return cats.some((c) => c.id === fallback) ? fallback : s.replace(/[^A-Za-z0-9._:-]/g, '').slice(0, 80) || fallback;
  }

  function sanitizeEntry(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const type = src.type === 'income' ? 'income' : 'expense';
    return {
      id: safeId(src.id),
      type,
      categoryId: knownCategory(src.categoryId, type),
      amount: Math.abs(safeNum(src.amount, 0)),
      date: safeDate(src.date),
      note: safeText(src.note, 500),
      recurringId: src.recurringId ? safeId(src.recurringId) : undefined,
      createdAt: safeText(src.createdAt, 40) || new Date().toISOString(),
    };
  }

  function sanitizeRepayment(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      id: safeId(src.id),
      amount: Math.abs(safeNum(src.amount, 0)),
      date: safeDate(src.date),
    };
  }

  function sanitizeGemach(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      id: safeId(src.id),
      person: safeText(src.person, 120),
      direction: src.direction === 'lent' ? 'lent' : 'owed',
      amount: Math.abs(safeNum(src.amount, 0)),
      note: safeText(src.note, 500),
      repayments: Array.isArray(src.repayments) ? src.repayments.map(sanitizeRepayment) : [],
      createdAt: safeText(src.createdAt, 40) || new Date().toISOString(),
    };
  }

  function sanitizeGoal(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      id: safeId(src.id),
      name: safeText(src.name, 120),
      target: Math.abs(safeNum(src.target, 0)),
      saved: Math.max(0, safeNum(src.saved, 0)),
    };
  }

  function sanitizeHoliday(raw, fallback) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const year = Math.round(safeNum(src.year, new Date().getFullYear()));
    return {
      id: safeId(src.id || (fallback && fallback.id)),
      categoryId: knownCategory(src.categoryId || (fallback && fallback.categoryId), 'expense'),
      year: year >= 1970 && year <= 2200 ? year : new Date().getFullYear(),
      planned: Math.max(0, safeNum(src.planned, 0)),
    };
  }

  function sanitizeRecurring(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const day = Math.round(safeNum(src.day, 1));
    return {
      id: safeId(src.id),
      categoryId: knownCategory(src.categoryId, 'expense'),
      amount: Math.abs(safeNum(src.amount, 0)),
      day: Math.min(28, Math.max(1, day || 1)),
      note: safeText(src.note, 500),
    };
  }

  function sanitizeLimits(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).forEach((key) => {
      const catId = knownCategory(key, 'expense');
      const v = Math.max(0, safeNum(raw[key], 0));
      if (v) out[catId] = v;
    });
    return out;
  }

  function normalizeState(parsed) {
    const base = defaultState();
    const src = parsed && typeof parsed === 'object' ? parsed : {};
    const holidays = Array.isArray(src.holidays) ? src.holidays.map((h, i) => sanitizeHoliday(h, base.holidays[i])) : base.holidays;
    return {
      version: 1,
      lang: src.lang === 'ru' ? 'ru' : 'he',
      entries: Array.isArray(src.entries) ? src.entries.map(sanitizeEntry) : [],
      holidays,
      gemachs: Array.isArray(src.gemachs) ? src.gemachs.map(sanitizeGemach) : [],
      goals: Array.isArray(src.goals) ? src.goals.map(sanitizeGoal) : [],
      limits: sanitizeLimits(src.limits),
      recurring: Array.isArray(src.recurring) ? src.recurring.map(sanitizeRecurring) : [],
      maaserRate: Number(src.maaserRate) === 0.2 ? 0.2 : 0.1,
    };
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
      return normalizeState(parsed);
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
    const next = normalizeState(parsed);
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
    normalizeState,
    safeId,
  };
})();
