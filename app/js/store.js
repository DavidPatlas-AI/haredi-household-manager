(function () {
  const STORAGE_KEY = 'haredi-budget-v1';
  const memoryStore = Object.create(null);
  let memoryOnly = false;
  const MAX_AMOUNT = 1e9;

  function uid() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function storageAvailable() {
    if (memoryOnly) return false;
    try {
      const probe = '__haredi_ls_probe__';
      localStorage.setItem(probe, '1');
      localStorage.removeItem(probe);
      return true;
    } catch (e) {
      memoryOnly = true;
      return false;
    }
  }

  function lsGet(key) {
    if (!storageAvailable()) return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
    try {
      return localStorage.getItem(key);
    } catch (e) {
      memoryOnly = true;
      return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
    }
  }

  function lsSet(key, value) {
    memoryStore[key] = String(value);
    if (!storageAvailable()) return false;
    try {
      localStorage.setItem(key, String(value));
      return true;
    } catch (e) {
      memoryOnly = true;
      return false;
    }
  }

  function lsRemove(key) {
    delete memoryStore[key];
    if (!storageAvailable()) return;
    try {
      localStorage.removeItem(key);
    } catch (e) {
      memoryOnly = true;
    }
  }

  function isMemoryOnly() {
    return memoryOnly || !storageAvailable();
  }

  function normalizeDigits(raw) {
    return String(raw == null ? '' : raw)
      .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
      .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0));
  }

  function parseMoney(raw) {
    let text = normalizeDigits(raw).trim().replace(/[₪$€£\s\u00A0\u202F]/g, '');
    if (!text) return null;
    const wrapped = /^\(.*\)$/.test(text);
    const negative = wrapped || text.startsWith('-') || text.endsWith('-') || text.startsWith('−');
    text = text.replace(/[()]/g, '').replace(/^[-−]/, '').replace(/[-−]$/, '');
    // A leading '.' or ',' is a decimal point ('.005' -> 0.005).
    if (text.startsWith('.') || text.startsWith(',')) text = '0' + text;
    const lastComma = text.lastIndexOf(',');
    const lastDot = text.lastIndexOf('.');
    if (lastComma >= 0 && lastDot >= 0) {
      text = lastComma > lastDot ? text.replace(/\./g, '').replace(',', '.') : text.replace(/,/g, '');
    } else if (lastComma >= 0) {
      const frac = text.length - lastComma - 1;
      if (/^0,/.test(text) || frac === 1 || frac === 2) text = text.replace(/\./g, '').replace(',', '.');
      else text = text.replace(/,/g, '');
    } else if (lastDot >= 0) {
      const frac = text.length - lastDot - 1;
      // Leading 0.xxx is always a decimal, even with 3+ fraction digits.
      if (!/^0\./.test(text) && (frac === 0 || frac > 2)) text = text.replace(/\./g, '');
    }
    if (!/^\d+(\.\d+)?$/.test(text)) return null;
    const n = Number(text);
    if (!Number.isFinite(n) || n === 0) return null;
    return negative ? -n : n;
  }

  function clampAmount(n) {
    if (!Number.isFinite(n)) return 0;
    const abs = Math.abs(n);
    // Reject sub-agora amounts before rounding so 0.005–0.009 never become 0.01.
    if (abs < 0.01) return 0;
    const rounded = Math.round(abs * 100) / 100;
    if (rounded < 0.01) return 0;
    return Math.min(MAX_AMOUNT, rounded);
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
    const createdAt = safeText(src.createdAt, 40) || new Date().toISOString();
    const row = {
      id: safeId(src.id),
      type,
      categoryId: knownCategory(src.categoryId, type),
      amount: clampAmount(safeNum(src.amount, 0)),
      date,
      note: safeText(src.note, 500),
      classification: classification || undefined,
      payMethod: sanitizePayMethod(src.payMethod) || undefined,
      recurringId: src.recurringId ? safeId(src.recurringId) : undefined,
      createdAt,
      updatedAt: safeText(src.updatedAt, 40) || createdAt,
    };
    if (src.memberId) row.memberId = safeId(src.memberId);
    if (src.memberName) row.memberName = safeText(src.memberName, 80);
    if (src.deleted) {
      row.deleted = true;
      row.deletedAt = safeText(src.deletedAt, 40) || row.updatedAt;
    }
    if (src.undeletedAt) row.undeletedAt = safeText(src.undeletedAt, 40);
    return row;
  }

  function liveMembers(state) {
    return (state && state.members ? state.members : []).filter((m) => m && !m.deleted);
  }

  function stampOf(row) {
    return String((row && (row.updatedAt || row.deletedAt || row.createdAt)) || '');
  }

  function liveEntries(state) {
    return (state.entries || []).filter((e) => e && !e.deleted);
  }

  function sanitizeDebt(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const kindRaw = String(src.kind || 'bank');
    const kind = kindRaw === 'loan' ? 'bank' : kindRaw;
    const allowed = new Set(['gemach', 'bank', 'credit', 'overdue', 'other', 'rent', 'electric', 'tuition', 'store', 'checks', 'installments']);
    const urgency = Math.round(safeNum(src.urgency, 3));
    return {
      id: safeId(src.id),
      kind: allowed.has(kind) ? kind : 'bank',
      updatedAt: safeText(src.updatedAt, 40) || '',
      name: safeText(src.name, 160),
      original: Math.max(0, safeNum(src.original, 0)),
      balance: Math.max(0, safeNum(src.balance, safeNum(src.original, 0))),
      monthly: Math.max(0, safeNum(src.monthly, 0)),
      remainingPayments: Math.max(0, Math.round(safeNum(src.remainingPayments, 0))),
      dueDate: safeText(src.dueDate, 32),
      urgency: urgency >= 1 && urgency <= 4 ? urgency : 3,
      note: safeText(src.note, 500),
      deleted: !!src.deleted,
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
      updatedAt: safeText(src.updatedAt, 40) || '',
      deleted: !!src.deleted,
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
      updatedAt: safeText(src.updatedAt, 40) || '',
      deleted: !!src.deleted,
    };
  }

  function sanitizePlans(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    Object.keys(raw).forEach((key) => {
      const catId = knownCategory(key, 'expense');
      const src = raw[key] && typeof raw[key] === 'object' ? raw[key] : { amount: raw[key] };
      const amount = Math.max(0, safeNum(src.amount, 0));
      const freq = src.frequency === 'yearly' ? 'yearly' : 'monthly';
      if (!amount && !src.deleted) return;
      out[catId] = { amount, frequency: freq, estimate: src.estimate === true, updatedAt: safeText(src.updatedAt, 40) || '', deleted: !!src.deleted };
    });
    return out;
  }

  function sanitizeFunds(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      yearlyMonthly: Math.max(0, safeNum(src.yearlyMonthly, 0)),
      multiYearMonthly: Math.max(0, safeNum(src.multiYearMonthly, 0)),
      reserveMonthly: Math.max(0, safeNum(src.reserveMonthly, 0)),
      yearlySetAside: Math.max(0, safeNum(src.yearlySetAside, 0)),
      yearlyDepositMonth: /^\d{4}-\d{2}$/.test(String(src.yearlyDepositMonth || '')) ? String(src.yearlyDepositMonth) : '',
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
      updatedAt: safeText(src.updatedAt, 40) || safeText(src.createdAt, 40) || '',
      deleted: !!src.deleted,
    };
  }

  function sanitizeGoal(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      id: safeId(src.id),
      name: safeText(src.name, 120),
      target: Math.abs(safeNum(src.target, 0)),
      saved: Math.max(0, safeNum(src.saved, 0)),
      targetDate: safeDate(src.targetDate) || '',
      monthly: Math.max(0, safeNum(src.monthly, 0)),
      updatedAt: safeText(src.updatedAt, 40) || '',
      deleted: !!src.deleted,
    };
  }

  function sanitizeHoliday(raw, fallback) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const year = Math.round(safeNum(src.year, new Date().getFullYear()));
    return {
      id: safeId(src.id || (fallback && fallback.id)),
      categoryId: knownCategory(src.categoryId || (fallback && fallback.categoryId), 'expense'),
      year: (year >= 1970 && year <= 2200) || (year >= 5700 && year <= 5900) ? year : new Date().getFullYear(),
      planned: Math.max(0, safeNum(src.planned, 0)),
      updatedAt: safeText(src.updatedAt, 40) || '',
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
      updatedAt: safeText(src.updatedAt, 40) || '',
      deleted: !!src.deleted,
      userDeleted: !!src.userDeleted,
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
    const holidays = ensureHolidayPresets(Array.isArray(src.holidays) ? src.holidays.map((h, i) => sanitizeHoliday(h, base.holidays[i])) : base.holidays);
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
      lastCategory: sanitizeLastCategory(src.lastCategory),
      settingsUpdatedAt: safeText(src.settingsUpdatedAt, 40),
      limitsUpdatedAt: safeText(src.limitsUpdatedAt, 40),
      fundsUpdatedAt: safeText(src.fundsUpdatedAt, 40),
      mortgageUpdatedAt: safeText(src.mortgageUpdatedAt, 40),
      maaserUpdatedAt: safeText(src.maaserUpdatedAt, 40),
      pocketUpdatedAt: safeText(src.pocketUpdatedAt, 40),
      members: Array.isArray(src.members) ? src.members.map(sanitizeMember).filter(Boolean) : [],
      activity: Array.isArray(src.activity) ? src.activity.map(sanitizeActivity).filter(Boolean).slice(-80) : [],
      checkIn: sanitizeCheckIn(src.checkIn),
      pocketMoney: src.pocketMoney === true,
      setup: sanitizeSetup(src.setup),
      wishes: Array.isArray(src.wishes) ? src.wishes.map(sanitizeWish).filter(Boolean) : [],
      documents: sanitizeDocuments(src.documents),
      meetings: sanitizeMeetings(src.meetings),
      classMemory: sanitizeClassMemory(src.classMemory),
      splitRef: sanitizeSplit(src.splitRef),
      currency: src.currency === 'USD' ? 'USD' : 'ILS',
      currencyUpdatedAt: safeText(src.currencyUpdatedAt, 40),
      usdRate: Math.max(0, safeNum(src.usdRate, 0)),
      usdRateUpdatedAt: safeText(src.usdRateUpdatedAt, 40),
      docsUpdatedAt: safeText(src.docsUpdatedAt, 40),
      splitUpdatedAt: safeText(src.splitUpdatedAt, 40),
      classUpdatedAt: safeText(src.classUpdatedAt, 40),
      mesilaForms: sanitizeMesilaForms(src.mesilaForms),
      mesilaFormsUpdatedAt: safeText(src.mesilaFormsUpdatedAt, 40),
    };
  }

  function sanitizeMesilaForms(raw) {
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const out = {};
    Object.keys(src).forEach((key) => {
      const id = safeText(key, 80);
      if (!id) return;
      out[id] = safeText(src[key], id === 'track:notes' ? 4000 : 32);
    });
    return out;
  }

  function sanitizePayMethod(raw) {
    const s = String(raw || '');
    return s === 'cash' || s === 'bank' || s === 'credit' ? s : '';
  }

  function sanitizeWish(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const id = safeId(src.id);
    if (!id) return null;
    return {
      id,
      name: safeText(src.name, 120),
      amount: Math.max(0, safeNum(src.amount, 0)),
      kind: src.kind === 'need' ? 'need' : 'want',
      createdAt: safeText(src.createdAt, 40) || new Date().toISOString(),
      updatedAt: safeText(src.updatedAt, 40) || '',
      deleted: !!src.deleted,
      decided: src.decided === 'goal' || src.decided === 'drop' ? src.decided : '',
    };
  }

  function sanitizeDocuments(raw) {
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const out = {};
    Object.keys(src).forEach((key) => {
      const id = safeText(key, 40);
      if (id) out[id] = src[key] === true;
    });
    return out;
  }

  function sanitizeMeetings(raw) {
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const out = {};
    Object.keys(src).forEach((ym) => {
      if (!/^\d{4}-\d{2}$/.test(ym)) return;
      const row = src[ym] && typeof src[ym] === 'object' ? src[ym] : {};
      out[ym] = {
        step: Math.min(5, Math.max(0, Math.round(safeNum(row.step, 0)))),
        conclusion: safeText(row.conclusion, 400),
        husband: row.husband === true,
        wife: row.wife === true,
        updatedAt: safeText(row.updatedAt, 40),
      };
    });
    return out;
  }

  function sanitizeClassMemory(raw) {
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const out = {};
    Object.keys(src).forEach((key) => {
      const cls = sanitizeClassification(src[key]);
      if (cls) out[knownCategory(key, 'expense')] = cls;
    });
    return out;
  }

  function sanitizeSplit(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const keys = ['food', 'housing', 'education', 'other'];
    const out = {};
    keys.forEach((key) => {
      const n = Math.max(0, Math.min(100, safeNum(src[key], 0)));
      if (n) out[key] = n;
    });
    return out;
  }

  function ensureHolidayPresets(holidays) {
    const rows = Array.isArray(holidays) ? holidays.slice() : [];
    const have = new Set(rows.map((row) => row && row.id));
    const year = new Date().getFullYear();
    (window.HOLIDAY_PRESETS || []).forEach((preset) => {
      if (have.has(preset.id)) return;
      rows.push({ id: preset.id, categoryId: preset.categoryId, year, planned: 0, updatedAt: '' });
    });
    return rows;
  }

  function isUnsafeKey(key) {
    return key === '__proto__' || key === 'prototype' || key === 'constructor';
  }

  function sanitizeAnswerValue(value) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const nested = {};
      Object.keys(value).forEach((child) => {
        if (isUnsafeKey(child)) return;
        nested[child] = value[child];
      });
      return nested;
    }
    return value;
  }

  function sanitizeAnswers(raw) {
    const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const out = {};
    Object.keys(src).forEach((key) => {
      if (isUnsafeKey(key)) return;
      out[key] = sanitizeAnswerValue(src[key]);
    });
    return out;
  }

  function sanitizeSetup(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const confirmed = src.confirmed && typeof src.confirmed === 'object' ? src.confirmed : {};
    return {
      updatedAt: safeText(src.updatedAt, 40),
      generated: src.generated === true,
      answers: sanitizeAnswers(src.answers),
      answersAt: src.answersAt && typeof src.answersAt === 'object' ? src.answersAt : {},
      confirmed,
      lastQuestionOn: safeText(src.lastQuestionOn, 12),
      questionDoneOn: safeText(src.questionDoneOn, 12),
      billsMonth: safeText(src.billsMonth, 7),
      keptExisting: src.keptExisting === true,
    };
  }

  function sanitizeLastCategory(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const out = {};
    if (src.expense) out.expense = knownCategory(src.expense, 'expense');
    if (src.income) out.income = knownCategory(src.income, 'income');
    return out;
  }

  function sanitizeMember(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const id = safeId(src.id);
    if (!id) return null;
    const role = src.role === 'husband' || src.role === 'wife' || src.role === 'other' ? src.role : 'other';
    return {
      id,
      name: safeText(src.name, 80),
      role,
      updatedAt: safeText(src.updatedAt, 40) || '',
      deleted: !!src.deleted,
    };
  }

  function sanitizeActivity(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const id = safeId(src.id);
    if (!id) return null;
    return {
      id,
      at: safeText(src.at, 40) || new Date().toISOString(),
      memberId: src.memberId ? safeId(src.memberId) : '',
      memberName: safeText(src.memberName, 80),
      kind: safeText(src.kind, 40),
      text: safeText(src.text, 240),
    };
  }

  function sanitizeCheckIn(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      month: safeText(src.month, 7),
      note: safeText(src.note, 400),
      updatedAt: safeText(src.updatedAt, 40),
      by: safeText(src.by, 80),
    };
  }

  function preferredLang() {
    const list = (typeof navigator !== 'undefined' && (navigator.languages || [navigator.language])) || [];
    return list.some((lang) => String(lang || '').toLowerCase().startsWith('ru')) ? 'ru' : 'he';
  }

  function defaultState() {
    return {
      version: 2,
      lang: preferredLang(),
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
      lastCategory: {},
      settingsUpdatedAt: '',
      limitsUpdatedAt: '',
      fundsUpdatedAt: '',
      mortgageUpdatedAt: '',
      maaserUpdatedAt: '',
      pocketUpdatedAt: '',
      members: [],
      activity: [],
      checkIn: { month: '', note: '', updatedAt: '', by: '' },
      pocketMoney: false,
      setup: sanitizeSetup(null),
      wishes: [],
      documents: {},
      meetings: {},
      classMemory: {},
      splitRef: {},
      currency: 'ILS',
      currencyUpdatedAt: '',
      usdRate: 0,
      usdRateUpdatedAt: '',
      docsUpdatedAt: '',
      splitUpdatedAt: '',
      classUpdatedAt: '',
      mesilaForms: {},
      mesilaFormsUpdatedAt: '',
    };
  }

  function load() {
    try {
      const raw = lsGet(STORAGE_KEY);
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
      const ok = lsSet(STORAGE_KEY, JSON.stringify(state));
      if (!ok) console.warn('Failed to save state: storage unavailable');
      return ok;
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
    return liveEntries(state).filter((e) => monthKey(e.date) === ym);
  }

  function sumByType(entries, type) {
    return entries.filter((e) => e.type === type).reduce((s, e) => s + Number(e.amount || 0), 0);
  }

  function categorySpend(state, categoryId, ym) {
    return liveEntries(state)
      .filter((e) => e.type === 'expense' && e.categoryId === categoryId && monthKey(e.date) === ym)
      .reduce((s, e) => s + Number(e.amount || 0), 0);
  }

  function yearKey(dateStr) {
    const s = String(dateStr || '');
    return /^\d{4}/.test(s) ? s.slice(0, 4) : '';
  }

  function entriesForYear(state, year) {
    const y = String(year);
    return liveEntries(state).filter((e) => yearKey(e.date) === y);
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
    const cashIncome = sumFiltered(monthEntries, 'income', { includeDebt: true, includeTransfers: false });
    const cashExpenseAll = sumFiltered(monthEntries, 'expense', { includeDebt: true, includeTransfers: false });
    const cashBalance = cashIncome - cashExpenseAll;

    const monthlyOnly = monthEntries.filter((e) => catFrequency(e.categoryId) !== 'yearly');
    const monthlyIncome = sumFiltered(monthlyOnly, 'income', { includeDebt: true, includeTransfers: false });
    const monthlyExpenseAll = sumFiltered(monthlyOnly, 'expense', { includeDebt: true, includeTransfers: false });
    const monthlyExpenseNoDebt = sumFiltered(monthlyOnly, 'expense', { includeDebt: false, includeTransfers: false });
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
    const debtMonthly = (state.debts || []).filter((d) => !d.deleted).reduce((s, d) => s + Number(d.monthly || 0), 0);
    const debtTotal = (state.debts || []).filter((d) => !d.deleted).reduce((s, d) => s + Number(d.balance || 0), 0);
    const gemach = gemachTotals(state);
    const assetsTotal = (state.assets || []).filter((a) => !a.deleted).reduce((s, a) => s + Number(a.value || 0), 0)
      + (state.receivables || []).filter((r) => !r.deleted).reduce((s, r) => s + Number(r.amount || 0), 0)
      + gemach.lent;
    const liabilitiesTotal = debtTotal + Math.max(0, Number(state.mortgageBalance || 0)) + gemach.owed;

    return {
      cashIncome,
      cashExpenseAll,
      cashBalance,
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

  function classificationSummary(state, ym, memberId) {
    const map = { mitzvah: 0, essential: 0, useful: 0, luxury: 0, unset: 0 };
    entriesForMonth(state, ym)
      .filter((e) => e.type === 'expense' && !isTransfer(e))
      .filter((e) => !memberId || e.memberId === memberId)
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
      if (!plan || !plan.amount || plan.deleted) return;
      const cat = (window.BUDGET_CATEGORIES || []).find((c) => c.id === catId);
      const income = !!(cat && cat.type === 'income');
      const freq = plan.frequency === 'yearly' ? 'yearly' : 'monthly';
      let actual = 0;
      if (income) {
        const rows = freq === 'monthly' ? entriesForMonth(state, ym) : entriesForYear(state, year);
        actual = rows
          .filter((e) => e.type === 'income' && e.categoryId === catId)
          .reduce((s, e) => s + Number(e.amount || 0), 0);
      } else if (freq === 'monthly') actual = categorySpend(state, catId, ym);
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
    let entries = liveEntries(state);
    if (mode === 'month') {
      entries = entries.filter((e) => monthKey(e.date) === ymOrYear);
    } else {
      entries = entries.filter((e) => String(e.date).startsWith(String(ymOrYear)));
    }
    const income = sumFiltered(entries, 'income', { includeDebt: true, includeTransfers: false });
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
    const optionalArrays = ['holidays', 'gemachs', 'goals', 'recurring', 'debts', 'assets', 'receivables', 'wishes'];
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
    const live = (existing || []).filter((e) => e && !e.deleted);
    const byBase = new Map();
    live.forEach((entry) => {
      const key = entryFingerprint(entry);
      if (!byBase.has(key)) byBase.set(key, []);
      byBase.get(key).push(entry);
    });
    const fresh = [];
    const duplicates = [];
    const upgrades = [];
    const upgraded = new Set();
    for (const row of incoming || []) {
      const matches = byBase.get(entryFingerprint(row)) || [];
      const sameClass = matches.find((entry) => String(entry.classification || '') === String(row.classification || ''));
      if (sameClass || (!row.classification && matches.length)) {
        duplicates.push(row);
        continue;
      }
      const blank = matches.find((entry) => !entry.classification && row.classification && !upgraded.has(entry.id));
      if (blank) {
        upgrades.push({ id: blank.id, classification: row.classification });
        upgraded.add(blank.id);
        continue;
      }
      fresh.push(row);
    }
    return { fresh, duplicates, upgrades };
  }

  function matchImportCategory(name, type) {
    const cats = window.BUDGET_CATEGORIES || [];
    const n = String(name || '').trim().toLowerCase();
    if (!n) return null;
    let found = cats.find((c) => c.he.toLowerCase() === n || c.ru.toLowerCase() === n || c.id === n);
    if (!found) found = cats.find((c) => c.he.toLowerCase().includes(n) || c.ru.toLowerCase().includes(n));
    if (!found && type) found = cats.find((c) => c.type === type && (c.he.includes(name) || c.ru.includes(name)));
    return found;
  }

  function classifyImportType(typeRaw, note, signedAmount) {
    const raw = normalizeDigits(typeRaw || '').toLowerCase();
    const noteText = normalizeDigits(note || '').toLowerCase();
    if (/inc|הכנס|доход|זיכוי|credit|משכורת|salary|зп|зарплат/.test(raw)) return 'income';
    if (/exp|הוצ|расход|חובה|debit/.test(raw)) return 'expense';
    if (signedAmount != null && signedAmount < 0) return 'expense';
    if (/זיכוי|משכורת|salary|credit|зп|зарплат/.test(noteText)) return 'income';
    return 'expense';
  }

  function parseImportRows(rows) {
    const cats = window.BUDGET_CATEGORIES || [];
    const out = [];
    let skipped = 0;
    for (const row of rows || []) {
      if (!row || typeof row !== 'object') {
        skipped += 1;
        continue;
      }
      const keys = Object.keys(row);
      const lower = {};
      keys.forEach((k) => {
        lower[String(k).trim().toLowerCase()] = row[k];
      });
      const pick = (...names) => {
        for (const name of names) {
          if (row[name] != null && String(row[name]).trim() !== '') return row[name];
          const hit = lower[String(name).toLowerCase()];
          if (hit != null && String(hit).trim() !== '') return hit;
        }
        return '';
      };
      const date = normalizeImportedDate(pick('date', 'תאריך', 'Date', 'дата'));
      const note = String(pick('note', 'תיאור', 'description', 'Description', 'פרטים', 'merchant', 'בית עסק') || '');
      const debit = parseMoney(pick('debit', 'חובה', 'Debit'));
      const credit = parseMoney(pick('credit', 'זכות', 'Credit'));
      let signed = null;
      let type = 'expense';
      if (credit != null && Math.abs(credit) > 0) {
        signed = Math.abs(credit);
        type = 'income';
      } else if (debit != null && Math.abs(debit) > 0) {
        signed = -Math.abs(debit);
        type = 'expense';
      } else {
        signed = parseMoney(pick('amount', 'סכום', 'Amount', 'сумма'));
        type = classifyImportType(pick('type', 'סוג', 'Type'), note, signed);
      }
      const amount = clampAmount(signed == null ? 0 : Math.abs(signed));
      if (!date || !(amount > 0)) {
        skipped += 1;
        continue;
      }
      const catName = pick('categoryId', 'category', 'קטגוריה', 'Category');
      const cat = matchImportCategory(catName, type)
        || (type === 'income' ? cats.find((c) => c.id === 'inc-other') : cats.find((c) => c.id === 'exp-other'));
      if (!cat) {
        skipped += 1;
        continue;
      }
      const classRaw = String(pick('classification', 'סיווג', 'Class') || '').toLowerCase();
      let classification = '';
      if (/מצו|mitzv|мицв/.test(classRaw)) classification = 'mitzvah';
      else if (/חיונ|essent|необходим/.test(classRaw)) classification = 'essential';
      else if (/מועי|useful|полезн/.test(classRaw)) classification = 'useful';
      else if (/מותר|lux|роскош/.test(classRaw)) classification = 'luxury';
      out.push({
        id: uid(),
        type,
        categoryId: cat.id,
        amount,
        date,
        note,
        classification: type === 'expense' ? classification || undefined : undefined,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }
    out.skipped = skipped;
    return out;
  }

  function csvDelimiter(line) {
    const text = String(line || '');
    let commas = 0;
    let semis = 0;
    let tabs = 0;
    let quoted = false;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (ch === '"') quoted = !quoted;
      else if (!quoted && ch === ',') commas += 1;
      else if (!quoted && ch === ';') semis += 1;
      else if (!quoted && ch === '\t') tabs += 1;
    }
    if (tabs > commas && tabs > semis) return '\t';
    if (semis > commas) return ';';
    return ',';
  }

  function csvCols(line) {
    const text = String(line || '');
    const delim = csvDelimiter(text);
    const cols = [];
    let cur = '';
    let quoted = false;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (ch === '"') {
        if (quoted && text[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else quoted = !quoted;
        continue;
      }
      if (!quoted && ch === delim) {
        cols.push(cur.trim());
        cur = '';
        continue;
      }
      cur += ch;
    }
    cols.push(cur.trim());
    return cols;
  }

  function merchantCategory(text, type) {
    const hay = String(text || '').toLowerCase();
    const hit = (window.SETUP_ESTIMATES && window.SETUP_ESTIMATES.merchants || []).find((row) => row.keys.some((key) => hay.includes(String(key).toLowerCase())));
    if (hit) return hit.categoryId;
    if (type === 'income' && /זיכוי|משכורת|salary|зарплат/.test(hay)) return 'm-inc-6af3ee46';
    return type === 'income' ? 'inc-other' : 'exp-other';
  }

  function parseBankCsv(text) {
    const lines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    let header = null;
    let skipped = 0;
    const rows = lines.map((line) => {
      const cols = csvCols(line);
      const joined = cols.join(' ').toLowerCase();
      if (!header && /תאריך|date|סכום|amount|חובה|זכות|debit|credit|дата|сумма/.test(joined) && cols.every((col) => parseMoney(col) == null)) {
        header = cols.map((col) => col.toLowerCase());
        return null;
      }
      const date = cols.map((col) => normalizeImportedDate(col)).find(Boolean) || '';
      const merchant = cols.filter((col) => col && !normalizeImportedDate(col) && parseMoney(col) == null).join(' ');
      let amount = null;
      let type = 'expense';
      if (header) {
        const creditAt = header.findIndex((col) => /זכות|credit/.test(col));
        const debitAt = header.findIndex((col) => /חובה|debit/.test(col));
        const amountAt = header.findIndex((col) => /סכום|amount|сумма/.test(col));
        const typeAt = header.findIndex((col) => /סוג|type|тип/.test(col));
        const credit = creditAt >= 0 ? parseMoney(cols[creditAt]) : null;
        const debit = debitAt >= 0 ? parseMoney(cols[debitAt]) : null;
        if (credit) {
          amount = Math.abs(credit);
          type = 'income';
        } else if (debit) {
          amount = Math.abs(debit);
          type = 'expense';
        } else if (amountAt >= 0) {
          const signed = parseMoney(cols[amountAt]);
          type = classifyImportType(typeAt >= 0 ? cols[typeAt] : '', merchant, signed);
          amount = signed == null ? null : Math.abs(signed);
        }
      } else {
        const moneyCols = cols.map((col) => parseMoney(col)).filter((n) => n != null && Math.abs(n) < 1000000);
        const signed = moneyCols.length >= 2 ? moneyCols[moneyCols.length - 2] : (moneyCols[0] == null ? null : moneyCols[0]);
        type = classifyImportType('', merchant, signed);
        amount = signed == null ? null : Math.abs(signed);
      }
      amount = clampAmount(amount || 0);
      if (!date || !(amount > 0)) {
        skipped += 1;
        return null;
      }
      return {
        date,
        amount,
        merchant,
        type,
        categoryId: merchantCategory(merchant, type),
        note: merchant,
      };
    }).filter(Boolean);
    rows.skipped = skipped;
    return rows;
  }

  function bankRowsToEntries(rows) {
    const now = new Date().toISOString();
    return (rows || []).map((row) => ({
      id: uid(),
      type: row.type === 'income' ? 'income' : 'expense',
      categoryId: row.categoryId || merchantCategory(row.merchant || row.note || '', row.type),
      amount: clampAmount(row.amount),
      date: row.date,
      note: String(row.note || row.merchant || ''),
      createdAt: now,
      updatedAt: now,
    }));
  }

  window.BudgetStore = {
    STORAGE_KEY,
    uid,
    defaultState,
    load,
    save,
    lsGet,
    lsSet,
    lsRemove,
    isMemoryOnly,
    normalizeDigits,
    parseMoney,
    clampAmount,
    MAX_AMOUNT,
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
    parseBankCsv,
    bankRowsToEntries,
    csvCols,
    csvDelimiter,
    normalizeState,
    isBackupShape,
    splitDuplicateEntries,
    normalizeImportedDate,
    safeId,
    liveEntries,
    liveMembers,
    gemachBalance,
    gemachTotals,
    mergeHousehold,
    stampSetupAnswers,
    prepareHouseholdRestore,
    stampOf,
  };

  function gemachBalance(g) {
    const paid = (g.repayments || []).reduce((s, r) => s + Number(r.amount || 0), 0);
    return Math.max(0, Number(g.amount || 0) - paid);
  }

  function gemachTotals(state) {
    let owed = 0;
    let lent = 0;
    (state.gemachs || []).filter((g) => !g.deleted).forEach((g) => {
      const bal = gemachBalance(g);
      if (g.direction === 'lent') lent += bal;
      else owed += bal;
    });
    return { owed, lent };
  }

  function newer(a, b) {
    return stampOf(b) > stampOf(a) ? b : a;
  }

  function mergeEntry(a, b) {
    if (!a) return b;
    if (!b) return a;
    const aDel = !!a.deleted;
    const bDel = !!b.deleted;
    if (aDel !== bDel) {
      const live = aDel ? b : a;
      const dead = aDel ? a : b;
      const undeletedAt = String(live.undeletedAt || '');
      const deletedAt = String(dead.deletedAt || dead.updatedAt || '');
      if (undeletedAt && undeletedAt > deletedAt) return live;
      return dead;
    }
    return newer(a, b);
  }

  function mergeById(localRows, remoteRows) {
    const map = new Map();
    (localRows || []).forEach((row) => {
      if (row && row.id) map.set(row.id, row);
    });
    (remoteRows || []).forEach((row) => {
      if (!row || !row.id) return;
      const prev = map.get(row.id);
      map.set(row.id, prev ? mergeEntry(prev, row) : row);
    });
    return Array.from(map.values());
  }

  function fieldClock(state, key) {
    const own = String((state && state[key]) || '');
    if (own) return own;
    return String((state && state.settingsUpdatedAt) || '');
  }

  function pickField(local, remote, valueKey, clockKey) {
    const localOwn = String((local && local[clockKey]) || '');
    const remoteOwn = String((remote && remote[clockKey]) || '');
    if (localOwn || remoteOwn) return remoteOwn > localOwn ? remote[valueKey] : local[valueKey];
    return String((remote && remote.settingsUpdatedAt) || '') > String((local && local.settingsUpdatedAt) || '')
      ? remote[valueKey]
      : local[valueKey];
  }

  function newerClock(local, remote, clockKey) {
    const localOwn = String((local && local[clockKey]) || '');
    const remoteOwn = String((remote && remote[clockKey]) || '');
    if (localOwn || remoteOwn) return remoteOwn > localOwn ? remoteOwn : localOwn;
    return fieldClock(remote, clockKey) > fieldClock(local, clockKey) ? fieldClock(remote, clockKey) : fieldClock(local, clockKey);
  }

  function collapseRecurringEntries(entries) {
    const groups = new Map();
    (entries || []).forEach((entry, index) => {
      if (!entry || entry.deleted || !entry.recurringId) return;
      const key = `${entry.recurringId}|${String(entry.date || '').slice(0, 7)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(index);
    });
    const drop = new Set();
    groups.forEach((indexes) => {
      if (indexes.length < 2) return;
      indexes.sort((a, b) => {
        const left = entries[a];
        const right = entries[b];
        const created = String(left.createdAt || '').localeCompare(String(right.createdAt || ''));
        if (created) return created;
        return String(left.id).localeCompare(String(right.id));
      });
      indexes.slice(1).forEach((index) => drop.add(index));
    });
    if (!drop.size) return entries;
    const now = new Date().toISOString();
    return entries.map((entry, index) => (drop.has(index)
      ? Object.assign({}, entry, { deleted: true, deletedAt: now, updatedAt: now })
      : entry));
  }

  function mergeHousehold(localState, remoteState) {
    const local = normalizeState(localState);
    const remote = normalizeState(remoteState);
    const merged = normalizeState(local);
    merged.lang = local.lang;
    merged.entries = collapseRecurringEntries(mergeById(local.entries, remote.entries));
    merged.holidays = mergeHolidays(local.holidays, remote.holidays);
    merged.gemachs = mergeById(local.gemachs, remote.gemachs);
    merged.goals = mergeById(local.goals, remote.goals);
    merged.recurring = mergeById(local.recurring, remote.recurring);
    merged.debts = mergeById(local.debts, remote.debts);
    merged.assets = mergeById(local.assets, remote.assets);
    merged.receivables = mergeById(local.receivables, remote.receivables);
    merged.wishes = mergeById(local.wishes, remote.wishes);
    merged.documents = pickField(local, remote, 'documents', 'docsUpdatedAt');
    merged.meetings = mergeMeetings(local.meetings, remote.meetings);
    merged.classMemory = pickField(local, remote, 'classMemory', 'classUpdatedAt');
    merged.splitRef = pickField(local, remote, 'splitRef', 'splitUpdatedAt');
    merged.currency = pickField(local, remote, 'currency', 'currencyUpdatedAt');
    merged.usdRate = pickField(local, remote, 'usdRate', 'usdRateUpdatedAt');
    merged.usdRateUpdatedAt = newerClock(local, remote, 'usdRateUpdatedAt');
    merged.docsUpdatedAt = newerClock(local, remote, 'docsUpdatedAt');
    merged.splitUpdatedAt = newerClock(local, remote, 'splitUpdatedAt');
    merged.classUpdatedAt = newerClock(local, remote, 'classUpdatedAt');
    merged.currencyUpdatedAt = newerClock(local, remote, 'currencyUpdatedAt');
    merged.members = mergeById(local.members, remote.members);
    merged.activity = mergeById(local.activity, remote.activity)
      .sort((a, b) => String(a.at).localeCompare(String(b.at)))
      .slice(-80);
    if (String((remote.checkIn && remote.checkIn.updatedAt) || '') > String((local.checkIn && local.checkIn.updatedAt) || '')) {
      merged.checkIn = remote.checkIn;
    } else {
      merged.checkIn = local.checkIn;
    }
    merged.lastCategory = local.lastCategory;
    merged.plans = mergePlans(local.plans, remote.plans);
    merged.limits = pickField(local, remote, 'limits', 'limitsUpdatedAt');
    merged.funds = pickField(local, remote, 'funds', 'fundsUpdatedAt');
    merged.mortgageBalance = pickField(local, remote, 'mortgageBalance', 'mortgageUpdatedAt');
    merged.maaserRate = pickField(local, remote, 'maaserRate', 'maaserUpdatedAt');
    merged.pocketMoney = pickField(local, remote, 'pocketMoney', 'pocketUpdatedAt');
    merged.limitsUpdatedAt = newerClock(local, remote, 'limitsUpdatedAt');
    merged.fundsUpdatedAt = newerClock(local, remote, 'fundsUpdatedAt');
    merged.mortgageUpdatedAt = newerClock(local, remote, 'mortgageUpdatedAt');
    merged.maaserUpdatedAt = newerClock(local, remote, 'maaserUpdatedAt');
    merged.pocketUpdatedAt = newerClock(local, remote, 'pocketUpdatedAt');
    merged.settingsUpdatedAt = String(remote.settingsUpdatedAt || '') > String(local.settingsUpdatedAt || '') ? remote.settingsUpdatedAt : local.settingsUpdatedAt;
    merged.setup = mergeSetup(local.setup, remote.setup);
    if (String(remote.mesilaFormsUpdatedAt || '') > String(local.mesilaFormsUpdatedAt || '')) {
      merged.mesilaForms = sanitizeMesilaForms(remote.mesilaForms);
      merged.mesilaFormsUpdatedAt = remote.mesilaFormsUpdatedAt || '';
    } else {
      merged.mesilaForms = sanitizeMesilaForms(local.mesilaForms);
      merged.mesilaFormsUpdatedAt = local.mesilaFormsUpdatedAt || '';
    }
    return merged;
  }

  function answerLeaves(answers) {
    const out = {};
    Object.keys(answers || {}).forEach((key) => {
      if (isUnsafeKey(key)) return;
      const value = answers[key];
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        Object.keys(value).forEach((child) => {
          if (isUnsafeKey(child)) return;
          out[key + '.' + child] = value[child];
        });
      } else out[key] = value;
    });
    return out;
  }

  function stampSetupAnswers(setup, now) {
    if (!setup) return setup;
    const stamp = now || new Date().toISOString();
    const next = Object.assign({}, setup.answersAt || {});
    Object.keys(answerLeaves(setup.answers || {})).forEach((path) => { next[path] = stamp; });
    setup.answersAt = next;
    return setup;
  }

  function mergeAnswers(localSetup, remoteSetup) {
    const local = (localSetup && localSetup.answers) || {};
    const remote = (remoteSetup && remoteSetup.answers) || {};
    const localLeaves = answerLeaves(local);
    const remoteLeaves = answerLeaves(remote);
    const localNewerSetup = String((localSetup && localSetup.updatedAt) || '') >= String((remoteSetup && remoteSetup.updatedAt) || '');
    const paths = new Set([...Object.keys(localLeaves), ...Object.keys(remoteLeaves)]);
    const leaves = {};
    paths.forEach((path) => {
      const localHas = Object.prototype.hasOwnProperty.call(localLeaves, path);
      const remoteHas = Object.prototype.hasOwnProperty.call(remoteLeaves, path);
      const lt = String((localSetup && localSetup.answersAt && localSetup.answersAt[path]) || '');
      const rt = String((remoteSetup && remoteSetup.answersAt && remoteSetup.answersAt[path]) || '');
      let useRemote = !localHas && remoteHas;
      if (localHas && remoteHas) {
        if (lt || rt) useRemote = rt > lt || (rt === lt && !localNewerSetup);
        else useRemote = !localNewerSetup;
      }
      leaves[path] = useRemote ? remoteLeaves[path] : localLeaves[path];
    });
    const out = {};
    Object.keys(leaves).forEach((path) => {
      const dot = path.indexOf('.');
      if (dot < 0) {
        if (!isUnsafeKey(path)) out[path] = leaves[path];
        return;
      }
      const parent = path.slice(0, dot);
      const child = path.slice(dot + 1);
      if (isUnsafeKey(parent) || isUnsafeKey(child)) return;
      if (!Object.prototype.hasOwnProperty.call(out, parent) || !out[parent] || typeof out[parent] !== 'object') {
        out[parent] = {};
      }
      out[parent][child] = leaves[path];
    });
    return out;
  }

  function mergeAnswersAt(localSetup, remoteSetup) {
    const out = Object.assign({}, (remoteSetup && remoteSetup.answersAt) || {}, (localSetup && localSetup.answersAt) || {});
    Object.keys((remoteSetup && remoteSetup.answersAt) || {}).forEach((key) => {
      const localStamp = String((localSetup && localSetup.answersAt && localSetup.answersAt[key]) || '');
      const remoteStamp = String(remoteSetup.answersAt[key] || '');
      if (remoteStamp >= localStamp) out[key] = remoteSetup.answersAt[key];
    });
    return out;
  }

  function laterDay(a, b) {
    return String(a || '') >= String(b || '') ? (a || b || '') : (b || '');
  }

  function mergeSetup(localSetup, remoteSetup) {
    const local = localSetup || {};
    const remote = remoteSetup || {};
    const remoteNewer = String(remote.updatedAt || '') > String(local.updatedAt || '');
    const newer = remoteNewer ? remote : local;
    const older = remoteNewer ? local : remote;
    return {
      updatedAt: newer.updatedAt || older.updatedAt || '',
      generated: !!(local.generated || remote.generated),
      keptExisting: !!(local.keptExisting || remote.keptExisting),
      answers: mergeAnswers(local, remote),
      answersAt: mergeAnswersAt(local, remote),
      confirmed: Object.assign({}, older.confirmed || {}, newer.confirmed || {}),
      lastQuestionOn: newer.lastQuestionOn || older.lastQuestionOn || '',
      questionDoneOn: laterDay(local.questionDoneOn, remote.questionDoneOn),
      billsMonth: laterDay(local.billsMonth, remote.billsMonth),
    };
  }

  function stampRows(rows, now) {
    return (rows || []).map((row) => Object.assign({}, row, { updatedAt: now }));
  }

  function tombstoneMissing(currentRows, restoredRows, now) {
    const ids = new Set((restoredRows || []).map((row) => row && row.id).filter(Boolean));
    const extra = [];
    (currentRows || []).forEach((row) => {
      if (!row || !row.id || ids.has(row.id)) return;
      extra.push(Object.assign({}, row, { deleted: true, deletedAt: now, updatedAt: now }));
    });
    return extra;
  }

  function prepareHouseholdRestore(currentState, restoredState) {
    const now = new Date().toISOString();
    const current = normalizeState(currentState);
    const next = normalizeState(restoredState);
    next.lang = current.lang;
    next.lastCategory = current.lastCategory;
    next.members = (current.members || []).map((member) => Object.assign({}, member));
    ['entries', 'gemachs', 'goals', 'recurring', 'debts', 'assets', 'receivables', 'wishes'].forEach((key) => {
      const restoredRows = stampRows(next[key], now);
      next[key] = restoredRows.concat(tombstoneMissing(current[key], restoredRows, now));
    });
    next.holidays = stampRows(next.holidays, now);
    const restoredHolidays = new Set(next.holidays.map((row) => `${row.id}|${row.year}`));
    (current.holidays || []).forEach((row) => {
      const key = `${row.id}|${row.year}`;
      if (!restoredHolidays.has(key)) next.holidays.push(Object.assign({}, row, { planned: 0, updatedAt: now }));
    });
    Object.keys(next.plans || {}).forEach((key) => {
      next.plans[key] = Object.assign({}, next.plans[key], { updatedAt: now });
    });
    Object.keys(current.plans || {}).forEach((key) => {
      if (next.plans[key]) return;
      next.plans[key] = {
        amount: 0,
        frequency: (current.plans[key] && current.plans[key].frequency) || 'monthly',
        deleted: true,
        updatedAt: now,
      };
    });
    next.settingsUpdatedAt = now;
    next.limitsUpdatedAt = now;
    next.fundsUpdatedAt = now;
    next.mortgageUpdatedAt = now;
    next.maaserUpdatedAt = now;
    next.pocketUpdatedAt = now;
    if (next.checkIn) next.checkIn.updatedAt = now;
    next.docsUpdatedAt = now;
    next.splitUpdatedAt = now;
    next.classUpdatedAt = now;
    next.currencyUpdatedAt = now;
    next.usdRateUpdatedAt = now;
    next.mesilaFormsUpdatedAt = now;
    Object.keys(next.meetings || {}).forEach((ym) => {
      next.meetings[ym] = Object.assign({}, next.meetings[ym], { updatedAt: now });
    });
    return next;
  }

  function mergeMeetings(localRows, remoteRows) {
    const out = {};
    const keys = new Set([...Object.keys(localRows || {}), ...Object.keys(remoteRows || {})]);
    keys.forEach((key) => {
      const a = localRows && localRows[key];
      const b = remoteRows && remoteRows[key];
      if (a && b) {
        const remoteNewer = String(b.updatedAt || '') > String(a.updatedAt || '');
        const newer = remoteNewer ? b : a;
        const older = remoteNewer ? a : b;
        out[key] = {
          step: Math.max(Number(a.step) || 0, Number(b.step) || 0),
          conclusion: newer.conclusion || older.conclusion || '',
          husband: !!(a.husband || b.husband),
          wife: !!(a.wife || b.wife),
          updatedAt: newer.updatedAt || older.updatedAt || '',
        };
      } else out[key] = a || b;
    });
    return out;
  }

  function mergePlans(localPlans, remotePlans) {
    const out = {};
    const keys = new Set([...Object.keys(localPlans || {}), ...Object.keys(remotePlans || {})]);
    keys.forEach((key) => {
      const a = localPlans && localPlans[key];
      const b = remotePlans && remotePlans[key];
      if (a && b) out[key] = stampOf(b) > stampOf(a) ? b : a;
      else out[key] = a || b;
    });
    return out;
  }

  function mergeHolidays(localRows, remoteRows) {
    const map = new Map();
    const keyOf = (h) => `${h.id}|${h.year}`;
    (localRows || []).forEach((h) => map.set(keyOf(h), h));
    (remoteRows || []).forEach((h) => {
      const key = keyOf(h);
      const prev = map.get(key);
      if (!prev) map.set(key, h);
      else map.set(key, newer(prev, h));
    });
    return Array.from(map.values());
  }
})();
