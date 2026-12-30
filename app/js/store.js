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

  function isValidISODate(s) {
    if (!SAFE_DATE.test(s)) return false;
    const [y, m, d] = s.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
  }

  function normalizeImportedDate(raw) {
    if (raw == null || raw === '') return '';
    const s = String(raw).trim();
    if (isValidISODate(s.slice(0, 10)) && (s.length === 10 || s[10] === 'T' || s[10] === ' ')) {
      return s.slice(0, 10);
    }
    const m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
    if (m) {
      const iso = `${m[3]}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
      return isValidISODate(iso) ? iso : '';
    }
    return '';
  }

  function localTodayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function safeDate(raw) {
    return normalizeImportedDate(raw);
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

  const CLASS_IDS = new Set(['mitzvah', 'essential', 'useful', 'luxury']);

  function sanitizeClassification(raw) {
    const s = String(raw || '');
    return CLASS_IDS.has(s) ? s : '';
  }

  function sanitizeEntry(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const type = src.type === 'income' ? 'income' : 'expense';
    const date = safeDate(src.date) || safeText(src.date, 32);
    if (!date) return null;
    const classification = type === 'expense' ? sanitizeClassification(src.classification) : '';
    return {
      id: safeId(src.id),
      type,
      categoryId: knownCategory(src.categoryId, type),
      amount: Math.max(0, Math.abs(safeNum(src.amount, 0))),
      date,
      note: safeText(src.note, 500),
      classification: classification || undefined,
      recurringId: src.recurringId ? safeId(src.recurringId) : undefined,
      createdAt: safeText(src.createdAt, 40) || new Date().toISOString(),
    };
  }

  function sanitizeDebt(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const kind = String(src.kind || 'loan');
    const allowed = new Set(['loan', 'overdue', 'other']);
    const urgency = Math.round(safeNum(src.urgency, 3));
    return {
      id: safeId(src.id),
      kind: allowed.has(kind) ? kind : 'loan',
      name: safeText(src.name, 160),
      original: Math.max(0, safeNum(src.original, 0)),
      balance: Math.max(0, safeNum(src.balance, safeNum(src.original, 0))),
      monthly: Math.max(0, safeNum(src.monthly, 0)),
      remainingPayments: Math.max(0, Math.round(safeNum(src.remainingPayments, 0))),
      dueDate: safeText(src.dueDate, 32),
      urgency: urgency >= 1 && urgency <= 4 ? urgency : 3,
      note: safeText(src.note, 500),
    };
  }

  function sanitizeAsset(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      id: safeId(src.id),
      name: safeText(src.name, 160),
      value: Math.max(0, safeNum(src.value, 0)),
      exitPoint: safeText(src.exitPoint, 120),
      note: safeText(src.note, 500),
    };
  }

  function sanitizeReceivable(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      id: safeId(src.id),
      name: safeText(src.name, 160),
      amount: Math.max(0, safeNum(src.amount, 0)),
      dueDate: safeText(src.dueDate, 32),
      note: safeText(src.note, 500),
    };
  }

  function sanitizePlans(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).forEach((key) => {
      const catId = knownCategory(key, 'expense');
      const src = raw[key] && typeof raw[key] === 'object' ? raw[key] : { amount: raw[key] };
      const amount = Math.max(0, safeNum(src.amount, 0));
      if (!amount) return;
      const freq = src.frequency === 'yearly' ? 'yearly' : 'monthly';
      out[catId] = { amount, frequency: freq };
    });
    return out;
  }

  function sanitizeFunds(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      yearlyMonthly: Math.max(0, safeNum(src.yearlyMonthly, 0)),
      multiYearMonthly: Math.max(0, safeNum(src.multiYearMonthly, 0)),
    };
  }

  function sanitizeRepayment(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      id: safeId(src.id),
      amount: Math.abs(safeNum(src.amount, 0)),
      date: safeDate(src.date) || localTodayISO(),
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
      version: 2,
      lang: src.lang === 'ru' ? 'ru' : 'he',
      entries: Array.isArray(src.entries) ? src.entries.map(sanitizeEntry).filter(Boolean) : [],
      holidays,
      gemachs: Array.isArray(src.gemachs) ? src.gemachs.map(sanitizeGemach) : [],
      goals: Array.isArray(src.goals) ? src.goals.map(sanitizeGoal) : [],
      limits: sanitizeLimits(src.limits),
      recurring: Array.isArray(src.recurring) ? src.recurring.map(sanitizeRecurring) : [],
      maaserRate: Number(src.maaserRate) === 0.2 ? 0.2 : 0.1,
      plans: sanitizePlans(src.plans),
      funds: sanitizeFunds(src.funds),
      debts: Array.isArray(src.debts) ? src.debts.map(sanitizeDebt) : [],
      assets: Array.isArray(src.assets) ? src.assets.map(sanitizeAsset) : [],
      receivables: Array.isArray(src.receivables) ? src.receivables.map(sanitizeReceivable) : [],
      mortgageBalance: Math.max(0, safeNum(src.mortgageBalance, 0)),
    };
  }

  function defaultState() {
    return {
      version: 2,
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
      plans: {},
      funds: { yearlyMonthly: 0, multiYearMonthly: 0 },
      debts: [],
      assets: [],
      receivables: [],
      mortgageBalance: 0,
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
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      console.warn('Failed to save state', e);
      return false;
    }
  }

  function monthKey(dateStr) {
    const s = String(dateStr || '');
    return /^\d{4}-\d{2}/.test(s) ? s.slice(0, 7) : '';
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

  function yearKey(dateStr) {
    const s = String(dateStr || '');
    return /^\d{4}/.test(s) ? s.slice(0, 4) : '';
  }

  function entriesForYear(state, year) {
    const y = String(year);
    return state.entries.filter((e) => yearKey(e.date) === y);
  }

  function isTransfer(e) {
    return window.isTransferCategory && window.isTransferCategory(e.categoryId);
  }

  function isDebtExpense(e) {
    if (e.type !== 'expense') return false;
    return window.isDebtCategory && window.isDebtCategory(e.categoryId);
  }

  function catFrequency(categoryId) {
    const c = window.catById && window.catById(categoryId);
    return c && c.frequency === 'yearly' ? 'yearly' : 'monthly';
  }

  function sumFiltered(entries, type, opts) {
    const includeDebt = !opts || opts.includeDebt !== false;
    const includeTransfers = opts && opts.includeTransfers === true;
    return entries
      .filter((e) => e.type === type)
      .filter((e) => includeTransfers || !isTransfer(e))
      .filter((e) => includeDebt || !isDebtExpense(e))
      .reduce((s, e) => s + Number(e.amount || 0), 0);
  }

  function mesilaBalances(state, ym, year) {
    const monthEntries = entriesForMonth(state, ym);
    const yearEntriesList = entriesForYear(state, year);
    const monthlyIncome = sumFiltered(monthEntries, 'income', { includeDebt: true, includeTransfers: false });
    const monthlyExpenseAll = sumFiltered(monthEntries, 'expense', { includeDebt: true, includeTransfers: false });
    const monthlyExpenseNoDebt = sumFiltered(monthEntries, 'expense', { includeDebt: false, includeTransfers: false });
    const monthlyDebt = monthlyExpenseAll - monthlyExpenseNoDebt;
    const monthlyBalance = monthlyIncome - monthlyExpenseAll;
    const monthlyBalanceNoDebt = monthlyIncome - monthlyExpenseNoDebt;

    const yearlyCats = (id) => catFrequency(id) === 'yearly';
    const yearlyIncome = yearEntriesList
      .filter((e) => e.type === 'income' && yearlyCats(e.categoryId) && !isTransfer(e))
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    const yearlyExpense = yearEntriesList
      .filter((e) => e.type === 'expense' && yearlyCats(e.categoryId) && !isTransfer(e))
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    const yearlyBalance = yearlyIncome - yearlyExpense;

    const weightedYear = monthlyBalance * 12 + yearlyBalance;
    const weightedMonth = weightedYear / 12;
    const weightedYearNoDebt = monthlyBalanceNoDebt * 12 + yearlyBalance;
    const weightedMonthNoDebt = weightedYearNoDebt / 12;

    const funds = sanitizeFunds(state.funds);
    const debtMonthly = (state.debts || []).reduce((s, d) => s + Number(d.monthly || 0), 0);
    const debtTotal = (state.debts || []).reduce((s, d) => s + Number(d.balance || 0), 0);
    const assetsTotal = (state.assets || []).reduce((s, a) => s + Number(a.value || 0), 0)
      + (state.receivables || []).reduce((s, r) => s + Number(r.amount || 0), 0);
    const liabilitiesTotal = debtTotal + Math.max(0, Number(state.mortgageBalance || 0));

    return {
      monthlyIncome,
      monthlyExpenseAll,
      monthlyExpenseNoDebt,
      monthlyDebt,
      monthlyBalance,
      monthlyBalanceNoDebt,
      yearlyIncome,
      yearlyExpense,
      yearlyBalance,
      weightedYear,
      weightedMonth,
      weightedYearNoDebt,
      weightedMonthNoDebt,
      funds,
      debtMonthly,
      debtTotal,
      assetsTotal,
      liabilitiesTotal,
      netWorth: assetsTotal - liabilitiesTotal,
    };
  }

  function classificationSummary(state, ym) {
    const map = { mitzvah: 0, essential: 0, useful: 0, luxury: 0, unset: 0 };
    entriesForMonth(state, ym)
      .filter((e) => e.type === 'expense' && !isTransfer(e))
      .forEach((e) => {
        const key = CLASS_IDS.has(e.classification) ? e.classification : 'unset';
        map[key] += Number(e.amount || 0);
      });
    return map;
  }

  function plannedVsActual(state, ym, year) {
    const plans = state.plans || {};
    const rows = [];
    Object.keys(plans).forEach((catId) => {
      const plan = plans[catId];
      if (!plan || !plan.amount) return;
      const freq = plan.frequency === 'yearly' ? 'yearly' : 'monthly';
      let actual = 0;
      if (freq === 'monthly') actual = categorySpend(state, catId, ym);
      else {
        actual = entriesForYear(state, year)
          .filter((e) => e.type === 'expense' && e.categoryId === catId)
          .reduce((s, e) => s + Number(e.amount || 0), 0);
      }
      rows.push({
        categoryId: catId,
        frequency: freq,
        planned: Number(plan.amount),
        actual,
        remaining: Number(plan.amount) - actual,
      });
    });
    return rows.sort((a, b) => a.categoryId.localeCompare(b.categoryId));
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

  function isBackupShape(parsed) {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    if (!Array.isArray(parsed.entries)) return false;
    if (parsed.version != null) {
      const v = Number(parsed.version);
      if (!(v === 1 || v === 2)) return false;
    }
    const optionalArrays = ['holidays', 'gemachs', 'goals', 'recurring', 'debts', 'assets', 'receivables'];
    for (const key of optionalArrays) {
      if (parsed[key] != null && !Array.isArray(parsed[key])) return false;
    }
    if (parsed.limits != null && (typeof parsed.limits !== 'object' || Array.isArray(parsed.limits))) return false;
    if (parsed.plans != null && (typeof parsed.plans !== 'object' || Array.isArray(parsed.plans))) return false;
    if (parsed.funds != null && (typeof parsed.funds !== 'object' || Array.isArray(parsed.funds))) return false;
    return true;
  }

  function parseBackup(jsonText) {
    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (e) {
      const err = new Error('Invalid backup');
      err.code = 'INVALID_BACKUP';
      throw err;
    }
    if (!isBackupShape(parsed)) {
      const err = new Error('Invalid backup');
      err.code = 'INVALID_BACKUP';
      throw err;
    }
    return normalizeState(parsed);
  }

  function importBackup(jsonText) {
    const next = parseBackup(jsonText);
    save(next);
    return next;
  }

  function entryFingerprint(e) {
    return [
      String(e.date || ''),
      e.type === 'income' ? 'income' : 'expense',
      String(e.categoryId || ''),
      Number(e.amount || 0).toFixed(2),
      String(e.note || '').trim(),
    ].join('|');
  }

  function splitDuplicateEntries(existing, incoming) {
    const seen = new Set((existing || []).map(entryFingerprint));
    const fresh = [];
    const duplicates = [];
    for (const row of incoming || []) {
      const key = entryFingerprint(row);
      if (seen.has(key)) duplicates.push(row);
      else {
        fresh.push(row);
        seen.add(key);
      }
    }
    return { fresh, duplicates };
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
      const date = normalizeImportedDate(row.date || row.תאריך || row.Date || '');
      const typeRaw = String(row.type || row.סוג || row.Type || '').toLowerCase();
      let type = 'expense';
      if (typeRaw.includes('inc') || typeRaw.includes('הכנס') || typeRaw.includes('доход')) type = 'income';
      if (typeRaw.includes('exp') || typeRaw.includes('הוצ') || typeRaw.includes('расход')) type = 'expense';
      const catName = row.categoryId || row.category || row.קטגוריה || row.Category || '';
      const amount = Number(String(row.amount || row.סכום || row.Amount || '0').replace(/,/g, ''));
      const note = row.note || row.תיאור || row.description || row.Description || '';
      if (!date || !(amount > 0) || Number.isNaN(amount)) continue;
      const cat = matchCat(catName, type) || (type === 'income' ? cats.find((c) => c.id === 'inc-other') : cats.find((c) => c.id === 'exp-other'));
      const classRaw = row.classification || row.סיווג || row.Class || '';
      let classification = '';
      const cl = String(classRaw).toLowerCase();
      if (cl.includes('מצו') || cl.includes('mitzv') || cl.includes('мицв')) classification = 'mitzvah';
      else if (cl.includes('חיונ') || cl.includes('essent') || cl.includes('необходим')) classification = 'essential';
      else if (cl.includes('מועי') || cl.includes('useful') || cl.includes('полезн')) classification = 'useful';
      else if (cl.includes('מותר') || cl.includes('lux') || cl.includes('роскош')) classification = 'luxury';
      out.push({
        id: uid(),
        type,
        categoryId: cat.id,
        amount: Math.abs(amount),
        date,
        note: String(note || ''),
        classification: type === 'expense' ? classification || undefined : undefined,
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
    yearKey,
    entriesForMonth,
    entriesForYear,
    sumByType,
    categorySpend,
    mesilaBalances,
    classificationSummary,
    plannedVsActual,
    maaserSummary,
    exportBackup,
    importBackup,
    parseBackup,
    parseImportRows,
    normalizeState,
    isBackupShape,
    splitDuplicateEntries,
    normalizeImportedDate,
    safeId,
  };
})();
