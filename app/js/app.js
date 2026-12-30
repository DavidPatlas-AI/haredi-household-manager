(function () {
  const Store = window.BudgetStore;
  const state = Store.load();
  window.AppState = state;

  let currentView = 'home';
  let editId = null;
  let entryDraft = blankDraft();
  let charts = { cat: null, mom: null };
  let morePanel = null;
  let pendingInviteHref = '';
  let lastSyncPaint = '';
  let undoTimer = null;
  let undoEntry = null;
  let onboardStep = 0;
  let setupDraft = null;
  let historyScope = 'all';
  let historyPage = 0;
  const HISTORY_PAGE = 40;
  let meetingStep = 0;
  const ONBOARD_KEY = 'haredi-budget-onboard-v1';
  const THEME_KEY = 'haredi-budget-theme-v1';
  const TEXT_KEY = 'haredi-budget-text-v1';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function defaultCategoryId(type) {
    const last = state.lastCategory && state.lastCategory[type];
    if (last && window.catById && window.catById(last)) return last;
    const cats = (window.activeCategories && window.activeCategories(type))
      || window.BUDGET_CATEGORIES.filter((c) => c.type === type && !c.legacy);
    const monthly = cats.filter((c) => c.frequency !== 'yearly' && !c.isTransfer && !c.pocket);
    if (type === 'expense') {
      const groceries = monthly.find((c) => c.id === 'm-exp-e523f341');
      if (groceries) return groceries.id;
    } else {
      const husband = monthly.find((c) => c.id === 'm-inc-6af3ee46');
      if (husband) return husband.id;
    }
    const first = monthly[0] || cats[0] || window.BUDGET_CATEGORIES.find((c) => c.type === type);
    return first ? first.id : '';
  }

  function blankDraft(type = 'expense') {
    return {
      type,
      amount: '',
      categoryId: defaultCategoryId(type),
      date: todayISO(),
      note: '',
      classification: '',
      payMethod: '',
    };
  }

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function currentYM() {
    return Store.monthKey(todayISO());
  }

  function persist(opts) {
    if (opts && opts.settings) {
      const now = new Date().toISOString();
      state.settingsUpdatedAt = now;
      const field = opts.settings === true ? '' : String(opts.settings);
      if (field === 'limits') state.limitsUpdatedAt = now;
      if (field === 'funds') state.fundsUpdatedAt = now;
      if (field === 'mortgage') state.mortgageUpdatedAt = now;
      if (field === 'maaser') state.maaserUpdatedAt = now;
      if (field === 'pocket') state.pocketUpdatedAt = now;
    }
    const disk = Store.save(state);
    paintStorageBanner();
    const kept = disk || !!(Store.isMemoryOnly && Store.isMemoryOnly());
    if (!disk) toast(t('saveFailed'));
    if (!kept) return false;
    if (disk && window.HouseholdSync) window.HouseholdSync.schedule();
    return true;
  }

  function armOnboardHistory() {
    try {
      if (history.state && history.state.onboard) history.replaceState({ onboard: true, step: onboardStep }, '');
      else history.pushState({ onboard: true, step: onboardStep }, '');
    } catch (e) { /* ignore */ }
  }

  function storageGet(key) {
    return Store.lsGet ? Store.lsGet(key) : (() => { try { return localStorage.getItem(key); } catch (e) { return null; } })();
  }

  function storageSet(key, value) {
    if (Store.lsSet) return Store.lsSet(key, value);
    try { localStorage.setItem(key, value); return true; } catch (e) { return false; }
  }

  function storageRemove(key) {
    if (Store.lsRemove) return Store.lsRemove(key);
    try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
  }

  function paintStorageBanner() {
    let banner = $('#storage-banner');
    const memory = Store.isMemoryOnly && Store.isMemoryOnly();
    if (!memory) {
      if (banner) banner.remove();
      return;
    }
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'storage-banner';
      banner.className = 'storage-banner';
      banner.setAttribute('role', 'status');
      const shell = $('.app-shell') || document.body;
      shell.insertBefore(banner, shell.firstChild);
    }
    banner.textContent = t('storageMemory');
  }

  function liveMembers() {
    return Store.liveMembers ? Store.liveMembers(state) : (state.members || []).filter((m) => m && !m.deleted);
  }

  function liveList() {
    return Store.liveEntries ? Store.liveEntries(state) : state.entries.filter((e) => !e.deleted);
  }

  function memberFilterValue() {
    const sel = $('#member-filter') || $('#history-member') || $('#report-member');
    return sel ? sel.value : '';
  }

  function matchesMember(entry, memberId) {
    if (!memberId) return true;
    return entry.memberId === memberId;
  }

  function currentMember() {
    const snap = window.HouseholdSync ? window.HouseholdSync.snapshot() : {};
    return liveMembers().find((m) => m.id === snap.memberId) || null;
  }

  function matchesScope(entry, scope) {
    if (!scope || scope === 'all') return true;
    const cat = window.catById && window.catById(entry.categoryId);
    const pocket = !!(cat && (cat.pocket || cat.group === 'exp-pocket'));
    const me = currentMember();
    if (scope === 'ours') return !entry.memberId && !pocket;
    if (!me) return scope === 'mine' ? pocket || !!entry.memberId : true;
    if (scope === 'mine') return entry.memberId === me.id || (pocket && (!entry.memberId || entry.memberId === me.id));
    if (scope === 'hers') return !!entry.memberId && entry.memberId !== me.id;
    return true;
  }

  function scopeChips(id) {
    return `<div class="setup-chips" id="${id}">${['all', 'mine', 'hers', 'ours'].map((scope) => `<button type="button" class="setup-chip" data-scope="${scope}" aria-pressed="${historyScope === scope ? 'true' : 'false'}">${t(scope === 'all' ? 'scopeAll' : scope === 'mine' ? 'scopeMine' : scope === 'hers' ? 'scopeHers' : 'scopeOurs')}</button>`).join('')}</div>`;
  }

  function usdActive() {
    return state.currency === 'USD' && Number(state.usdRate) > 0;
  }

  function toDisplayAmount(n) {
    const v = Number(n) || 0;
    return usdActive() ? v / Number(state.usdRate) : v;
  }

  function toStoredAmount(n) {
    const parsed = Store.parseMoney ? Store.parseMoney(n) : Number(n);
    const v = parsed == null ? Number(n) || 0 : Math.abs(parsed);
    const stored = usdActive() ? Math.round(v * Number(state.usdRate) * 100) / 100 : v;
    return Store.clampAmount ? Store.clampAmount(stored) : stored;
  }

  function normalizeAmountInput(raw) {
    const digits = Store.normalizeDigits ? Store.normalizeDigits(raw) : String(raw || '');
    const parsed = Store.parseMoney ? Store.parseMoney(digits) : Number(String(digits).replace(/,/g, '.'));
    if (parsed == null || !Number.isFinite(parsed)) return { value: '', tooSmall: false };
    const abs = Math.abs(parsed);
    if (abs > 0 && abs < 0.01) return { value: '', tooSmall: true };
    const clamped = Store.clampAmount ? Store.clampAmount(abs) : abs;
    if (!(clamped > 0)) return { value: '', tooSmall: false };
    return { value: String(Math.round(clamped * 100) / 100), tooSmall: false };
  }

  function normalizedAmountValue(raw) {
    const result = normalizeAmountInput(raw);
    return typeof result === 'string' ? result : result.value;
  }

  function moneyFieldValue(n) {
    const v = toDisplayAmount(n);
    return String(Math.round(v * 100) / 100);
  }

  function moneyFieldAttrs(stored) {
    const amount = Number(stored) || 0;
    const shown = moneyFieldValue(amount);
    return `value="${escapeHtml(shown)}" data-stored="${escapeHtml(String(amount))}" data-shown="${escapeHtml(shown)}"`;
  }

  function readMoneyField(raw) {
    return toStoredAmount(Number(raw) || 0);
  }

  function readMoneyInput(input) {
    if (!input) return 0;
    if (input.dataset && input.dataset.shown != null && String(input.value) === String(input.dataset.shown)) {
      return Number(input.dataset.stored) || 0;
    }
    return readMoneyField(input.value);
  }

  function readNamedMoney(form, name) {
    const input = form && form.querySelector(`[name="${name}"]`);
    return input ? readMoneyInput(input) : 0;
  }

  function moneyText(n) {
    const v = toDisplayAmount(n);
    const abs = Math.abs(v);
    const whole = Math.abs(abs - Math.round(abs)) < 0.001;
    const formatted = abs.toLocaleString(state.lang === 'ru' ? 'ru-RU' : 'he-IL', {
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: 2,
    });
    const symbol = usdActive() ? '$' : t('currency');
    return `${v < 0 ? '−' : ''}${symbol}${formatted}`;
  }

  function money(n) {
    return `<bdi class="money" dir="ltr">${moneyText(n)}</bdi>`;
  }

  function signedMoney(type, n) {
    const sign = type === 'income' ? '+' : '−';
    return `<bdi class="money" dir="ltr">${sign}${moneyText(n)}</bdi>`;
  }

  function toast(msg, opts) {
    const el = $('#toast');
    if (!el) return;
    el.classList.toggle('toast-action', !!(opts && opts.action));
    if (opts && opts.action) {
      el.innerHTML = `<span>${escapeHtml(msg)}</span><button type="button" id="toast-action">${escapeHtml(opts.action.label)}</button>`;
      const btn = $('#toast-action', el);
      if (btn) btn.addEventListener('click', () => { opts.action.onClick(); });
    } else {
      el.textContent = msg;
    }
    el.classList.toggle('toast-home', currentView === 'home');
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => {
      el.classList.remove('show');
      el.classList.remove('toast-action');
    }, opts && opts.action ? 4500 : 2200);
  }

  const RLM = '\u200F';
  const LRM = '\u200E';

  function plainMoney(n) {
    return `${LRM}${moneyText(n)}${LRM}`;
  }

  function shareLine(label, value) {
    return `${RLM}${label}: ${value}`;
  }

  function formatShareBlock(title, lines) {
    const head = title ? `${RLM}*${title}*` : '';
    return [head].concat(lines.filter(Boolean)).join('\n').trim();
  }

  async function writeClipboard(text) {
    const value = String(text || '');
    if (!value) return false;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(value);
        return true;
      } catch (e) { /* fall through */ }
    }
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;border:0;padding:0;';
    document.body.appendChild(area);
    area.focus();
    area.select();
    area.setSelectionRange(0, area.value.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    area.remove();
    return ok;
  }

  async function copyText(text, btn) {
    const ok = await writeClipboard(text);
    if (ok) {
      markCopied(btn);
      toast(t('copiedOk'));
      return true;
    }
    toast(t('copyFailed'));
    return false;
  }

  async function shareText(text, title, btn) {
    const value = String(text || '');
    if (!value) return false;
    if (navigator.share) {
      try {
        await navigator.share({ title: title || t('appName'), text: value });
        markCopied(btn, t('sharedOk'));
        return true;
      } catch (e) {
        if (e && e.name === 'AbortError') return false;
      }
    }
    return copyText(value, btn);
  }

  function markCopied(btn, label) {
    if (!btn) return;
    const prev = btn.dataset.label || btn.textContent;
    btn.dataset.label = prev;
    btn.textContent = label || t('copiedCheck');
    btn.classList.add('copied');
    clearTimeout(btn._copiedTimer);
    btn._copiedTimer = setTimeout(() => {
      btn.textContent = btn.dataset.label || prev;
      btn.classList.remove('copied');
    }, 1800);
  }

  function copyShareButtons(opts) {
    const copyId = (opts && opts.copyId) || 'btn-copy';
    const shareId = (opts && opts.shareId) || 'btn-share';
    return `<button type="button" class="btn" id="${escapeHtml(copyId)}" aria-label="${t('copyAction')}">${t('copyAction')}</button>
      <button type="button" class="btn" id="${escapeHtml(shareId)}" aria-label="${t('shareAction')}">${t('shareAction')}</button>`;
  }

  function copyShareBar(opts) {
    return `<div class="copy-share-bar">${copyShareButtons(opts)}</div>`;
  }

  function bindCopyShare(root, getText, opts) {
    if (!root) return;
    const copyId = (opts && opts.copyId) || 'btn-copy';
    const shareId = (opts && opts.shareId) || 'btn-share';
    const title = (opts && opts.title) || t('appName');
    const copyBtn = root.querySelector(`#${copyId}`) || (root.id === copyId ? root : null);
    const shareBtn = root.querySelector ? root.querySelector(`#${shareId}`) : null;
    const resolve = typeof getText === 'function' ? getText : () => getText;
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        await copyText(resolve(), copyBtn);
      });
    }
    if (shareBtn) {
      shareBtn.addEventListener('click', async () => {
        await shareText(resolve(), title, shareBtn);
      });
    }
  }

  function prevMonthKey(ym) {
    const [y, m] = String(ym || currentYM()).split('-').map(Number);
    const d = new Date(y, m - 2, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function monthSummaryText() {
    const ym = currentYM();
    const year = String(new Date().getFullYear());
    const m = Store.mesilaBalances(state, ym, year);
    return formatShareBlock(t('monthSummaryTitle'), [
      shareLine(t('leftThisMonth'), plainMoney(m.cashBalance)),
      shareLine(t('income'), plainMoney(m.cashIncome)),
      shareLine(t('expenses'), plainMoney(m.cashExpenseAll)),
      shareLine(t('mesilaMonthly'), plainMoney(m.monthlyBalance)),
      shareLine(t('mesilaYearly'), plainMoney(m.yearlyBalance)),
      shareLine(t('mesilaWithDebt'), plainMoney(m.weightedMonth)),
      shareLine(t('mesilaWithoutDebt'), plainMoney(m.weightedMonthNoDebt)),
    ]);
  }

  function mesilaSummaryText() {
    const ym = currentYM();
    const year = String(new Date().getFullYear());
    const m = Store.mesilaBalances(state, ym, year);
    return formatShareBlock(`${t('mesilaSummary')} · ${gregorianMonthLabel(ym)}`, [
      shareLine(t('mesilaMonthly'), plainMoney(m.monthlyBalance)),
      shareLine(t('mesilaYearly'), plainMoney(m.yearlyBalance)),
      shareLine(t('mesilaWithDebt'), plainMoney(m.weightedMonth)),
      shareLine(t('mesilaWithoutDebt'), plainMoney(m.weightedMonthNoDebt)),
      shareLine(t('yearlyFund'), plainMoney(m.funds.yearlyMonthly)),
      shareLine(t('multiYearFund'), plainMoney(m.funds.multiYearMonthly)),
    ]);
  }

  function meetingSummaryText() {
    const ym = currentYM();
    const row = (state.meetings && state.meetings[ym]) || {};
    const m = Store.mesilaBalances(state, ym, String(new Date().getFullYear()));
    const fund = window.BudgetGuide ? window.BudgetGuide.yearlyFund(state, String(new Date().getFullYear())) : { balance: 0 };
    return formatShareBlock(t('meetingTitle'), [
      shareLine(t('meetingBalance'), plainMoney(m.monthlyBalance)),
      shareLine(t('meetingFund'), plainMoney(fund.balance || 0)),
      shareLine(t('meetingDebts'), plainMoney(m.debtTotal || 0)),
      shareLine(t('meetingPlan'), plainMoney(window.BudgetGuide ? window.BudgetGuide.planAmount(state, 'monthly') : 0)),
      row.conclusion ? shareLine(t('meetingClose'), row.conclusion) : '',
      row.husband || row.wife ? shareLine(t('confirmHusband') + '/' + t('confirmWife'), [row.husband ? t('confirmHusband') : '', row.wife ? t('confirmWife') : ''].filter(Boolean).join(', ')) : '',
    ]);
  }

  function reportsSummaryText() {
    const ym = currentYM();
    const reportSel = $('#report-member');
    const reportMember = (reportSel && reportSel.value) || '';
    const monthEntriesList = monthEntries(ym).filter((e) => e.type === 'expense' && !(window.isTransferCategory && window.isTransferCategory(e.categoryId)) && matchesMember(e, reportMember) && matchesScope(e, historyScope));
    const byCat = {};
    monthEntriesList.forEach((e) => {
      byCat[e.categoryId] = (byCat[e.categoryId] || 0) + Number(e.amount);
    });
    const catLines = Object.keys(byCat)
      .sort((a, b) => byCat[b] - byCat[a])
      .slice(0, 12)
      .map((id) => shareLine(catLabel(id, state.lang), plainMoney(byCat[id])));
    const summary = Store.classificationSummary(state, ym, reportMember);
    const classLines = [
      ['mitzvah', t('classMitzvah')],
      ['essential', t('classEssential')],
      ['useful', t('classUseful')],
      ['luxury', t('classLuxury')],
      ['unset', t('classUnset')],
    ].filter(([k]) => Number(summary[k] || 0) > 0)
      .map(([k, label]) => shareLine(label, plainMoney(summary[k])));
    const pay = window.BudgetGuide ? window.BudgetGuide.paySplit(state, ym) : { cash: 0, bank: 0, credit: 0 };
    return formatShareBlock(t('navReports') + ' · ' + gregorianMonthLabel(ym), [
      `${RLM}*${t('byCategory')}*`,
      ...catLines,
      classLines.length ? `${RLM}*${t('byClassification')}*` : '',
      ...classLines,
      `${RLM}*${t('paySplit')}*`,
      shareLine(t('payCash'), plainMoney(pay.cash || 0)),
      shareLine(t('payBank'), plainMoney(pay.bank || 0)),
      shareLine(t('payCredit'), plainMoney(pay.credit || 0)),
    ]);
  }

  function resolvedTheme() {
    const saved = document.documentElement.getAttribute('data-theme') || storageGet(THEME_KEY) || '';
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyTheme() {
    const saved = storageGet(THEME_KEY) || '';
    if (saved === 'light' || saved === 'dark') document.documentElement.setAttribute('data-theme', saved);
    else document.documentElement.removeAttribute('data-theme');
    document.documentElement.classList.toggle('text-lg', storageGet(TEXT_KEY) === '1');
  }

  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    return parts.slice(0, 2).map((p) => p[0]).join('');
  }

  function emptyIllustration() {
    return `<svg viewBox="0 0 72 72" aria-hidden="true"><rect x="10" y="16" width="52" height="40" rx="10" fill="currentColor" opacity="0.12"/><path d="M22 36h28M22 44h18" stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity="0.45"/><circle cx="48" cy="24" r="10" fill="currentColor" opacity="0.2"/></svg>`;
  }

  function toolIcon(id) {
    const paths = {
      maaser: 'M12 3v18M7 8h8a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h9',
      plans: 'M4 6h16M4 12h10M4 18h14',
      funds: 'M12 4v16M7 9h10M8 15h8',
      debts: 'M6 7h12v10H6zM9 11h6',
      holidays: 'M7 4v4M17 4v4M5 10h14v10H5z',
      gemach: 'M12 5a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm0 3v8',
      goals: 'M12 4l3 7h7l-5.5 4.5L18 23l-6-4-6 4 1.5-7.5L2 11h7z',
      limits: 'M5 12h14M12 5v14',
      recurring: 'M6 8a6 6 0 0 1 11-2M18 16a6 6 0 0 1-11 2M16 4l2 2-2 2M8 16l-2 2 2 2',
      settings: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm0-5v2m0 14v2m9-9h-2M5 12H3',
      household: 'M6 20V10l6-5 6 5v10H6zm4-2h4v-5h-4v5z',
      activity: 'M5 12h3l2-6 4 12 2-6h3',
      checkin: 'M5 12l4 4L19 6',
      learn: 'M4 6h16v2H4zm0 5h12v2H4zm0 5h14v2H4z',
      exercise: 'M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z',
      forms: 'M6 3h12v18H6zM9 7h6M9 11h6M9 15h4',
    };
    const d = paths[id] || paths.settings;
    return `<span class="tool-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg></span>`;
  }

  function hebrewMonthLabel(date = new Date()) {
    try {
      let label = new Intl.DateTimeFormat(state.lang === 'ru' ? 'ru-u-ca-hebrew' : 'he-u-ca-hebrew', {
        month: 'long',
        year: 'numeric',
      }).format(date);
      if (state.lang === 'ru') {
        label = label.replace(/\s*г\.\s*/gi, ' ').replace(/\s*AM\b/gi, '').replace(/\s+/g, ' ').trim();
      }
      return label;
    } catch {
      return '';
    }
  }

  function hebrewYearOf(dateStr) {
    const iso = Store.normalizeImportedDate(dateStr) || todayISO();
    const [y, m, d] = iso.split('-').map(Number);
    try {
      const parts = new Intl.DateTimeFormat('en-u-ca-hebrew', { year: 'numeric' }).formatToParts(new Date(y, m - 1, d));
      const yearPart = parts.find((p) => p.type === 'year');
      const n = Number(String(yearPart && yearPart.value).replace(/[^\d]/g, ''));
      return Number.isFinite(n) && n > 0 ? n : y;
    } catch {
      return y;
    }
  }

  function gregorianMonthLabel(ym) {
    if (!/^\d{4}-\d{2}$/.test(String(ym || ''))) return String(ym || '');
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1, 1);
    if (Number.isNaN(d.getTime()) || d.getMonth() !== m - 1) return String(ym);
    try {
      return new Intl.DateTimeFormat(state.lang === 'ru' ? 'ru-RU' : 'he-IL', { month: 'long', year: 'numeric' }).format(d);
    } catch {
      return String(ym);
    }
  }

  function applyDir() {
    document.documentElement.lang = state.lang === 'ru' ? 'ru' : 'he';
    document.documentElement.dir = state.lang === 'ru' ? 'ltr' : 'rtl';
    document.body.dir = document.documentElement.dir;
  }

  function renderStaticLabels() {
    document.title = t('docTitle');
    $('#brand').textContent = t('appName');
    $('#tagline').textContent = t('tagline');
    $$('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      el.textContent = t(key);
    });
    $$('[data-i18n-aria]').forEach((el) => {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
    });
    $$('.lang-switch button').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.lang === state.lang ? 'true' : 'false');
    });
  }

  function setView(name) {
    currentView = name;
    $$('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${name}`));
    $$('.bottom-nav button').forEach((b) => {
      b.setAttribute('aria-current', b.dataset.view === name ? 'page' : 'false');
    });
    const fab = $('#fab-add');
    if (fab) {
      fab.classList.toggle('fab-compact', name === 'reports' || name === 'more');
      fab.classList.toggle('fab-home', name === 'home');
      fab.hidden = name === 'home';
    }
    const main = document.querySelector('main');
    if (main) main.scrollTop = 0;
    if (name === 'home') renderHome();
    if (name === 'history') renderHistory();
    if (name === 'reports') renderReports();
    if (name === 'more') renderMore();
    associateLabels(document);
  }

  function associateLabels(root) {
    let n = 0;
    (root || document).querySelectorAll('label').forEach((label) => {
      const nested = label.querySelector('input, select, textarea');
      const sibling = label.parentElement ? label.parentElement.querySelector('input, select, textarea') : null;
      const control = nested || sibling;
      if (!control) return;
      if (!control.id) {
        n += 1;
        control.id = `fld-${n}-${Math.random().toString(36).slice(2, 6)}`;
      }
      label.htmlFor = control.id;
    });
  }

  function setLang(lang) {
    state.lang = lang === 'ru' ? 'ru' : 'he';
    persist();
    applyDir();
    renderStaticLabels();
    setView(currentView);
    if ($('#modal-backdrop').classList.contains('open')) {
      if (morePanel) openMorePanel(morePanel);
      else if (editId || $('#entry-amount')) openEntryModal(editId);
    }
    if (!$('#onboard').classList.contains('hidden')) renderOnboard();
  }

  function langSwitchHtml() {
    return `<div class="lang-switch dialog-lang" role="group" aria-label="Language">
      <button type="button" data-set-lang="he" aria-pressed="${state.lang === 'he'}">עב</button>
      <button type="button" data-set-lang="ru" aria-pressed="${state.lang === 'ru'}">RU</button>
    </div>`;
  }

  function bindLangSwitch(root) {
    root.querySelectorAll('[data-set-lang]').forEach((btn) => {
      btn.addEventListener('click', () => setLang(btn.dataset.setLang));
    });
  }

  function monthEntries(ym = currentYM()) {
    return Store.entriesForMonth(state, ym).sort((a, b) => (a.date < b.date ? 1 : -1));
  }

  function roleLabel(role) {
    if (role === 'husband') return t('roleHusband');
    if (role === 'wife') return t('roleWife');
    return t('roleOther');
  }

  function syncStatusLabel(status) {
    if (state.lang === 'ru' && status === 'synced') return t('syncShort');
    if (state.lang === 'ru' && status === 'syncing') return t('syncShorting');
    return t(`sync_${status}`) || status;
  }

  function formatSyncTime(iso) {
    const date = new Date(iso);
    if (!iso || Number.isNaN(date.getTime())) return t('syncNever');
    if (state.lang === 'ru') {
      return new Intl.DateTimeFormat('ru-RU', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date);
    }
    return new Intl.DateTimeFormat('he-IL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  }

  function paintSyncStatus() {
    const box = $('#sync-status');
    if (!box || !window.HouseholdSync) return;
    const snap = window.HouseholdSync.snapshot();
    if (snap.mode === 'solo') {
      box.classList.add('hidden');
      box.textContent = '';
      return;
    }
    box.classList.remove('hidden');
    const when = snap.lastSyncAt ? formatSyncTime(snap.lastSyncAt) : t('syncNever');
    const label = syncStatusLabel(snap.status);
    box.innerHTML = `${escapeHtml(label)} · <bdi dir="ltr">${escapeHtml(when)}</bdi>`;
  }

  function classLabel(id) {
    if (!id) return '';
    const row = (window.EXPENSE_CLASSES || []).find((c) => c.id === id);
    if (!row) return id;
    return state.lang === 'ru' ? row.ru : row.he;
  }

  function paintMoneyEl(el, value) {
    if (!el) return;
    el.textContent = moneyText(value);
    el.setAttribute('dir', 'ltr');
    el.classList.toggle('pos', value >= 0);
    el.classList.toggle('neg', value < 0);
  }

  function renderHome() {
    const ym = currentYM();
    const year = String(new Date().getFullYear());
    const entries = monthEntries(ym);
    const m = Store.mesilaBalances(state, ym, year);
    const income = m.cashIncome;
    const expenses = m.cashExpenseAll;
    const balance = m.cashBalance;
    $('#home-month').textContent = gregorianMonthLabel(ym);
    $('#home-hebrew').textContent = hebrewMonthLabel(new Date());
    const bal = $('#home-balance');
    bal.textContent = moneyText(balance);
    bal.classList.toggle('pos', balance >= 0);
    bal.classList.toggle('neg', balance < 0);
    $('#home-income').textContent = moneyText(income);
    $('#home-expenses').textContent = moneyText(expenses);
    paintMoneyEl($('#mesila-month'), m.monthlyBalance);
    paintMoneyEl($('#mesila-year'), m.yearlyBalance);
    paintMoneyEl($('#mesila-weighted'), m.weightedMonth);
    paintMoneyEl($('#mesila-weighted-nodebt'), m.weightedMonthNoDebt);
    paintMoneyEl($('#mesila-fund-year'), m.funds.yearlyMonthly);
    paintMoneyEl($('#mesila-fund-multi'), m.funds.multiYearMonthly);
    paintSyncStatus();
    const homeShare = $('#home-share-bar');
    if (homeShare) {
      homeShare.innerHTML = copyShareButtons({ copyId: 'home-copy', shareId: 'home-share' });
      bindCopyShare(homeShare, () => monthSummaryText(), { copyId: 'home-copy', shareId: 'home-share', title: t('monthSummaryTitle') });
    }
    const mesilaShare = $('#mesila-share-bar');
    if (mesilaShare) {
      mesilaShare.innerHTML = copyShareButtons({ copyId: 'mesila-copy', shareId: 'mesila-share' });
      bindCopyShare(mesilaShare, () => mesilaSummaryText(), { copyId: 'mesila-copy', shareId: 'mesila-share', title: t('mesilaSummary') });
    }

    const warnings = [];
    Object.entries(state.limits || {}).forEach(([catId, limit]) => {
      if (!limit) return;
      const used = Store.categorySpend(state, catId, ym);
      if (used > Number(limit)) warnings.push(`${catLabel(catId, state.lang)}: ${moneyText(used)} / ${moneyText(limit)}`);
    });
    const status = $('#home-status');
    if (status) {
      status.classList.remove('status-ok', 'status-warn', 'status-bad');
      const hasPlan = window.BudgetGuide && window.BudgetGuide.planAmount(state, 'monthly') > 0;
      if (!entries.length && balance === 0 && !warnings.length && !hasPlan) {
        status.classList.add('status-warn');
        status.textContent = t('statusEmpty');
      } else if (!entries.length && hasPlan) {
        status.classList.add('status-warn');
        status.textContent = t('planOnlyHome');
      } else if (balance < 0 && !(income > 0)) {
        const planned = window.BudgetGuide ? window.BudgetGuide.planAmount(state, 'monthly') : 0;
        status.classList.add('status-warn');
        status.textContent = planned && expenses <= planned ? t('statusPlanTrack') : t('statusNoIncome');
      } else if (balance < 0) {
        status.classList.add('status-bad');
        status.textContent = t('statusNeg');
      } else if (warnings.length) {
        status.classList.add('status-bad');
        status.textContent = t('statusBad');
      } else if (m.weightedMonth < 0) {
        status.classList.add('status-warn');
        status.textContent = t('statusWarn');
      } else if (window.BudgetGuide) {
        const safe = window.BudgetGuide.safeToSpend(state, ym, todayISO());
        if (safe.planned > 0 && safe.over) {
          status.classList.add('status-warn');
          status.textContent = t('safeOver');
        } else {
          status.classList.add('status-ok');
          status.textContent = t('statusOk');
        }
      } else {
        status.classList.add('status-ok');
        status.textContent = t('statusOk');
      }
    }

    const membersBox = $('#home-members');
    if (membersBox) {
      const members = liveMembers();
      const snap = window.HouseholdSync ? window.HouseholdSync.snapshot() : { mode: 'solo' };
      if (snap.mode === 'household' && members.length) {
        membersBox.hidden = false;
        membersBox.innerHTML = members.map((member, i) => `
          <span class="member-chip">
            <span class="avatar ${i % 2 ? 'alt' : ''}" aria-hidden="true">${escapeHtml(initials(member.name || roleLabel(member.role)))}</span>
            <span>${escapeHtml(member.name || roleLabel(member.role))}</span>
          </span>`).join('');
      } else {
        membersBox.hidden = true;
        membersBox.innerHTML = '';
      }
    }

    const tip = $('#mesila-help');
    if (tip) tip.setAttribute('data-tip', t('mesilaHelpTip'));

    const checkin = $('#home-checkin');
    if (checkin) {
      const saved = state.checkIn || {};
      if (saved.month === ym && (saved.note || saved.by)) {
        checkin.classList.remove('hidden');
        checkin.innerHTML = `<strong>${t('checkinTitle')}</strong><div>${escapeHtml(saved.note || '')}</div><div class="muted">${escapeHtml(saved.by || '')}</div>`;
      } else {
        checkin.classList.add('hidden');
        checkin.innerHTML = '';
      }
    }

    const warnBox = $('#home-warnings');
    if (warnings.length) {
      warnBox.classList.remove('hidden');
      warnBox.innerHTML = `<strong>${t('limitWarn')}</strong><div class="stack" style="margin-top:8px">${warnings.map((w) => `<div class="badge warn">${escapeHtml(w)}</div>`).join('')}</div>`;
    } else {
      warnBox.classList.add('hidden');
      warnBox.innerHTML = '';
    }

    paintSetupHome();
    paintGuideHome();

    const list = $('#home-recent');
    const recent = entries.slice(0, 6);
    if (!recent.length) {
      list.innerHTML = `<div class="empty-state">${emptyIllustration()}<strong>${t('statusEmpty')}</strong><div class="muted">${t('noEntriesHint')}</div><button type="button" class="btn accent" id="empty-add" style="margin-top:12px">${t('emptyCta')}</button></div>`;
      const emptyAdd = $('#empty-add', list);
      if (emptyAdd) emptyAdd.addEventListener('click', () => openEntryModal(null));
      return;
    }
    list.innerHTML = recent.map(entryCard).join('');
    bindEntryActions(list);
  }

  function entryCard(e) {
    const typeClass = e.type === 'income' ? 'income' : 'expense';
    const classBit = e.type === 'expense' && e.classification ? ` · ${classLabel(e.classification)}` : '';
    const byBit = e.memberName ? `<div class="sub added-by">${escapeHtml(t('addedBy'))} ${escapeHtml(e.memberName)}</div>` : '';
    return `<article class="entry-item" data-id="${escapeHtml(e.id)}">
      <div class="meta">
        <div class="title selectable">${escapeHtml(catLabel(e.categoryId, state.lang))}</div>
        <div class="sub selectable">${escapeHtml(e.date)}${e.note ? ' · ' + escapeHtml(e.note) : ''}${escapeHtml(classBit)}</div>
        ${byBit}
      </div>
      <div class="amt ${typeClass} selectable">${signedMoney(e.type, e.amount)}</div>
      <div class="entry-actions">
        <button type="button" class="btn ghost" data-action="edit" aria-label="${t('edit')}">${t('edit')}</button>
        <button type="button" class="btn ghost" data-action="duplicate" aria-label="${t('duplicateEntry')}">${t('duplicateEntry')}</button>
        <button type="button" class="btn danger" data-action="delete" aria-label="${t('delete')}">${t('delete')}</button>
      </div>
    </article>`;
  }

  function duplicateEntry(id) {
    const e = state.entries.find((x) => x.id === id && !x.deleted);
    if (!e) {
      toast(t('entryGone'));
      return;
    }
    editId = null;
    entryDraft = {
      type: e.type,
      amount: String(toDisplayAmount(e.amount)),
      categoryId: e.categoryId,
      date: todayISO(),
      note: e.note || '',
      classification: e.classification || '',
      payMethod: e.payMethod || '',
    };
    $('#modal-title').textContent = t('addEntry');
    $('#modal-body').innerHTML = renderEntryForm();
    bindEntryForm($('#modal-body'));
    associateLabels($('#modal-body'));
    openModal();
    const amount = $('#entry-amount');
    if (amount) requestAnimationFrame(() => amount.focus());
  }

  function bindEntryActions(root) {
    root.querySelectorAll('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.closest('[data-id]').dataset.id;
        if (btn.dataset.action === 'edit') openEntryModal(id);
        if (btn.dataset.action === 'duplicate') duplicateEntry(id);
        if (btn.dataset.action === 'delete') deleteEntry(id);
      });
    });
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderHistory() {
    const monthSel = $('#history-month');
    const catSel = $('#history-category');
    const months = [...new Set(liveList().map((e) => Store.monthKey(e.date)).filter(Boolean))].sort().reverse();
    if (!months.includes(currentYM())) months.unshift(currentYM());
    const selectedMonth = monthSel.dataset.ready === '1' ? monthSel.value : currentYM();
    monthSel.innerHTML = `<option value="">${t('allMonths')}</option>` + months.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(gregorianMonthLabel(m))}</option>`).join('');
    monthSel.value = selectedMonth === '' || months.includes(selectedMonth) ? selectedMonth : currentYM();
    monthSel.dataset.ready = '1';
    const scopeBox = $('#history-scope');
    if (scopeBox && !scopeBox.dataset.ready) {
      scopeBox.innerHTML = scopeChips('history-scope-chips');
      scopeBox.dataset.ready = '1';
    }
    if (scopeBox) {
      scopeBox.querySelectorAll('[data-scope]').forEach((btn) => {
        btn.setAttribute('aria-pressed', historyScope === btn.dataset.scope ? 'true' : 'false');
        btn.onclick = () => { historyScope = btn.dataset.scope; historyPage = 0; renderHistory(); };
      });
    }

    const cats = window.BUDGET_CATEGORIES;
    const selectedCat = catSel.value || '';
    catSel.innerHTML = `<option value="">${t('filterCategory')}</option>` + cats.map((c) => `<option value="${c.id}">${state.lang === 'ru' ? c.ru : c.he}</option>`).join('');
    catSel.value = selectedCat;

    const memberSel = $('#history-member');
    if (memberSel) {
      const selectedMember = memberSel.value || '';
      const members = liveMembers();
      memberSel.innerHTML = `<option value="">${t('allMembers')}</option>` + members.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name || roleLabel(m.role))}</option>`).join('');
      memberSel.value = selectedMember;
      memberSel.classList.toggle('hidden', !members.length);
    }

    let list = liveList().sort((a, b) => (a.date < b.date ? 1 : -1));
    if (monthSel.value) list = list.filter((e) => Store.monthKey(e.date) === monthSel.value);
    if (catSel.value) list = list.filter((e) => e.categoryId === catSel.value);
    if (memberSel && memberSel.value) list = list.filter((e) => e.memberId === memberSel.value);
    list = list.filter((e) => matchesScope(e, historyScope));

    const box = $('#history-list');
    if (!list.length) {
      historyPage = 0;
      box.innerHTML = `<div class="empty">${t('noEntries')}</div>`;
      return;
    }
    const limit = Math.max(HISTORY_PAGE, (historyPage + 1) * HISTORY_PAGE);
    const slice = list.slice(0, limit);
    box.innerHTML = slice.map(entryCard).join('')
      + (slice.length < list.length
        ? `<button type="button" class="btn block" id="history-more">${t('historyMore')} (${slice.length}/${list.length})</button>`
        : '');
    bindEntryActions(box);
    const more = $('#history-more', box);
    if (more) {
      more.addEventListener('click', () => {
        historyPage += 1;
        renderHistory();
      });
    }
  }

  function destroyCharts() {
    if (charts.cat) {
      charts.cat.destroy();
      charts.cat = null;
    }
    if (charts.mom) {
      charts.mom.destroy();
      charts.mom = null;
    }
  }

  function renderReports() {
    destroyCharts();
    const ym = currentYM();
    const reportSel = $('#report-member');
    if (reportSel) {
      const selected = reportSel.value || '';
      const members = liveMembers();
      reportSel.innerHTML = `<option value="">${t('allMembers')}</option>` + members.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name || roleLabel(m.role))}</option>`).join('');
      reportSel.value = selected;
      reportSel.classList.toggle('hidden', !members.length);
    }
    const reportMember = (reportSel && reportSel.value) || '';
    const monthEntriesList = monthEntries(ym).filter((e) => e.type === 'expense' && !(window.isTransferCategory && window.isTransferCategory(e.categoryId)) && matchesMember(e, reportMember) && matchesScope(e, historyScope));
    const byCat = {};
    monthEntriesList.forEach((e) => {
      byCat[e.categoryId] = (byCat[e.categoryId] || 0) + Number(e.amount);
    });
    const labels = Object.keys(byCat).map((id) => catLabel(id, state.lang));
    const values = Object.values(byCat);
    const catCanvas = $('#chart-category');
    const momCanvas = $('#chart-mom');
    const emptyCat = $('#chart-category-empty');
    const emptyMom = $('#chart-mom-empty');

    if (!values.length || typeof Chart === 'undefined') {
      catCanvas.classList.add('hidden');
      emptyCat.classList.remove('hidden');
    } else {
      emptyCat.classList.add('hidden');
      catCanvas.classList.remove('hidden');
      charts.cat = new Chart(catCanvas, {
        type: 'doughnut',
        data: {
          labels,
          datasets: [{
            data: values,
            backgroundColor: palette(values.length),
            borderWidth: 0,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 } } } },
        },
      });
    }

    const monthMap = {};
    liveList().forEach((e) => {
      if (window.isTransferCategory && window.isTransferCategory(e.categoryId)) return;
      if (!matchesMember(e, reportMember) || !matchesScope(e, historyScope)) return;
      const k = Store.monthKey(e.date);
      if (!monthMap[k]) monthMap[k] = { income: 0, expense: 0 };
      monthMap[k][e.type === 'income' ? 'income' : 'expense'] += Number(e.amount);
    });
    const keys = Object.keys(monthMap).sort().slice(-6);
    if (!keys.length || typeof Chart === 'undefined') {
      momCanvas.classList.add('hidden');
      emptyMom.classList.remove('hidden');
    } else {
      emptyMom.classList.add('hidden');
      momCanvas.classList.remove('hidden');
      charts.mom = new Chart(momCanvas, {
        type: 'bar',
        data: {
          labels: keys.map((k) => gregorianMonthLabel(k)),
          datasets: [
            { label: t('income'), data: keys.map((k) => monthMap[k].income), backgroundColor: '#1f7a4d' },
            { label: t('expenses'), data: keys.map((k) => monthMap[k].expense), backgroundColor: '#a33b3b' },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: { y: { beginAtZero: true } },
          plugins: { legend: { position: 'bottom' } },
        },
      });
    }

    const classBox = $('#class-report');
    if (classBox) {
      const summary = Store.classificationSummary(state, ym, reportMember);
      const rows = [
        ['mitzvah', t('classMitzvah')],
        ['essential', t('classEssential')],
        ['useful', t('classUseful')],
        ['luxury', t('classLuxury')],
        ['unset', t('classUnset')],
      ];
      const total = rows.reduce((s, [k]) => s + Number(summary[k] || 0), 0);
      if (!total) {
        classBox.innerHTML = `<div class="empty">${t('emptyChart')}</div>`;
      } else {
        classBox.innerHTML = rows
          .map(([k, label]) => {
            const v = Number(summary[k] || 0);
            const pct = total ? Math.min(100, Math.round((v / total) * 100)) : 0;
            return `<div class="kv"><span>${escapeHtml(label)}</span><strong class="money" dir="ltr">${moneyText(v)} · ${pct}%</strong></div>
              <div class="progress"><span style="width:${pct}%"></span></div>`;
          })
          .join('');
      }
    }

    const foodBox = $('#food-report');
    if (foodBox && window.BudgetGuide) {
      const food = window.BudgetGuide.foodPerPerson(state, ym);
      foodBox.innerHTML = `<div class="kv"><span>${t('foodWeek')}</span><strong class="money" dir="ltr">${moneyText(food.weekly)}</strong></div>
        <div class="muted">${food.people} · ${moneyText(food.spent)}</div>`;
    }
    const payBox = $('#pay-report');
    if (payBox && window.BudgetGuide) {
      const split = window.BudgetGuide.paySplit(state, ym);
      payBox.innerHTML = ['cash', 'bank', 'credit'].map((key) => `<div class="kv"><span>${t(key === 'cash' ? 'payCash' : key === 'bank' ? 'payBank' : 'payCredit')}</span><strong>${moneyText(split[key])}</strong></div>`).join('');
    }
    const reportPanel = $('#report-member') && $('#report-member').closest('.panel');
    if (reportPanel && !$('#report-scope', reportPanel)) reportPanel.insertAdjacentHTML('beforeend', scopeChips('report-scope'));
    const reportScope = $('#report-scope');
    if (reportScope) {
      reportScope.querySelectorAll('[data-scope]').forEach((btn) => {
        btn.setAttribute('aria-pressed', historyScope === btn.dataset.scope ? 'true' : 'false');
        btn.onclick = () => { historyScope = btn.dataset.scope; renderReports(); };
      });
    }
    const reportShare = $('#reports-share-bar');
    if (reportShare) {
      reportShare.innerHTML = copyShareButtons({ copyId: 'reports-copy', shareId: 'reports-share' });
      bindCopyShare(reportShare, () => reportsSummaryText(), { copyId: 'reports-copy', shareId: 'reports-share', title: t('navReports') });
    }
  }

  function palette(n) {
    const base = ['#0b4f5c', '#b8892d', '#1f7a4d', '#a33b3b', '#3d6b7a', '#c4a35a', '#5b8c5a', '#7a4e2d', '#4a6fa5', '#8c5a7a'];
    const out = [];
    for (let i = 0; i < n; i++) out.push(base[i % base.length]);
    return out;
  }

  function renderMore() {
    const box = $('#more-grid');
    const tools = [
      { id: 'maaser', title: t('maaserTitle'), sub: '10% / 20%' },
      { id: 'plans', title: t('plansTitle'), sub: t('planned') + ' / ' + t('actual') },
      { id: 'funds', title: t('fundsTitle'), sub: t('yearlyFund') },
      { id: 'debts', title: t('debtsTitle'), sub: t('netWorth') },
      { id: 'holidays', title: t('holidaysTitle'), sub: t('planned') + ' / ' + t('actual') },
      { id: 'gemach', title: t('gemachTitle'), sub: t('gemachOwed') + ' / ' + t('gemachLent') },
      { id: 'goals', title: t('goalsTitle'), sub: t('progress') },
      { id: 'limits', title: t('limitsTitle'), sub: t('limitWarn') },
      { id: 'recurring', title: t('recurringTitle'), sub: t('applyRecurring') },
      { id: 'settings', title: t('settingsTitle'), sub: 'JSON / CSV / Excel' },
      { id: 'household', title: t('householdTitle'), sub: t('householdSub') },
      { id: 'activity', title: t('activityTitle'), sub: t('activitySub') },
      { id: 'checkin', title: t('checkinTitle'), sub: t('checkinSub') },
      { id: 'yearly', title: t('yearlyTitle'), sub: t('yearlyHint') },
      { id: 'bills', title: t('confirmBills'), sub: t('confirmBillsHint') },
      { id: 'csv', title: t('csvTitle'), sub: t('csvHint') },
      { id: 'snapshot', title: t('snapshotTitle'), sub: t('setupEstimate') },
      { id: 'meeting', title: t('meetingTitle'), sub: t('meetingHint') },
      { id: 'wishes', title: t('wishesTitle'), sub: t('wishWait') },
      { id: 'docs', title: t('docsTitle'), sub: t('docsProgress') },
      { id: 'split', title: t('splitTitle'), sub: t('splitHint') },
      { id: 'learn', title: t('learnTitle'), sub: t('learnHint') },
      { id: 'exercise', title: t('exerciseTitle'), sub: t('exerciseHint') },
      { id: 'forms', title: t('formsTitle'), sub: t('formsHint') },
    ];
    box.innerHTML = tools
      .map(
        (tool) => `<button type="button" class="tool-card" data-tool="${tool.id}" aria-label="${escapeHtml(tool.title)}">
        ${toolIcon(tool.id)}
        <strong>${escapeHtml(tool.title)}</strong>
        <span>${escapeHtml(tool.sub)}</span>
      </button>`
      )
      .join('');
    box.querySelectorAll('[data-tool]').forEach((btn) => {
      btn.addEventListener('click', () => openMorePanel(btn.dataset.tool));
    });
  }

  function openMorePanel(id) {
    morePanel = id;
    const body = $('#modal-body');
    const title = $('#modal-title');
    if (id === 'maaser') {
      title.textContent = t('maaserTitle');
      body.innerHTML = renderMaaser();
      bindMaaser(body);
    } else if (id === 'plans') {
      title.textContent = t('plansTitle');
      body.innerHTML = renderPlans();
      bindPlans(body);
    } else if (id === 'funds') {
      title.textContent = t('fundsTitle');
      body.innerHTML = renderFunds();
      bindFunds(body);
    } else if (id === 'debts') {
      title.textContent = t('debtsTitle');
      body.innerHTML = renderDebts();
      bindDebts(body);
    } else if (id === 'holidays') {
      title.textContent = t('holidaysTitle');
      body.innerHTML = renderHolidays();
      bindHolidays(body);
    } else if (id === 'gemach') {
      title.textContent = t('gemachTitle');
      body.innerHTML = renderGemach();
      bindGemach(body);
    } else if (id === 'goals') {
      title.textContent = t('goalsTitle');
      body.innerHTML = renderGoals();
      bindGoals(body);
    } else if (id === 'limits') {
      title.textContent = t('limitsTitle');
      body.innerHTML = renderLimits();
      bindLimits(body);
    } else if (id === 'recurring') {
      title.textContent = t('recurringTitle');
      body.innerHTML = renderRecurring();
      bindRecurring(body);
    } else if (id === 'settings') {
      title.textContent = t('settingsTitle');
      body.innerHTML = renderSettings();
      bindSettings(body);
    } else if (id === 'household') {
      title.textContent = t('householdTitle');
      body.innerHTML = renderHousehold();
      bindHousehold(body);
    } else if (id === 'activity') {
      title.textContent = t('activityTitle');
      body.innerHTML = renderActivity();
    } else if (id === 'checkin') {
      title.textContent = t('checkinTitle');
      body.innerHTML = renderCheckin();
      bindCheckin(body);
    } else if (id === 'yearly') {
      title.textContent = t('yearlyTitle');
      body.innerHTML = renderYearly();
      bindYearly(body);
    } else if (id === 'bills') {
      title.textContent = t('confirmBills');
      body.innerHTML = renderBills();
      bindBills(body);
    } else if (id === 'csv') {
      title.textContent = t('csvTitle');
      body.innerHTML = renderCsv();
      bindCsv(body);
    } else if (id === 'snapshot') {
      title.textContent = t('snapshotTitle');
      body.innerHTML = renderSnapshot();
    } else if (id === 'meeting') {
      const row = (state.meetings && state.meetings[currentYM()]) || {};
      if (!meetingStep) meetingStep = row.step >= 5 ? 4 : Math.min(4, Number(row.step) || 0);
      title.textContent = t('meetingTitle');
      body.innerHTML = renderMeeting();
      bindMeeting(body);
    } else if (id === 'wishes') {
      title.textContent = t('wishesTitle');
      body.innerHTML = renderWishes();
      bindWishes(body);
    } else if (id === 'docs') {
      title.textContent = t('docsTitle');
      body.innerHTML = renderDocs();
      bindDocs(body);
    } else if (id === 'split') {
      title.textContent = t('splitTitle');
      body.innerHTML = renderSplit();
      bindSplit(body);
    } else if (id === 'learn') {
      title.textContent = t('learnTitle');
      body.innerHTML = renderLearn();
      bindLearn(body);
    } else if (id === 'exercise') {
      title.textContent = t('exerciseTitle');
      body.innerHTML = renderExercises();
      bindExercises(body);
    } else if (id === 'forms') {
      title.textContent = t('formsTitle');
      body.innerHTML = renderForms();
      bindForms(body);
    }
    associateLabels(body);
    openModal();
  }

  function renderMaaser() {
    const mode = 'month';
    const ym = currentYM();
    const year = String(new Date().getFullYear());
    const monthSum = Store.maaserSummary(state, ym, 'month');
    const yearSum = Store.maaserSummary(state, year, 'year');
    return `
      <div class="field">
        <label>${t('maaserRate')}</label>
        <div class="type-toggle" id="maaser-rate">
          <button type="button" class="income" data-rate="0.1" aria-pressed="${state.maaserRate === 0.1}">${t('maaserTen')}</button>
          <button type="button" class="expense" data-rate="0.2" aria-pressed="${state.maaserRate === 0.2}">${t('maaserChomesh')}</button>
        </div>
      </div>
      <div class="panel" style="box-shadow:none;margin:0">
        <h2>${t('thisMonth')}</h2>
        <div class="kv"><span>${t('maaserIncome')}</span><strong>${money(monthSum.income)}</strong></div>
        <div class="kv"><span>${t('maaserGiven')}</span><strong>${money(monthSum.given)}</strong></div>
        <div class="kv"><span>${t('maaserDue')}</span><strong>${money(monthSum.due)}</strong></div>
      </div>
      <div class="panel" style="box-shadow:none;margin:12px 0 0">
        <h2>${t('thisYear')}</h2>
        <div class="kv"><span>${t('maaserIncome')}</span><strong>${money(yearSum.income)}</strong></div>
        <div class="kv"><span>${t('maaserGiven')}</span><strong>${money(yearSum.given)}</strong></div>
        <div class="kv"><span>${t('maaserDue')}</span><strong>${money(yearSum.due)}</strong></div>
      </div>`;
  }

  function bindMaaser(root) {
    root.querySelectorAll('[data-rate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.maaserRate = Number(btn.dataset.rate);
        persist({ settings: 'maaser' });
        openMorePanel('maaser');
      });
    });
  }

  function renderHolidays() {
    const year = hebrewYearOf(todayISO());
    const gregYear = new Date().getFullYear();
    return `<div class="stack">${window.HOLIDAY_PRESETS.map((h) => {
      const plan = state.holidays.find((x) => x.id === h.id && Number(x.year) === year)
        || state.holidays.find((x) => x.id === h.id && Number(x.year) === gregYear)
        || { planned: 0 };
      const yearlyKey = yearlyKeyForHoliday(h.id);
      const choice = yearlyKey && window.BudgetGuide ? window.BudgetGuide.yearlyChoice(state, yearlyKey) : null;
      const planned = choice ? (choice.on ? choice.amount : 0) : (Number(plan.planned) || 0);
      const catIds = window.holidayCategoryIds ? window.holidayCategoryIds(h) : new Set([h.categoryId]);
      const actual = liveList()
        .filter((e) => e.type === 'expense' && catIds.has(e.categoryId) && hebrewYearOf(e.date) === year)
        .reduce((s, e) => s + Number(e.amount), 0);
      const rem = planned - actual;
      const pct = planned ? Math.min(100, Math.round((actual / planned) * 100)) : 0;
      return `<div class="panel" style="box-shadow:none;margin:0">
        <div class="row-between"><strong>${state.lang === 'ru' ? h.ru : h.he}</strong><span class="badge">${choice && !choice.on ? t('holidayOff') : year}</span></div>
        <div class="field" style="margin-top:10px">
          <label>${t('planned')}</label>
          <input type="number" min="0" inputmode="decimal" data-holiday="${escapeHtml(h.id)}" data-shown-amount="${escapeHtml(String(planned))}" ${moneyFieldAttrs(planned)} />
        </div>
        <div class="kv"><span>${t('actual')}</span><strong>${money(actual)}</strong></div>
        <div class="kv"><span>${t('remaining')}</span><strong>${money(rem)}</strong></div>
        <div class="progress ${actual > planned && planned ? 'warn' : ''}"><span style="width:${pct}%"></span></div>
      </div>`;
    }).join('')}<button type="button" class="btn primary block" id="save-holidays">${t('save')}</button></div>`;
  }

  function bindHolidays(root) {
    $('#save-holidays', root).addEventListener('click', () => {
      const year = hebrewYearOf(todayISO());
      root.querySelectorAll('[data-holiday]').forEach((input) => {
        const id = input.dataset.holiday;
        const preset = window.HOLIDAY_PRESETS.find((h) => h.id === id);
        let row = state.holidays.find((h) => h.id === id && Number(h.year) === year)
          || state.holidays.find((h) => h.id === id && Number(h.year) === new Date().getFullYear());
        const nextAmount = Math.max(0, readMoneyInput(input));
        const shownAmount = Number(input.dataset.shownAmount);
        const unchanged = Number.isFinite(shownAmount) && Math.abs(nextAmount - shownAmount) < 0.001;
        if (unchanged) return;
        if (!row) {
          row = { id, categoryId: preset.categoryId, year, planned: 0 };
          state.holidays.push(row);
        }
        row.categoryId = preset.categoryId;
        row.year = year;
        row.planned = nextAmount;
        row.updatedAt = new Date().toISOString();
        const yearlyKey = yearlyKeyForHoliday(id);
        if (yearlyKey) syncYearlyAmount(yearlyKey, row.planned, row.updatedAt, false);
      });
      persist();
      toast(t('saved'));
      openMorePanel('holidays');
    });
  }

  function renderGemach() {
    const items = (state.gemachs || []).filter((g) => !g.deleted);
    return `
      <form id="gemach-form" class="panel" style="box-shadow:none;margin:0 0 12px">
        <div class="field"><label>${t('gemachPerson')}</label><input name="person" required /></div>
        <div class="field"><label>${t('direction')}</label>
          <select name="direction">
            <option value="owed">${t('gemachOwed')}</option>
            <option value="lent">${t('gemachLent')}</option>
          </select>
        </div>
        <div class="field"><label>${t('initialAmount')}</label><input name="amount" type="number" min="1" required inputmode="decimal" /></div>
        <div class="field"><label>${t('noteShort')}</label><input name="note" /></div>
        <button class="btn primary block" type="submit">${t('gemachAdd')}</button>
      </form>
      <div class="stack" id="gemach-list">${items.length ? items.map(gemachCard).join('') : `<div class="empty muted">${t('noEntries')}</div>`}</div>`;
  }

  function gemachCard(g) {
    const paid = (g.repayments || []).reduce((s, r) => s + Number(r.amount), 0);
    const bal = Number(g.amount) - paid;
    return `<div class="panel" style="box-shadow:none;margin:0" data-gemach="${escapeHtml(g.id)}">
      <div class="row-between"><strong>${escapeHtml(g.person)}</strong><span class="badge">${g.direction === 'owed' ? t('gemachOwed') : t('gemachLent')}</span></div>
      <div class="kv"><span>${t('gemachBalance')}</span><strong>${money(bal)}</strong></div>
      <div class="field"><label>${t('repayment')}</label><input type="number" min="1" inputmode="decimal" data-repay-amount /></div>
      <div class="btn-row">
        <button type="button" class="btn primary" data-repay>${t('gemachRepay')}</button>
        <button type="button" class="btn danger" data-delete-gemach>${t('delete')}</button>
      </div>
    </div>`;
  }

  function bindGemach(root) {
    $('#gemach-form', root).addEventListener('submit', (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      state.gemachs.push({
        id: Store.uid(),
        person: String(fd.get('person') || '').trim(),
        direction: fd.get('direction'),
        amount: readMoneyField(fd.get('amount')),
        note: String(fd.get('note') || ''),
        repayments: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      persist();
      toast(t('saved'));
      openMorePanel('gemach');
    });
    root.querySelectorAll('[data-gemach]').forEach((card) => {
      const id = card.dataset.gemach;
      $('[data-repay]', card).addEventListener('click', () => {
        const amount = readMoneyInput($('[data-repay-amount]', card));
        const g = state.gemachs.find((x) => x.id === id);
        const paid = (g.repayments || []).reduce((s, r) => s + Number(r.amount), 0);
        const remaining = Number(g.amount) - paid;
        if (!(amount > 0) || amount > remaining + 0.001) {
          toast(t('gemachRepayInvalid'));
          return;
        }
        g.repayments = g.repayments || [];
        g.repayments.push({ id: Store.uid(), amount, date: todayISO() });
        g.updatedAt = new Date().toISOString();
        persist();
        toast(t('saved'));
        openMorePanel('gemach');
      });
      $('[data-delete-gemach]', card).addEventListener('click', () => {
        const g = state.gemachs.find((x) => x.id === id);
        if (g) {
          g.deleted = true;
          g.updatedAt = new Date().toISOString();
        }
        persist();
        toast(t('deleted'));
        openMorePanel('gemach');
      });
    });
  }

  function renderGoals() {
    return `
      <form id="goal-form" class="panel" style="box-shadow:none;margin:0 0 12px">
        <div class="field"><label>${t('goalName')}</label><input name="name" required placeholder="..." /></div>
        <div class="field"><label>${t('goalTarget')}</label><input name="target" type="number" min="1" required inputmode="decimal" /></div>
        <div class="field"><label>${t('goalSaved')}</label><input name="saved" type="number" min="0" value="0" inputmode="decimal" /></div>
        <div class="field"><label>${t('goalDate')}</label><input name="targetDate" type="date" /></div>
        <div class="setup-chips">
          <button type="button" class="setup-chip" data-goal-preset="wedding">${t('goalWedding')}</button>
          <button type="button" class="setup-chip" data-goal-preset="bar">${t('goalBar')}</button>
          <button type="button" class="setup-chip" data-goal-preset="flat">${t('goalFlat')}</button>
        </div>
        <button class="btn primary block" type="submit">${t('goalAdd')}</button>
      </form>
      <div class="stack">${(state.goals || []).filter((g) => !g.deleted).map((g) => {
        const pct = g.target ? Math.min(100, Math.round((Number(g.saved) / Number(g.target)) * 100)) : 0;
        return `<div class="panel" style="box-shadow:none;margin:0" data-goal="${escapeHtml(g.id)}">
          <div class="row-between"><strong>${escapeHtml(g.name)}</strong><span>${pct}%</span></div>
          <div class="kv"><span>${t('goalSaved')}</span><strong>${money(g.saved)}</strong></div>
          <div class="kv"><span>${t('goalTarget')}</span><strong>${money(g.target)}</strong></div>
          ${g.targetDate ? `<div class="kv"><span>${t('goalDate')}</span><strong>${escapeHtml(g.targetDate)}</strong></div>` : ''}
          ${goalMonthly(g) ? `<div class="kv"><span>${t('goalMonthly')}</span><strong>${money(goalMonthly(g))}</strong></div>` : ''}
          <div class="progress"><span style="width:${pct}%"></span></div>
          <div class="field"><label>${t('goalSaved')}</label><input type="number" min="0" ${moneyFieldAttrs(Number(g.saved) || 0)} data-goal-saved /></div>
          <div class="btn-row">
            <button type="button" class="btn primary" data-save-goal>${t('save')}</button>
            <button type="button" class="btn danger" data-del-goal>${t('delete')}</button>
          </div>
        </div>`;
      }).join('') || `<div class="empty muted">${t('noEntries')}</div>`}</div>`;
  }

  function bindGoals(root) {
    root.querySelectorAll('[data-goal-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const name = $('#goal-form [name="name"]', root);
        if (name) name.value = btn.textContent;
      });
    });
    $('#goal-form', root).addEventListener('submit', (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      state.goals.push({
        id: Store.uid(),
        name: String(fd.get('name') || '').trim(),
        target: readMoneyField(fd.get('target')),
        saved: readMoneyField(fd.get('saved') || 0),
        targetDate: String(fd.get('targetDate') || ''),
        monthly: 0,
        updatedAt: new Date().toISOString(),
      });
      const added = state.goals[state.goals.length - 1];
      added.monthly = goalMonthly(added);
      persist();
      toast(t('saved'));
      openMorePanel('goals');
    });
    root.querySelectorAll('[data-goal]').forEach((card) => {
      const id = card.dataset.goal;
      $('[data-save-goal]', card).addEventListener('click', () => {
        const g = state.goals.find((x) => x.id === id);
        g.saved = readMoneyInput($('[data-goal-saved]', card));
        g.updatedAt = new Date().toISOString();
        persist();
        toast(t('saved'));
        openMorePanel('goals');
      });
      $('[data-del-goal]', card).addEventListener('click', () => {
        const g = state.goals.find((x) => x.id === id);
        if (g) {
          g.deleted = true;
          g.updatedAt = new Date().toISOString();
        }
        persist();
        toast(t('deleted'));
        openMorePanel('goals');
      });
    });
  }

  function renderLimits() {
    const ym = currentYM();
    const expenseCats = window.BUDGET_CATEGORIES.filter((c) => c.type === 'expense');
    return `<div class="stack">${expenseCats
      .map((c) => {
        const limit = state.limits[c.id] || '';
        const used = Store.categorySpend(state, c.id, ym);
        const over = limit && used > Number(limit);
        return `<div class="panel" style="box-shadow:none;margin:0">
          <div class="row-between"><strong>${escapeHtml(state.lang === 'ru' ? c.ru : c.he)}</strong>${over ? `<span class="badge warn">${t('overdue')}</span>` : ''}</div>
          <div class="kv"><span>${t('limitUsed')}</span><strong>${money(used)}</strong></div>
          <div class="field"><label>${t('limitAmount')}</label><input type="number" min="0" inputmode="decimal" data-limit="${escapeHtml(c.id)}" ${limit === '' ? 'value=""' : moneyFieldAttrs(Number(limit) || 0)} placeholder="0" /></div>
        </div>`;
      })
      .join('')}<button type="button" class="btn primary block" id="save-limits">${t('save')}</button></div>`;
  }

  function bindLimits(root) {
    $('#save-limits', root).addEventListener('click', () => {
      root.querySelectorAll('[data-limit]').forEach((input) => {
        const v = readMoneyInput(input);
        if (!v) delete state.limits[input.dataset.limit];
        else state.limits[input.dataset.limit] = v;
      });
      persist({ settings: 'limits' });
      toast(t('saved'));
      openMorePanel('limits');
    });
  }

  function renderRecurring() {
    return `
      <form id="recurring-form" class="panel" style="box-shadow:none;margin:0 0 12px">
        <div class="field"><label>${t('category')}</label><select name="categoryId">${categoryOptions('expense')}</select></div>
        <div class="field"><label>${t('amount')}</label><input name="amount" type="number" min="1" required inputmode="decimal" /></div>
        <div class="field"><label>${t('dayOfMonth')}</label><input name="day" type="number" min="1" max="28" value="1" required /></div>
        <div class="field"><label>${t('noteShort')}</label><input name="note" /></div>
        <button class="btn primary block" type="submit">${t('recurringAdd')}</button>
      </form>
      <div class="stack">${(state.recurring || []).filter((r) => !r.deleted)
        .map(
          (r) => `<div class="panel" style="box-shadow:none;margin:0" data-recurring="${escapeHtml(r.id)}">
          <strong>${escapeHtml(catLabel(r.categoryId, state.lang))}</strong>
          <div class="sub muted">${money(r.amount)} · ${t('dayOfMonth')} ${escapeHtml(String(Number(r.day) || 1))}</div>
          <button type="button" class="btn danger" data-del-recurring style="margin-top:8px">${t('delete')}</button>
        </div>`
        )
        .join('') || `<div class="empty muted">${t('noEntries')}</div>`}</div>
      <button type="button" class="btn accent block" id="apply-recurring" style="margin-top:12px">${t('applyRecurring')}</button>`;
  }

  function categoryOptions(type) {
    return groupedCategoryOptions(type);
  }

  function groupedCategoryOptions(type) {
    const list = (window.categoriesForPicker || ((typ) => window.BUDGET_CATEGORIES.filter((c) => !typ || c.type === typ)))(type, false, { showPocket: !!state.pocketMoney });
    const groups = {};
    list.forEach((c) => {
      groups[c.group] = groups[c.group] || [];
      groups[c.group].push(c);
    });
    const order = (window.categoryGroupOrder ? window.categoryGroupOrder() : Object.keys(groups)).filter((g) => groups[g]);
    return order.map((g) => {
      const gLabel = window.CATEGORY_GROUPS[g] ? (state.lang === 'ru' ? window.CATEGORY_GROUPS[g].ru : window.CATEGORY_GROUPS[g].he) : g;
      const opts = groups[g].map((c) => `<option value="${c.id}">${escapeHtml(state.lang === 'ru' ? c.ru : c.he)}</option>`).join('');
      return `<optgroup label="${escapeHtml(gLabel)}">${opts}</optgroup>`;
    }).join('');
  }

  function urgencyLabel(n) {
    const row = (window.DEBT_URGENCY || []).find((u) => u.id === Number(n));
    if (!row) return String(n);
    return state.lang === 'ru' ? row.ru : row.he;
  }

  function debtKindLabel(kind) {
    if (kind === 'gemach') return t('debtGemach');
    if (kind === 'credit') return t('debtCredit');
    if (kind === 'overdue') return t('debtOverdue');
    if (kind === 'other') return t('debtOther');
    if (kind === 'rent') return t('debtRent');
    if (kind === 'electric') return t('debtElectric');
    if (kind === 'tuition') return t('debtTuition');
    if (kind === 'store') return t('debtStore');
    if (kind === 'checks') return t('debtChecks');
    if (kind === 'installments') return t('debtInstallments');
    return t('debtBank');
  }

  const DEBT_KIND_ORDER = ['gemach', 'bank', 'credit', 'overdue', 'rent', 'electric', 'tuition', 'store', 'checks', 'installments', 'other'];

  function renderFunds() {
    const funds = state.funds || { yearlyMonthly: 0, multiYearMonthly: 0 };
    return `
      <form id="funds-form" class="stack">
        <div class="field"><label>${t('yearlyFund')}</label>
          <input name="yearlyMonthly" type="number" min="0" step="0.01" ${moneyFieldAttrs(funds.yearlyMonthly || 0)} /></div>
        <div class="field"><label>${t('fundBalance')}</label>
          <input name="yearlySetAside" type="number" min="0" step="0.01" ${moneyFieldAttrs(funds.yearlySetAside || 0)} /></div>
        <p class="muted">${t('fundHint')}</p>
        <div class="field"><label>${t('multiYearFund')}</label>
          <input name="multiYearMonthly" type="number" min="0" step="0.01" ${moneyFieldAttrs(funds.multiYearMonthly || 0)} /></div>
        <div class="field"><label>${t('reserveFund')}</label>
          <input name="reserveMonthly" type="number" min="0" step="0.01" ${moneyFieldAttrs(funds.reserveMonthly || 0)} /></div>
        <p class="muted">${t('mesilaNoteYearly')}</p>
        <button type="submit" class="btn primary block">${t('save')}</button>
      </form>`;
  }

  function bindFunds(root) {
    $('#funds-form', root).addEventListener('submit', (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      state.funds = {
        yearlyMonthly: Math.max(0, readNamedMoney(ev.target, 'yearlyMonthly')),
        multiYearMonthly: Math.max(0, readNamedMoney(ev.target, 'multiYearMonthly')),
        reserveMonthly: Math.max(0, readNamedMoney(ev.target, 'reserveMonthly')),
        yearlySetAside: Math.max(0, readNamedMoney(ev.target, 'yearlySetAside')),
        yearlyDepositMonth: (state.funds && state.funds.yearlyDepositMonth) || '',
      };
      persist({ settings: 'funds' });
      toast(t('saved'));
      openMorePanel('funds');
    });
  }

  function lastMonthPlanCandidates() {
    const prev = prevMonthKey(currentYM());
    const spent = {};
    Store.entriesForMonth(state, prev).forEach((e) => {
      if (e.deleted || e.type !== 'expense') return;
      if (window.isTransferCategory && window.isTransferCategory(e.categoryId)) return;
      spent[e.categoryId] = (spent[e.categoryId] || 0) + Number(e.amount || 0);
    });
    return Object.keys(spent)
      .map((categoryId) => {
        const amount = Store.clampAmount ? Store.clampAmount(spent[categoryId]) : Math.round(spent[categoryId] * 100) / 100;
        const current = state.plans && state.plans[categoryId] && !state.plans[categoryId].deleted
          ? Number(state.plans[categoryId].amount || 0)
          : 0;
        return { categoryId, amount, current, changed: !(current > 0 && Math.abs(current - amount) < 0.001) };
      })
      .filter((row) => row.amount > 0)
      .sort((a, b) => b.amount - a.amount);
  }

  function renderPlans() {
    const ym = currentYM();
    const year = String(new Date().getFullYear());
    const rows = Store.plannedVsActual(state, ym, year);
    const catOpts = groupedCategoryOptions('expense') + groupedCategoryOptions('income');
    return `
      <button type="button" class="btn block" id="copy-last-month-plans">${t('copyLastMonthPlans')}</button>
      <form id="plan-form" class="panel" style="box-shadow:none;margin:12px 0">
        <div class="field"><label>${t('category')}</label><select name="categoryId" id="plan-category" required>${catOpts}</select></div>
        <div class="field"><label>${t('frequency')}</label>
          <select name="frequency" id="plan-frequency"><option value="monthly">${t('freqMonthly')}</option><option value="yearly">${t('freqYearly')}</option></select></div>
        <div class="field"><label>${t('planned')}</label><input name="amount" type="number" min="0.01" step="0.01" required /></div>
        <button type="submit" class="btn primary block">${t('save')}</button>
      </form>
      <div class="stack">${rows.map((r) => `
        <div class="panel" style="box-shadow:none;margin:0" data-plan="${escapeHtml(r.categoryId)}">
          <div class="row-between"><strong class="selectable">${escapeHtml(catLabel(r.categoryId, state.lang))}</strong>
            <span class="badge">${r.frequency === 'yearly' ? t('freqYearly') : t('freqMonthly')}</span></div>
          <div class="kv"><span>${t('planned')}</span><strong class="money selectable" dir="ltr">${moneyText(r.planned)}</strong></div>
          <div class="kv"><span>${t('actual')}</span><strong class="money selectable" dir="ltr">${moneyText(r.actual)}</strong></div>
          <div class="kv"><span>${t('remaining')}</span><strong class="money selectable" dir="ltr">${moneyText(r.remaining)}</strong></div>
          <div class="progress ${r.actual > r.planned ? 'warn' : ''}"><span style="width:${r.planned ? Math.min(100, Math.round((r.actual / r.planned) * 100)) : 0}%"></span></div>
          <button type="button" class="btn danger" data-del-plan="${escapeHtml(r.categoryId)}" style="margin-top:8px">${t('delete')}</button>
        </div>`).join('') || `<div class="empty muted">${t('noEntries')}</div>`}</div>`;
  }

  function bindPlans(root) {
    const copyPlans = $('#copy-last-month-plans', root);
    if (copyPlans) {
      copyPlans.addEventListener('click', () => {
        const candidates = lastMonthPlanCandidates();
        const changes = candidates.filter((row) => row.changed);
        if (!candidates.length) {
          toast(t('copyLastMonthEmpty'));
          return;
        }
        if (!changes.length) {
          toast(t('copyLastMonthNone'));
          return;
        }
        const preview = changes.slice(0, 8).map((row) => `${catLabel(row.categoryId, state.lang)}: ${moneyText(row.amount)}`).join('\n');
        const more = changes.length > 8 ? `\n… +${changes.length - 8}` : '';
        if (!confirm(`${t('copyLastMonthConfirm')}\n\n${preview}${more}`)) return;
        const now = new Date().toISOString();
        const prevPlans = state.plans ? JSON.parse(JSON.stringify(state.plans)) : {};
        const prevRecurring = state.recurring ? JSON.parse(JSON.stringify(state.recurring)) : [];
        const prevHolidays = state.holidays ? JSON.parse(JSON.stringify(state.holidays)) : [];
        const prevSetup = state.setup ? JSON.parse(JSON.stringify(state.setup)) : {};
        state.plans = state.plans || {};
        changes.forEach((row) => {
          const cat = window.catById && window.catById(row.categoryId);
          const frequency = cat && cat.frequency === 'yearly' ? 'yearly' : 'monthly';
          state.plans[row.categoryId] = {
            amount: row.amount,
            frequency,
            deleted: false,
            updatedAt: now,
          };
          syncLinkedBill(row.categoryId, row.amount);
          const yearlyKey = yearlyKeyForCategory(row.categoryId);
          if (yearlyKey) syncYearlyAmount(yearlyKey, row.amount, now, false);
        });
        if (!persist()) {
          state.plans = prevPlans;
          state.recurring = prevRecurring;
          state.holidays = prevHolidays;
          state.setup = prevSetup;
          return;
        }
        toast(t('copyLastMonthDone').replace('{n}', String(changes.length)));
        openMorePanel('plans');
      });
    }
    const planCat = $('#plan-category', root);
    const planFreq = $('#plan-frequency', root);
    function syncPlanFrequency() {
      const cat = window.catById && window.catById(planCat.value);
      if (planFreq && cat) planFreq.value = cat.frequency === 'yearly' ? 'yearly' : 'monthly';
    }
    if (planCat) {
      planCat.addEventListener('change', syncPlanFrequency);
      syncPlanFrequency();
    }
    $('#plan-form', root).addEventListener('submit', (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const categoryId = String(fd.get('categoryId'));
      const amount = readMoneyField(fd.get('amount'));
      if (!(amount > 0) || !categoryId) {
        toast(t('required'));
        return;
      }
      state.plans = state.plans || {};
      state.plans[categoryId] = {
        amount,
        frequency: fd.get('frequency') === 'yearly' ? 'yearly' : 'monthly',
        updatedAt: new Date().toISOString(),
      };
      syncLinkedBill(categoryId, amount);
      const yearlyKey = yearlyKeyForCategory(categoryId);
      if (yearlyKey) syncYearlyAmount(yearlyKey, amount, state.plans[categoryId].updatedAt, false);
      persist();
      toast(t('saved'));
      openMorePanel('plans');
    });
    root.querySelectorAll('[data-del-plan]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-plan');
        if (state.plans && state.plans[id]) {
          state.plans[id] = { amount: 0, frequency: state.plans[id].frequency, deleted: true, updatedAt: new Date().toISOString() };
        }
        syncLinkedBill(id, 0);
        const yearlyKey = yearlyKeyForCategory(id);
        if (yearlyKey) syncYearlyAmount(yearlyKey, 0, state.plans[id].updatedAt, false);
        persist();
        openMorePanel('plans');
      });
    });
  }

  function renderDebts() {
    const m = Store.mesilaBalances(state, currentYM(), String(new Date().getFullYear()));
    const urgencyOpts = (window.DEBT_URGENCY || [])
      .map((u) => `<option value="${u.id}">${escapeHtml(state.lang === 'ru' ? u.ru : u.he)}</option>`)
      .join('');
    const liveDebts = (state.debts || []).filter((d) => !d.deleted)
      .slice()
      .sort((a, b) => DEBT_KIND_ORDER.indexOf(a.kind) - DEBT_KIND_ORDER.indexOf(b.kind) || Number(a.urgency) - Number(b.urgency));
    const debtCards = DEBT_KIND_ORDER.map((kind) => {
      const rows = liveDebts.filter((d) => d.kind === kind);
      if (!rows.length) return '';
      return `<h4>${escapeHtml(debtKindLabel(kind))}</h4>${rows.map((d) => `
        <div class="panel" style="box-shadow:none;margin:0" data-debt="${escapeHtml(d.id)}">
          <div class="row-between"><strong>${escapeHtml(d.name)}</strong><span class="badge">${escapeHtml(urgencyLabel(d.urgency))}</span></div>
          <div class="kv"><span>${t('debtKind')}</span><strong>${escapeHtml(debtKindLabel(d.kind))}</strong></div>
          <div class="kv"><span>${t('debtBalance')}</span><strong class="money" dir="ltr">${moneyText(d.balance)}</strong></div>
          <div class="kv"><span>${t('debtMonthly')}</span><strong class="money" dir="ltr">${moneyText(d.monthly)}</strong></div>
          <button type="button" class="btn danger" data-del-debt="${escapeHtml(d.id)}" style="margin-top:8px">${t('delete')}</button>
        </div>`).join('')}`;
    }).join('') || `<div class="empty muted">${t('noEntries')}</div>`;
    const gemachRows = (state.gemachs || []).filter((g) => !g.deleted).map((g) => {
      const bal = Store.gemachBalance ? Store.gemachBalance(g) : Number(g.amount || 0);
      return `<div class="panel" style="box-shadow:none;margin:0">
        <div class="row-between"><strong>${escapeHtml(g.person)}</strong><span class="badge">${g.direction === 'owed' ? t('gemachOwed') : t('gemachLent')}</span></div>
        <div class="kv"><span>${t('gemachBalance')}</span><strong class="money" dir="ltr">${moneyText(bal)}</strong></div>
      </div>`;
    }).join('');
    const assetCards = (state.assets || []).filter((a) => !a.deleted)
      .map((a) => `
        <div class="panel" style="box-shadow:none;margin:0" data-asset="${escapeHtml(a.id)}">
          <div class="row-between"><strong>${escapeHtml(a.name)}</strong><strong class="money" dir="ltr">${moneyText(a.value)}</strong></div>
          <button type="button" class="btn danger" data-del-asset="${escapeHtml(a.id)}" style="margin-top:8px">${t('delete')}</button>
        </div>`)
      .join('') || `<div class="empty muted">${t('noEntries')}</div>`;
    const recvCards = (state.receivables || []).filter((r) => !r.deleted)
      .map((r) => `
        <div class="panel" style="box-shadow:none;margin:0" data-recv="${escapeHtml(r.id)}">
          <div class="row-between"><strong>${escapeHtml(r.name)}</strong><strong class="money" dir="ltr">${moneyText(r.amount)}</strong></div>
          <button type="button" class="btn danger" data-del-recv="${escapeHtml(r.id)}" style="margin-top:8px">${t('delete')}</button>
        </div>`)
      .join('') || `<div class="empty muted">${t('noEntries')}</div>`;
    return `
      <div class="panel" style="box-shadow:none;margin:0 0 12px">
        <div class="kv"><span>${t('assetsTitle')}</span><strong class="money" dir="ltr">${moneyText(m.assetsTotal)}</strong></div>
        <div class="kv"><span>${t('liabilitiesTitle')}</span><strong class="money" dir="ltr">${moneyText(m.liabilitiesTotal)}</strong></div>
        <div class="kv"><span>${t('netWorth')}</span><strong class="money" dir="ltr">${moneyText(m.netWorth)}</strong></div>
        <div class="field" style="margin-top:10px"><label>${t('mortgageBalance')}</label>
          <input id="mortgage-balance" type="number" min="0" step="0.01" ${moneyFieldAttrs(state.mortgageBalance || 0)} /></div>
        <button type="button" class="btn primary block" id="save-mortgage">${t('save')}</button>
      </div>
      <h3>${t('debtsTitle')}</h3>
      ${debtPlanHtml()}
      <form id="debt-form" class="panel" style="box-shadow:none;margin:0 0 12px">
        <div class="field"><span class="field-label">${t('debtKind')}</span>
          <input type="hidden" name="kind" id="debt-kind" value="gemach" />
          <div class="setup-chips">${DEBT_KIND_ORDER.map((kind) => `<button type="button" class="setup-chip" data-debt-kind="${kind}" aria-pressed="${kind === 'gemach' ? 'true' : 'false'}">${escapeHtml(debtKindLabel(kind))}</button>`).join('')}</div>
        </div>
        <div class="field"><label>${t('debtName')}</label><input name="name" /></div>
        <div class="field"><label>${t('debtOriginal')}</label><input name="original" type="number" min="0" step="0.01" /></div>
        <div class="field"><label>${t('debtBalance')}</label><input name="balance" type="number" min="0" step="0.01" required /></div>
        <div class="field"><label>${t('debtMonthly')}</label><input name="monthly" type="number" min="0" step="0.01" /></div>
        <div class="field"><label>${t('debtRemaining')}</label><input name="remainingPayments" type="number" min="0" step="1" /></div>
        <div class="field"><label>${t('debtUrgency')}</label><select name="urgency">${urgencyOpts}</select></div>
        <div class="field"><label>${t('noteShort')}</label><input name="note" /></div>
        <button type="submit" class="btn primary block">${t('addDebt')}</button>
      </form>
      <div class="stack" style="margin-bottom:16px">${debtCards}</div>
      <h3>${t('gemachTitle')}</h3>
      <p class="muted">${t('gemachOnDebts')}</p>
      <div class="stack" style="margin-bottom:12px">${gemachRows || `<div class="empty muted">${t('noEntries')}</div>`}</div>
      <button type="button" class="btn block" id="open-gemach-tool" style="margin-bottom:16px">${t('openGemachTool')}</button>
      <h3>${t('assetsTitle')}</h3>
      <form id="asset-form" class="panel" style="box-shadow:none;margin:0 0 12px">
        <div class="field"><label>${t('debtName')}</label><input name="name" required /></div>
        <div class="field"><label>${t('assetValue')}</label><input name="value" type="number" min="0" step="0.01" required /></div>
        <button type="submit" class="btn primary block">${t('addAsset')}</button>
      </form>
      <div class="stack" style="margin-bottom:16px">${assetCards}</div>
      <h3>${t('receivablesTitle')}</h3>
      <form id="recv-form" class="panel" style="box-shadow:none;margin:0 0 12px">
        <div class="field"><label>${t('person')}</label><input name="name" required /></div>
        <div class="field"><label>${t('amount')}</label><input name="amount" type="number" min="0" step="0.01" required /></div>
        <button type="submit" class="btn primary block">${t('addReceivable')}</button>
      </form>
      <div class="stack">${recvCards}</div>`;
  }

  function bindDebts(root) {
    const saveMortgage = $('#save-mortgage', root);
    if (saveMortgage) {
      saveMortgage.addEventListener('click', () => {
        state.mortgageBalance = Math.max(0, readMoneyInput($('#mortgage-balance', root)));
        persist({ settings: 'mortgage' });
        toast(t('saved'));
        openMorePanel('debts');
      });
    }
    root.querySelectorAll('[data-debt-kind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hidden = $('#debt-kind', root);
        if (hidden) hidden.value = btn.dataset.debtKind;
        root.querySelectorAll('[data-debt-kind]').forEach((chip) => chip.setAttribute('aria-pressed', chip === btn ? 'true' : 'false'));
      });
    });
    $('#debt-form', root).addEventListener('submit', (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const balance = readMoneyField(fd.get('balance'));
      const kind = String(fd.get('kind') || 'bank');
      const name = String(fd.get('name') || '').trim() || debtKindLabel(kind);
      if (!(balance >= 0)) {
        toast(t('required'));
        return;
      }
      state.debts = state.debts || [];
      state.debts.push({
        id: Store.uid(),
        kind,
        updatedAt: new Date().toISOString(),
        name,
        original: readMoneyField(fd.get('original')),
        balance,
        monthly: readMoneyField(fd.get('monthly')),
        remainingPayments: Number(fd.get('remainingPayments')) || 0,
        urgency: Number(fd.get('urgency')) || 3,
        note: String(fd.get('note') || ''),
        dueDate: '',
      });
      persist();
      toast(t('saved'));
      openMorePanel('debts');
    });
    const gemachBtn = $('#open-gemach-tool', root);
    if (gemachBtn) gemachBtn.addEventListener('click', () => openMorePanel('gemach'));
    $('#asset-form', root).addEventListener('submit', (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      state.assets = state.assets || [];
      state.assets.push({
        id: Store.uid(),
        name: String(fd.get('name') || ''),
        value: readMoneyField(fd.get('value')),
        exitPoint: '',
        note: '',
        updatedAt: new Date().toISOString(),
      });
      persist();
      toast(t('saved'));
      openMorePanel('debts');
    });
    $('#recv-form', root).addEventListener('submit', (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      state.receivables = state.receivables || [];
      state.receivables.push({
        id: Store.uid(),
        name: String(fd.get('name') || ''),
        amount: readMoneyField(fd.get('amount')),
        dueDate: '',
        note: '',
        updatedAt: new Date().toISOString(),
      });
      persist();
      toast(t('saved'));
      openMorePanel('debts');
    });
    root.querySelectorAll('[data-del-debt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-debt');
        const row = (state.debts || []).find((d) => d.id === id);
        if (row) {
          row.deleted = true;
          row.updatedAt = new Date().toISOString();
        }
        persist();
        openMorePanel('debts');
      });
    });
    root.querySelectorAll('[data-del-asset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-asset');
        const row = (state.assets || []).find((a) => a.id === id);
        if (row) {
          row.deleted = true;
          row.updatedAt = new Date().toISOString();
        }
        persist();
        openMorePanel('debts');
      });
    });
    root.querySelectorAll('[data-del-recv]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-recv');
        const row = (state.receivables || []).find((r) => r.id === id);
        if (row) {
          row.deleted = true;
          row.updatedAt = new Date().toISOString();
        }
        persist();
        openMorePanel('debts');
      });
    });
  }

  function bindRecurring(root) {
    $('#recurring-form', root).addEventListener('submit', (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      state.recurring.push({
        id: Store.uid(),
        categoryId: fd.get('categoryId'),
        amount: readMoneyField(fd.get('amount')),
        day: Number(fd.get('day')),
        note: String(fd.get('note') || ''),
        updatedAt: new Date().toISOString(),
      });
      persist();
      toast(t('saved'));
      openMorePanel('recurring');
    });
    root.querySelectorAll('[data-del-recurring]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.closest('[data-recurring]').dataset.recurring;
        const row = state.recurring.find((r) => r.id === id);
        if (row) {
          row.deleted = true;
          row.userDeleted = true;
          row.updatedAt = new Date().toISOString();
        }
        persist();
        toast(t('deleted'));
        openMorePanel('recurring');
      });
    });
    $('#apply-recurring', root).addEventListener('click', () => {
      const ym = currentYM();
      let added = 0;
      (state.recurring || []).forEach((r) => {
        const day = String(Math.min(28, Math.max(1, r.day))).padStart(2, '0');
        const date = `${ym}-${day}`;
        if (r.deleted) return;
        const exists = state.entries.some(
          (e) => !e.deleted && e.recurringId === r.id && Store.monthKey(e.date) === ym
        );
        if (exists) return;
        const id = `r-${r.id}-${ym}`.slice(0, 80);
        const prior = state.entries.find((e) => e.id === id);
        if (prior && !prior.deleted) return;
        if (prior) {
          prior.deleted = false;
          prior.deletedAt = '';
          prior.type = 'expense';
          prior.categoryId = r.categoryId;
          prior.amount = Number(r.amount);
          prior.date = date;
          prior.note = r.note || t('recurringTitle');
          prior.recurringId = r.id;
          prior.updatedAt = new Date().toISOString();
          if (window.HouseholdSync) window.HouseholdSync.stampEntry(prior);
          added++;
          return;
        }
        const row = {
          id,
          type: 'expense',
          categoryId: r.categoryId,
          amount: Number(r.amount),
          date,
          note: r.note || t('recurringTitle'),
          recurringId: r.id,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        if (window.HouseholdSync) window.HouseholdSync.stampEntry(row);
        state.entries.push(row);
        added++;
      });
      persist();
      toast(added ? t('recurringApplied') : t('saved'));
      renderHome();
    });
  }

  function renderSettings() {
    const darkOn = document.documentElement.getAttribute('data-theme') === 'dark'
      || (!document.documentElement.getAttribute('data-theme') && window.matchMedia('(prefers-color-scheme: dark)').matches);
    const largeOn = storageGet(TEXT_KEY) === '1';
    return `
      <p class="muted">${t('installHint')}</p>
      <div class="stack">
        <div class="settings-row">
          <button type="button" class="btn block" id="btn-theme" aria-pressed="${darkOn ? 'true' : 'false'}">${t('themeToggle')}</button>
          <button type="button" class="btn block" id="btn-large-text" aria-pressed="${largeOn ? 'true' : 'false'}">${t('largeText')}</button>
        </div>
        <button type="button" class="btn block" id="btn-redo-setup">${t('redoSetup')}</button>
        <button type="button" class="btn block" id="btn-change-family">${t('changeFamily')}</button>
        <button type="button" class="btn primary block" id="btn-backup">${t('backup')}</button>
        <label class="btn block" style="cursor:pointer">
          ${t('restore')}
          <input type="file" id="restore-json" accept="application/json,.json" class="sr-only" />
        </label>
        <button type="button" class="btn block" id="btn-csv">${t('exportCsv')}</button>
        <button type="button" class="btn block" id="btn-xlsx">${t('exportExcel')}</button>
        <label class="btn block" style="cursor:pointer">
          ${t('importFile')}
          <input type="file" id="import-file" accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" class="sr-only" />
        </label>
        <button type="button" class="btn danger block" id="btn-wipe">${t('dangerWipe')}</button>
        <details>
          <summary>${t('advancedSettings')}</summary>
          <label for="usd-rate">${t('usdRate')}</label>
          <input id="usd-rate" class="touch-field" type="text" inputmode="decimal" autocomplete="off" value="${state.usdRate ? escapeHtml(String(state.usdRate)) : ''}" />
          <p class="muted">${t('usdRateNeeded')}</p>
          <button type="button" class="btn block" id="btn-currency" aria-pressed="${usdActive() ? 'true' : 'false'}" aria-label="${t('currencyUsd')}">${t('currencyUsd')}</button>
        </details>
      </div>`;
  }

  function bindSettings(root) {
    const themeBtn = $('#btn-theme', root);
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const next = resolvedTheme() === 'dark' ? 'light' : 'dark';
        storageSet(THEME_KEY, next);
        applyTheme();
        openMorePanel('settings');
      });
    }
    const largeBtn = $('#btn-large-text', root);
    if (largeBtn) {
      largeBtn.addEventListener('click', () => {
        const on = storageGet(TEXT_KEY) === '1';
        if (on) storageRemove(TEXT_KEY);
        else storageSet(TEXT_KEY, '1');
        applyTheme();
        openMorePanel('settings');
        toast(t('largeText'));
      });
    }
    const redo = $('#btn-redo-setup', root);
    if (redo) {
      redo.addEventListener('click', () => {
        if (!confirm(t('confirmRedoSetup'))) return;
        storageRemove(ONBOARD_KEY);
        closeModal();
        onboardStep = 0;
        setupDraft = null;
        armOnboardHistory();
        renderOnboard();
      });
    }
    const familyBtn = $('#btn-change-family', root);
    if (familyBtn) {
      familyBtn.addEventListener('click', () => {
        storageRemove(ONBOARD_KEY);
        closeModal();
        const answers = (state.setup && state.setup.answers) || {};
        setupDraft = {
          family: answers.family || '',
          kids: answers.kids || '',
          housing: answers.housing || '',
          housingBand: answers.housingBand || '',
          earners: answers.earners || '',
          income: Object.assign({}, answers.income || {}),
          toggles: null,
          yearly: Object.assign({}, answers.yearly || {}),
        };
        onboardStep = 1;
        armOnboardHistory();
        renderOnboard();
      });
    }
    $('#btn-backup', root).addEventListener('click', () => {
      window.BudgetIO.exportJson(state);
      toast(t('saved'));
    });
    $('#restore-json', root).addEventListener('change', async (ev) => {
      const file = ev.target.files && ev.target.files[0];
      ev.target.value = '';
      if (!file) return;
      try {
        const text = await file.text();
        const next = Store.parseBackup(text);
        const household = window.HouseholdSync && window.HouseholdSync.snapshot().mode === 'household';
        if (!confirm(household ? t('confirmRestoreHousehold') : t('confirmRestore'))) return;
        applyRestoredState(next);
        toast(t('restoreOk'));
        closeModal();
      } catch (e) {
        console.error(e);
        toast(e && e.code === 'INVALID_BACKUP' ? t('restoreInvalid') : t('restoreFail'));
      }
    });
    $('#btn-csv', root).addEventListener('click', () => {
      window.BudgetIO.exportCsv(state, state.lang);
      toast(t('saved'));
    });
    $('#btn-xlsx', root).addEventListener('click', () => {
      try {
        window.BudgetIO.exportExcel(state, state.lang);
        toast(t('saved'));
      } catch (e) {
        console.error(e);
        toast(t('importFail'));
      }
    });
    $('#import-file', root).addEventListener('change', async (ev) => {
      const file = ev.target.files && ev.target.files[0];
      ev.target.value = '';
      if (!file) return;
      try {
        const result = await window.BudgetIO.importFile(file);
        if (result.kind === 'backup') {
          if (!confirm(t('confirmRestore'))) return;
          applyRestoredState(result.state);
          toast(t('restoreOk'));
        } else {
          const split = Store.splitDuplicateEntries(state.entries, result.entries);
          const upgrades = split.upgrades || [];
          if (!split.fresh.length && !upgrades.length && split.duplicates.length) {
            toast(t('importNoneNew'));
            return;
          }
          if (split.duplicates.length) {
            if (!confirm(t('importDupes'))) return;
          }
          const upgraded = [];
          upgrades.forEach((item) => {
            const row = state.entries.find((entry) => entry.id === item.id);
            if (row && !row.classification) {
              upgraded.push({ row, prevClass: row.classification, prevUpdated: row.updatedAt });
              row.classification = item.classification;
              row.updatedAt = new Date().toISOString();
            }
          });
          state.entries.push(...split.fresh);
          if (!persist()) {
            split.fresh.forEach((entry) => {
              const idx = state.entries.indexOf(entry);
              if (idx >= 0) state.entries.splice(idx, 1);
            });
            upgraded.forEach((item) => {
              item.row.classification = item.prevClass;
              item.row.updatedAt = item.prevUpdated;
              if (!item.prevClass) delete item.row.classification;
            });
            return;
          }
          const imported = split.fresh.length + upgrades.length;
          const skipped = Number(result.skipped || 0) + split.duplicates.length;
          toast(t('importSummary').replace('{ok}', String(imported)).replace('{skip}', String(skipped)));
          setView(currentView);
        }
        closeModal();
      } catch (e) {
        console.error(e);
        toast(e && e.code === 'INVALID_BACKUP' ? t('restoreInvalid') : t('importFail'));
      }
    });
    const rateInput = $('#usd-rate', root);
    if (rateInput) {
      rateInput.addEventListener('change', () => {
        const rate = Store.parseMoney ? Math.abs(Store.parseMoney(rateInput.value) || 0) : Number(rateInput.value);
        state.usdRate = rate > 0 ? rate : 0;
        state.usdRateUpdatedAt = new Date().toISOString();
        if (!(state.usdRate > 0) && state.currency === 'USD') {
          state.currency = 'ILS';
          state.currencyUpdatedAt = state.usdRateUpdatedAt;
        }
        persist();
        renderStaticLabels();
        setView(currentView);
        openMorePanel('settings');
      });
    }
    const currencyBtn = $('#btn-currency', root);
    if (currencyBtn) {
      currencyBtn.addEventListener('click', () => {
        if (state.currency !== 'USD' && !(Number(state.usdRate) > 0)) {
          toast(t('usdRateNeeded'));
          if (rateInput) rateInput.focus();
          return;
        }
        state.currency = state.currency === 'USD' ? 'ILS' : 'USD';
        state.currencyUpdatedAt = new Date().toISOString();
        persist();
        renderStaticLabels();
        setView(currentView);
        openMorePanel('settings');
      });
    }
    $('#btn-wipe', root).addEventListener('click', () => {
      if (!confirm(t('confirmWipe'))) return;
      Object.assign(state, Store.defaultState(), { lang: state.lang });
      persist();
      toast(t('deleted'));
      setView('home');
      closeModal();
    });
  }

  function openEntryModal(id) {
    editId = id || null;
    if (id) {
      const e = state.entries.find((x) => x.id === id);
      if (!e || e.deleted) {
        toast(t('entryGone'));
        return;
      }
      entryDraft = {
        type: e.type,
        amount: String(toDisplayAmount(e.amount)),
        categoryId: e.categoryId,
        date: e.date,
        note: e.note || '',
        classification: e.classification || '',
        payMethod: e.payMethod || '',
      };
    } else {
      entryDraft = blankDraft('expense');
      const remembered = state.classMemory && state.classMemory[entryDraft.categoryId];
      if (remembered) entryDraft.classification = remembered;
    }
    $('#modal-title').textContent = id ? t('editEntry') : t('addEntry');
    $('#modal-body').innerHTML = renderEntryForm();
    bindEntryForm($('#modal-body'));
    associateLabels($('#modal-body'));
    openModal();
    const amount = $('#entry-amount');
    if (amount) requestAnimationFrame(() => amount.focus());
  }

  function recentCategoryIds(type) {
    const ids = [];
    const push = (id) => {
      if (!id || ids.includes(id)) return;
      const cat = window.catById && window.catById(id);
      if (cat && cat.type === type) ids.push(id);
    };
    push(entryDraft.categoryId);
    const counts = {};
    (state.entries || []).forEach((row) => {
      if (!row.deleted && row.type === type) counts[row.categoryId] = (counts[row.categoryId] || 0) + 1;
    });
    Object.keys(counts).sort((a, b) => counts[b] - counts[a]).forEach((id) => push(id));
    (state.entries || []).slice().reverse().forEach((row) => {
      if (!row.deleted && row.type === type) push(row.categoryId);
    });
    const fallback = window.activeCategories ? window.activeCategories(type) : [];
    fallback.forEach((cat) => {
      if (ids.length >= 8) return;
      if (cat.frequency !== 'yearly') push(cat.id);
    });
    return ids.slice(0, 8);
  }

  function catName(id) {
    const cat = window.catById && window.catById(id);
    if (!cat) return id;
    return state.lang === 'ru' ? cat.ru : cat.he;
  }

  function renderEntryForm() {
    return `
      <div class="field">
        <label>${t('type')}</label>
        <div class="type-toggle" id="entry-type">
          <button type="button" class="expense" data-type="expense" aria-pressed="${entryDraft.type === 'expense'}">${t('quickExpense')}</button>
          <button type="button" class="income" data-type="income" aria-pressed="${entryDraft.type === 'income'}">${t('quickIncome')}</button>
        </div>
      </div>
      <div class="field">
        <label for="entry-amount">${t('amount')}</label>
        <input id="entry-amount" class="amount-input" type="text" inputmode="decimal" autocomplete="off" placeholder="0" value="${escapeHtml(entryDraft.amount)}" required autofocus enterkeyhint="done" />
        <div class="keypad" id="entry-keypad" dir="ltr">
          ${['1','2','3','4','5','6','7','8','9','.','0','⌫'].map((key) => `<button type="button" data-key="${key}" aria-label="${key === '⌫' ? t('delete') : key}">${key}</button>`).join('')}
        </div>
        <div class="btn-row">
          <button type="button" class="btn" id="repeat-last">${t('repeatLast')}</button>
          <button type="button" class="btn" id="same-last-month">${t('sameLastMonth')}</button>
        </div>
        <div class="field-error" id="entry-amount-error" aria-live="polite"></div>
      </div>
      <div class="field">
        <span class="field-label" id="entry-cat-label">${t('category')}</span>
        <div class="cat-chips" id="entry-cat-chips" role="listbox" aria-labelledby="entry-cat-label"></div>
      </div>
      <div class="field" id="entry-class-field" style="${entryDraft.type === 'expense' ? '' : 'display:none'}">
        <span class="field-label">${t('classification')}</span>
        <div class="setup-chips" id="entry-class-chips">
          ${(window.EXPENSE_CLASSES || []).map((c) => `<button type="button" class="setup-chip" data-class="${c.id}" aria-label="${escapeHtml(state.lang === 'ru' ? c.ru : c.he)}" aria-pressed="${entryDraft.classification === c.id ? 'true' : 'false'}">${escapeHtml(state.lang === 'ru' ? c.ru : c.he)}</button>`).join('')}
        </div>
      </div>
      <details class="entry-more" id="entry-more">
        <summary>${t('moreOptions')}</summary>
        <details class="entry-cat-all" id="entry-cat-all">
          <summary>${t('allCategories')}</summary>
          <label for="entry-cat-search">${t('category')}</label>
          <input id="entry-cat-search" class="touch-field" type="search" placeholder="${t('search')}" />
          <label class="legacy-toggle" for="entry-show-legacy"><input type="checkbox" id="entry-show-legacy" /> ${t('showLegacyCats')}</label>
          <div class="cat-picker" id="entry-cat-list" role="listbox" aria-label="${t('category')}"></div>
        </details>
        <div class="field">
          <label for="entry-date">${t('date')}</label>
          <input id="entry-date" type="date" value="${escapeHtml(entryDraft.date)}" />
        </div>
        <div class="field">
          <label for="entry-note">${t('note')}</label>
          <input id="entry-note" type="text" value="${escapeHtml(entryDraft.note)}" />
        </div>
        <div class="field">
          <span class="field-label">${t('paySplit')}</span>
          <div class="setup-chips" id="entry-pay">
            ${['cash', 'bank', 'credit'].map((key) => {
              const label = t(key === 'cash' ? 'payCash' : key === 'bank' ? 'payBank' : 'payCredit');
              return `<button type="button" class="setup-chip" data-pay="${key}" aria-label="${escapeHtml(label)}" aria-pressed="${entryDraft.payMethod === key ? 'true' : 'false'}">${label}</button>`;
            }).join('')}
          </div>
        </div>
      </details>
      <div class="btn-row entry-save-bar">
        <button type="button" class="btn primary block" id="save-entry">${t('touchSave')}</button>
        ${editId ? `<button type="button" class="btn danger block" id="delete-entry">${t('delete')}</button>` : ''}
      </div>`;
  }

  function bindEntryForm(root) {
    const list = $('#entry-cat-list', root);
    const search = $('#entry-cat-search', root);

    const legacyToggle = $('#entry-show-legacy', root);
    const classField = $('#entry-class-field', root);
    const classSel = $('#entry-class', root);

    function paintCats() {
      if (!search || !list) return;
      const q = (search.value || '').trim().toLowerCase();
      const current = window.catById && window.catById(entryDraft.categoryId);
      const includeLegacy = !!(legacyToggle && legacyToggle.checked) || !!q || !!(current && current.legacy);
      if (legacyToggle && current && current.legacy) legacyToggle.checked = true;
      const picker = window.categoriesForPicker || ((typ, leg) => window.BUDGET_CATEGORIES.filter((c) => c.type === typ && (leg || !c.legacy)));
      const cats = picker(entryDraft.type, includeLegacy, { keepId: entryDraft.categoryId, showPocket: !!state.pocketMoney });
      const groups = {};
      cats.forEach((c) => {
        if (q) {
          const label = (state.lang === 'ru' ? c.ru : c.he).toLowerCase();
          if (!label.includes(q) && !c.id.includes(q)) return;
        }
        groups[c.group] = groups[c.group] || [];
        groups[c.group].push(c);
      });
      const mesilaOrder = window.categoryGroupOrder ? window.categoryGroupOrder() : [];
      const order = Object.keys(groups).sort((a, b) => {
        const ia = mesilaOrder.indexOf(a);
        const ib = mesilaOrder.indexOf(b);
        return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
      });
      list.innerHTML = order
        .map((g) => {
          const gLabel = window.CATEGORY_GROUPS[g] ? (state.lang === 'ru' ? window.CATEGORY_GROUPS[g].ru : window.CATEGORY_GROUPS[g].he) : g;
          return `<div class="group-label">${escapeHtml(gLabel)}</div>${groups[g]
            .map(
              (c) =>
                `<button type="button" class="cat-option" role="option" data-cat="${c.id}" aria-selected="${c.id === entryDraft.categoryId}">${escapeHtml(
                  state.lang === 'ru' ? c.ru : c.he
                )}</button>`
            )
            .join('')}`;
        })
        .join('');
      list.querySelectorAll('[data-cat]').forEach((btn) => {
        btn.addEventListener('click', () => {
          entryDraft.categoryId = btn.dataset.cat;
          paintCats();
        });
      });
      const chips = $('#entry-cat-chips', root);
      if (chips) {
        chips.innerHTML = recentCategoryIds(entryDraft.type).map((id) =>
          `<button type="button" class="cat-chip" data-chip="${escapeHtml(id)}" aria-pressed="${id === entryDraft.categoryId}">${escapeHtml(catName(id))}</button>`
        ).join('');
        chips.querySelectorAll('[data-chip]').forEach((btn) => {
          btn.addEventListener('click', () => {
            entryDraft.categoryId = btn.dataset.chip;
            if (!entryDraft.classification && state.classMemory && state.classMemory[entryDraft.categoryId]) {
              entryDraft.classification = state.classMemory[entryDraft.categoryId];
            }
            paintCats();
            const amount = $('#entry-amount', root);
            if (amount) amount.focus();
          });
        });
      }
    }

    function syncClassVisibility() {
      if (classField) classField.style.display = entryDraft.type === 'expense' ? '' : 'none';
      if (entryDraft.type !== 'expense' && classSel) classSel.value = '';
    }

    root.querySelectorAll('[data-class]').forEach((btn) => {
      btn.addEventListener('click', () => {
        entryDraft.classification = entryDraft.classification === btn.dataset.class ? '' : btn.dataset.class;
        root.querySelectorAll('[data-class]').forEach((chip) => chip.setAttribute('aria-pressed', chip.dataset.class === entryDraft.classification ? 'true' : 'false'));
      });
    });
    root.querySelectorAll('[data-pay]').forEach((btn) => {
      btn.addEventListener('click', () => {
        entryDraft.payMethod = entryDraft.payMethod === btn.dataset.pay ? '' : btn.dataset.pay;
        root.querySelectorAll('[data-pay]').forEach((chip) => chip.setAttribute('aria-pressed', chip.dataset.pay === entryDraft.payMethod ? 'true' : 'false'));
      });
    });
    root.querySelectorAll('#entry-type [data-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.type === entryDraft.type) return;
        entryDraft.type = btn.dataset.type;
        entryDraft.categoryId = defaultCategoryId(entryDraft.type);
        entryDraft.classification = '';
        root.querySelectorAll('#entry-type [data-type]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.type === entryDraft.type ? 'true' : 'false'));
        if (classSel) classSel.value = '';
        syncClassVisibility();
        paintCats();
      });
    });
    search.addEventListener('input', paintCats);
    if (legacyToggle) legacyToggle.addEventListener('change', paintCats);
    syncClassVisibility();
    paintCats();

    const amountInput = $('#entry-amount', root);
    const amountError = $('#entry-amount-error', root);
    function amountFromField() {
      return toStoredAmount(normalizedAmountValue(amountInput && amountInput.value) || 0);
    }
    function validateAmountField(strict) {
      if (!amountInput) return 0;
      const raw = amountInput.value;
      const typing = !strict && /[.,]\d*$/.test(String(Store.normalizeDigits ? Store.normalizeDigits(raw) : raw).replace(/[^\d.,]/g, ''));
      const parsed = normalizeAmountInput(raw);
      const normalized = parsed.value;
      if (strict && normalized && normalized !== amountInput.value) amountInput.value = normalized;
      entryDraft.amount = amountInput.value;
      if (typing) {
        if (amountError) amountError.textContent = '';
        return toStoredAmount(normalized || 0);
      }
      const amount = toStoredAmount(normalized || 0);
      const max = Store.MAX_AMOUNT || 1e9;
      if (amountInput.value && parsed.tooSmall) {
        if (amountError) amountError.textContent = t('amountTooSmall');
        return 0;
      }
      if (amountInput.value && (!(amount > 0) || amount > max)) {
        if (amountError) amountError.textContent = amount > max ? t('amountTooLarge') : t('amountPositive');
        return 0;
      }
      if (amountError) amountError.textContent = '';
      return amount;
    }
    root.querySelectorAll('#entry-keypad [data-key]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!amountInput) return;
        const key = btn.dataset.key;
        let value = amountInput.value || '';
        if (key === '⌫') value = value.slice(0, -1);
        else if ((key === '.' || key === ',') && /[.,]/.test(value)) return;
        else value += key === ',' ? '.' : key;
        amountInput.value = value;
        entryDraft.amount = value;
        amountInput.dispatchEvent(new Event('input'));
      });
    });
    const repeatBtn = $('#repeat-last', root);
    if (repeatBtn) {
      repeatBtn.addEventListener('click', () => {
        const last = liveList().slice().sort((a, b) => String(b.createdAt || b.date).localeCompare(String(a.createdAt || a.date)))[0];
        if (!last || !amountInput) return;
        entryDraft.type = last.type;
        entryDraft.categoryId = last.categoryId;
        entryDraft.classification = last.type === 'expense' ? (last.classification || '') : '';
        entryDraft.amount = String(toDisplayAmount(last.amount));
        amountInput.value = entryDraft.amount;
        root.querySelectorAll('#entry-type [data-type]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.type === entryDraft.type ? 'true' : 'false'));
        if (classSel) classSel.value = entryDraft.classification || '';
        if (typeof syncClassVisibility === 'function') syncClassVisibility();
        paintCats();
      });
    }
    const monthBtn = $('#same-last-month', root);
    if (monthBtn) {
      monthBtn.addEventListener('click', () => {
        const now = new Date();
        const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const ym = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
        const rows = Store.entriesForMonth(state, ym).filter((row) => row.categoryId === entryDraft.categoryId && row.type === entryDraft.type);
        const hit = rows[rows.length - 1];
        if (!hit || !amountInput) return;
        entryDraft.amount = String(toDisplayAmount(hit.amount));
        amountInput.value = entryDraft.amount;
      });
    }
    if (amountInput) {
      amountInput.addEventListener('input', () => validateAmountField(false));
      amountInput.addEventListener('paste', (ev) => {
        ev.preventDefault();
        const text = (ev.clipboardData || window.clipboardData).getData('text');
        const parsed = normalizeAmountInput(text);
        // Keep the pasted text when it is below 0.01 so the too-small message can show.
        amountInput.value = parsed.tooSmall ? String(text || '').trim() : parsed.value;
        entryDraft.amount = amountInput.value;
        validateAmountField(true);
      });
      amountInput.addEventListener('blur', () => validateAmountField(true));
      amountInput.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          const saveBtn = $('#save-entry', root);
          if (saveBtn) saveBtn.click();
        }
      });
    }

    function saveEntryFromForm() {
      const amount = validateAmountField(true) || amountFromField();
      const date = $('#entry-date', root).value || todayISO();
      const note = $('#entry-note', root).value || '';
      const classification = entryDraft.type === 'expense' ? (classSel ? classSel.value || '' : entryDraft.classification || '') : '';
      if (!entryDraft.categoryId || Number.isNaN(amount)) {
        if (amountError) amountError.textContent = t('required');
        toast(t('required'));
        return;
      }
      if (!(amount > 0)) {
        const msg = (amountError && /מינימום|минимум|0\.01/.test(amountError.textContent || ''))
          ? amountError.textContent
          : (normalizeAmountInput(amountInput && amountInput.value).tooSmall ? t('amountTooSmall') : t('amountPositive'));
        if (amountError) amountError.textContent = msg;
        toast(msg);
        return;
      }
      if (amountError) amountError.textContent = '';
      let addedRow = null;
      let editedRow = null;
      let editedSnapshot = null;
      const prevLastCategory = state.lastCategory ? Object.assign({}, state.lastCategory) : null;
      const prevClassMemory = state.classMemory ? Object.assign({}, state.classMemory) : null;
      const prevClassUpdatedAt = state.classUpdatedAt;
      const prevActivity = state.activity ? state.activity.slice() : null;
      if (editId) {
        const e = state.entries.find((x) => x.id === editId);
        if (!e || e.deleted) {
          toast(t('entryGone'));
          closeModal();
          setView(currentView);
          return;
        }
        editedRow = e;
        editedSnapshot = Object.assign({}, e);
        Object.assign(e, {
          type: entryDraft.type,
          amount,
          categoryId: entryDraft.categoryId,
          date,
          note,
          classification: classification || undefined,
          payMethod: entryDraft.payMethod || undefined,
        });
        if (!classification) delete e.classification;
        if (!entryDraft.payMethod) delete e.payMethod;
        e.updatedAt = new Date().toISOString();
        if (window.HouseholdSync) window.HouseholdSync.stampEntry(e);
      } else {
        addedRow = {
          id: Store.uid(),
          type: entryDraft.type,
          amount,
          categoryId: entryDraft.categoryId,
          date,
          note,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        if (classification) addedRow.classification = classification;
        if (entryDraft.payMethod) addedRow.payMethod = entryDraft.payMethod;
        if (window.HouseholdSync) window.HouseholdSync.stampEntry(addedRow);
        state.entries.push(addedRow);
      }
      state.lastCategory = state.lastCategory || {};
      state.lastCategory[entryDraft.type] = entryDraft.categoryId;
      if (classification) {
        state.classMemory = state.classMemory || {};
        state.classMemory[entryDraft.categoryId] = classification;
        state.classUpdatedAt = new Date().toISOString();
      }
      if (addedRow && window.HouseholdSync) window.HouseholdSync.note('add', catLabel(addedRow.categoryId, state.lang));
      if (!persist()) {
        if (addedRow) {
          const idx = state.entries.indexOf(addedRow);
          if (idx >= 0) state.entries.splice(idx, 1);
        }
        if (editedRow && editedSnapshot) {
          Object.keys(editedRow).forEach((key) => {
            if (!(key in editedSnapshot)) delete editedRow[key];
          });
          Object.assign(editedRow, editedSnapshot);
        }
        if (prevLastCategory) state.lastCategory = prevLastCategory;
        else delete state.lastCategory;
        if (prevClassMemory) state.classMemory = prevClassMemory;
        else delete state.classMemory;
        state.classUpdatedAt = prevClassUpdatedAt;
        if (prevActivity) state.activity = prevActivity;
        else delete state.activity;
        return;
      }
      toast(t('saved'));
      closeModal();
      setView(currentView === 'reports' ? 'home' : currentView);
    }

    $('#save-entry', root).addEventListener('click', saveEntryFromForm);

    const del = $('#delete-entry', root);
    if (del) {
      del.addEventListener('click', () => {
        if (deleteEntry(editId)) closeModal();
      });
    }

    setTimeout(() => $('#entry-amount', root).focus(), 50);
  }

  function applyRestoredState(next) {
    const household = window.HouseholdSync && window.HouseholdSync.snapshot().mode === 'household';
    const restored = household && Store.prepareHouseholdRestore ? Store.prepareHouseholdRestore(state, next) : next;
    Object.keys(state).forEach((k) => delete state[k]);
    Object.assign(state, restored);
    window.AppState = state;
    persist();
    applyDir();
    renderStaticLabels();
    setView(currentView);
  }

  function deleteEntry(id) {
    if (!id) return false;
    if (!confirm(t('confirmDelete'))) return false;
    const row = state.entries.find((e) => e.id === id);
    if (!row) return false;
    undoEntry = Object.assign({}, row);
    row.deleted = true;
    row.deletedAt = new Date().toISOString();
    row.updatedAt = row.deletedAt;
    persist();
    clearTimeout(undoTimer);
    toast(t('deleted'), {
      action: {
        label: t('undo'),
        onClick: () => {
          const now = new Date().toISOString();
          const live = state.entries.find((e) => e.id === undoEntry.id);
          if (live) {
            live.deleted = false;
            live.deletedAt = '';
            live.undeletedAt = now;
            live.updatedAt = now;
          } else {
            state.entries.push(Object.assign({}, undoEntry, { deleted: false, deletedAt: '', undeletedAt: now, updatedAt: now }));
          }
          persist();
          undoEntry = null;
          toast(t('undone'));
          setView(currentView);
        },
      },
    });
    undoTimer = setTimeout(() => { undoEntry = null; }, 4500);
    setView(currentView);
    return true;
  }

  function openModal() {
    $('#modal-backdrop').classList.add('open');
    $('#modal-backdrop').setAttribute('aria-hidden', 'false');
  }

  function closeModal() {
    $('#modal-backdrop').classList.remove('open');
    $('#modal-backdrop').setAttribute('aria-hidden', 'true');
    morePanel = null;
    editId = null;
  }

  function bindGlobal() {
    $$('.bottom-nav button').forEach((btn) => {
      btn.addEventListener('click', () => setView(btn.dataset.view));
    });
    $('#fab-add').addEventListener('click', () => openEntryModal(null));
    $('#modal-close').addEventListener('click', closeModal);
    $('#modal-backdrop').addEventListener('click', (ev) => {
      if (ev.target.id === 'modal-backdrop') closeModal();
    });
    $$('.lang-switch button[data-lang]').forEach((btn) => {
      btn.addEventListener('click', () => setLang(btn.dataset.lang));
    });
    $('#history-month').addEventListener('change', () => { historyPage = 0; renderHistory(); });
    $('#history-category').addEventListener('change', () => { historyPage = 0; renderHistory(); });
    if ($('#history-member')) $('#history-member').addEventListener('change', () => { historyPage = 0; renderHistory(); });
    if ($('#report-member')) $('#report-member').addEventListener('change', renderReports);
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') closeModal();
    });
  }

  function pendingInvitePayload() {
    if (!pendingInviteHref || !window.HouseholdSync) return null;
    const raw = String(pendingInviteHref);
    const hash = raw.includes('#') ? raw.slice(raw.indexOf('#')) : `#join=${raw}`;
    return window.HouseholdSync.parseInvite(hash);
  }

  function isForeignPendingInvite(snap) {
    const invite = pendingInvitePayload();
    return !!(invite && snap && snap.householdId && invite.householdId !== snap.householdId);
  }

  function renderHousehold() {
    const snap = window.HouseholdSync ? window.HouseholdSync.snapshot() : { mode: 'solo' };
    const needsInvite = snap.status === 'revoked' || snap.status === 'rekey';
    const foreignInvite = isForeignPendingInvite(snap);
    const inviteOpen = !!pendingInvitePayload();
    if (snap.mode !== 'household' || needsInvite || foreignInvite || inviteOpen) {
      const showCreate = snap.mode !== 'household' && !needsInvite && !foreignInvite && !inviteOpen;
      const joinName = needsInvite && snap.memberName ? snap.memberName : t('roleWife');
      const joinRole = needsInvite && snap.role ? snap.role : 'wife';
      return `
        ${langSwitchHtml()}
        <p class="${needsInvite ? 'rejoin-line' : 'muted'}" id="rejoin-line">${needsInvite ? t('rejoinLine') : foreignInvite || inviteOpen ? t('joinHousehold') : t('householdIntro')}</p>
        ${needsInvite ? `<p class="muted">${t('rejoinExplain')}</p>` : ''}
        ${foreignInvite ? `<div class="warn-callout" id="join-other-warn">${t('joinOtherWarn')}</div>` : ''}
        ${showCreate ? `<form id="household-create" class="stack">
          <div class="field"><label>${t('memberName')}</label><input name="name" required value="${escapeHtml(t('roleHusband'))}" /></div>
          <div class="field"><label>${t('memberRole')}</label>
            <select name="role"><option value="husband">${t('roleHusband')}</option><option value="wife">${t('roleWife')}</option><option value="other">${t('roleOther')}</option></select></div>
          <div class="field"><label>${t('optionalPassphrase')}</label><input name="passphrase" type="password" autocomplete="new-password" /></div>
          <button class="btn primary block" type="submit">${t('createHousehold')}</button>
        </form>` : ''}
        <form id="household-join" class="stack" style="margin-top:16px">
          <div class="field"><label>${t('inviteLink')}</label><input name="invite" required dir="ltr" autocomplete="off" /></div>
          <div class="field"><label>${t('memberName')}</label><input name="name" required value="${escapeHtml(joinName)}" /></div>
          <div class="field"><label>${t('memberRole')}</label>
            <select name="role"><option value="wife"${joinRole === 'wife' ? ' selected' : ''}>${t('roleWife')}</option><option value="husband"${joinRole === 'husband' ? ' selected' : ''}>${t('roleHusband')}</option><option value="other"${joinRole === 'other' ? ' selected' : ''}>${t('roleOther')}</option></select></div>
          <div class="field"><label>${t('optionalPassphrase')}</label><input name="passphrase" type="password" autocomplete="current-password" /></div>
          <button class="btn primary block rejoin-cta" type="submit">${needsInvite ? t('joinWithNewLink') : t('joinHousehold')}</button>
        </form>`;
    }
    const invite = window.HouseholdSync.currentInvite();
    const members = liveMembers().map((m, i) => `
      <div class="row-between">
        <span class="member-chip" style="border:0;padding-inline-start:0">
          <span class="avatar ${i % 2 ? 'alt' : ''}" aria-hidden="true">${escapeHtml(initials(m.name || roleLabel(m.role)))}</span>
          <span>${escapeHtml(m.name || roleLabel(m.role))} · ${escapeHtml(roleLabel(m.role))}</span>
        </span>
        ${snap.creator && m.id !== snap.memberId ? `<button type="button" class="btn danger" data-revoke="${escapeHtml(m.id)}">${t('revokeMember')}</button>` : ''}
      </div>`).join('');
    return `
      <p id="household-sync-line" class="muted"></p>
      <div class="kv"><span>${t('memberName')}</span><strong>${escapeHtml(snap.memberName)}</strong></div>
      <label class="legacy-toggle"><input type="checkbox" id="pocket-toggle" ${state.pocketMoney ? 'checked' : ''} /> ${t('pocketMoney')}</label>
      <div class="stack">${members}</div>
      <div class="field"><label>${t('inviteLink')}</label><input id="invite-link" class="selectable" readonly dir="ltr" value="${escapeHtml(invite)}" /></div>
      <img id="invite-qr" alt="${escapeHtml(t('inviteQr'))}" width="180" height="180" />
      ${copyShareBar({ copyId: 'copy-invite', shareId: 'share-invite' })}
      <button type="button" class="btn block" id="sync-now">${t('syncNow')}</button>
      ${snap.creator ? `<button type="button" class="btn block" id="rotate-key">${t('rotateKey')}</button>` : ''}
      ${snap.creator ? `<p class="muted">${t('creatorStays')}</p>` : `<button type="button" class="btn danger block" id="leave-household">${t('leaveHousehold')}</button>`}`;
  }

  function paintInviteQr(url) {
    const img = $('#invite-qr');
    if (!img || !url || typeof qrcode !== 'function') return;
    try {
      const qr = qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      img.src = qr.createDataURL(4, 2);
    } catch (e) {
      img.classList.add('hidden');
    }
  }

  function householdErrorToast(err) {
    const msg = String((err && (err.message || err.error || err.code)) || err || '');
    if (/decrypt|passphrase|password|cipher|AES/i.test(msg)) return t('householdBadPass');
    if (/full|member.?limit|too many/i.test(msg)) return t('householdFull');
    return t('syncFailed');
  }

  function bindHousehold(root) {
    bindLangSwitch(root);
    const create = $('#household-create', root);
    if (create) {
      create.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const fd = new FormData(create);
        try {
          await window.HouseholdSync.createHousehold({
            name: fd.get('name'),
            role: fd.get('role'),
            passphrase: fd.get('passphrase'),
          });
          persist();
          toast(t('saved'));
          openMorePanel('household');
        } catch (e) {
          toast(householdErrorToast(e));
        }
      });
    }
    const join = $('#household-join', root);
    if (join) {
      const inviteInput = $('input[name="invite"]', join);
      const warn = $('#join-other-warn', root);
      const refreshJoinWarn = () => {
        if (!warn || !inviteInput) return;
        const raw = String(inviteInput.value || '');
        const parsed = window.HouseholdSync.parseInvite(raw.includes('#') ? raw.slice(raw.indexOf('#')) : `#join=${raw}`);
        const snap = window.HouseholdSync.snapshot();
        const different = !!(parsed && snap.householdId && parsed.householdId !== snap.householdId);
        const foreignWhileBlocked = !!(parsed && (snap.status === 'revoked' || snap.status === 'rekey') && parsed.householdId !== snap.householdId);
        warn.classList.toggle('hidden', !(different || foreignWhileBlocked));
      };
      if (inviteInput) {
        inviteInput.addEventListener('input', refreshJoinWarn);
        inviteInput.addEventListener('change', refreshJoinWarn);
        refreshJoinWarn();
      }
      join.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const fd = new FormData(join);
        const invite = window.HouseholdSync.parseInvite(String(fd.get('invite') || '').includes('#') ? String(fd.get('invite')).slice(String(fd.get('invite')).indexOf('#')) : `#join=${fd.get('invite')}`);
        try {
          const snap = window.HouseholdSync.snapshot();
          if (snap.mode === 'household' && (snap.status === 'revoked' || snap.status === 'rekey') && !(invite && snap.householdId && invite.householdId !== snap.householdId)) {
            await window.HouseholdSync.leaveHousehold();
          }
          await window.HouseholdSync.joinHousehold({
            invite,
            name: fd.get('name'),
            role: fd.get('role'),
            passphrase: fd.get('passphrase'),
          });
          pendingInviteHref = '';
          clearInviteHash();
          toast(t('saved'));
          setView(currentView);
          openMorePanel('household');
        } catch (e) {
          toast(householdErrorToast(e));
        }
      });
    }
    const line = $('#household-sync-line', root);
    if (line && window.HouseholdSync) {
      const snap = window.HouseholdSync.snapshot();
      const when = snap.lastSyncAt ? formatSyncTime(snap.lastSyncAt) : t('syncNever');
      line.innerHTML = `${escapeHtml(syncStatusLabel(snap.status))} · <bdi dir="ltr">${escapeHtml(when)}</bdi>`;
    }
    fillPendingInvite();
    paintInviteQr(window.HouseholdSync && window.HouseholdSync.currentInvite());
    bindCopyShare(root, () => {
      const link = ($('#invite-link', root) && $('#invite-link', root).value) || (window.HouseholdSync && window.HouseholdSync.currentInvite()) || '';
      return link;
    }, { copyId: 'copy-invite', shareId: 'share-invite', title: t('inviteLink') });
    const syncBtn = $('#sync-now', root);
    if (syncBtn) syncBtn.addEventListener('click', () => window.HouseholdSync.syncNow({ force: true }).then(() => openMorePanel('household')));
    const rotate = $('#rotate-key', root);
    if (rotate) rotate.addEventListener('click', async () => {
      try {
        await window.HouseholdSync.rotateKey({});
        toast(t('keyRotated'));
        openMorePanel('household');
      } catch (e) { toast(t('syncFailed')); }
    });
    const leave = $('#leave-household', root);
    if (leave) leave.addEventListener('click', async () => {
      if (!confirm(t('confirmLeaveHousehold'))) return;
      try {
        await window.HouseholdSync.leaveHousehold();
        toast(t('saved'));
        openMorePanel('household');
      } catch (e) {
        toast(e && e.message === 'creator' ? t('creatorStays') : householdErrorToast(e));
      }
    });
    root.querySelectorAll('[data-revoke]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await window.HouseholdSync.revokeMember(btn.getAttribute('data-revoke'));
          toast(t('saved'));
          openMorePanel('household');
        } catch (e) { toast(t('syncFailed')); }
      });
    });
    const pocket = $('#pocket-toggle', root);
    if (pocket) pocket.addEventListener('change', () => {
      state.pocketMoney = pocket.checked;
      persist({ settings: 'pocket' });
    });
  }

  function renderActivity() {
    const rows = (state.activity || []).slice().reverse();
    if (!rows.length) return `<div class="empty">${t('noEntries')}</div>`;
    return `<div class="stack">${rows.map((a) => `<div class="panel" style="box-shadow:none;margin:0"><strong>${escapeHtml(a.memberName || '')}</strong><div class="muted">${escapeHtml(a.at)} · ${escapeHtml(a.text || a.kind)}</div></div>`).join('')}</div>`;
  }

  function renderCheckin() {
    const ym = currentYM();
    const m = Store.mesilaBalances(state, ym, String(new Date().getFullYear()));
    const saved = state.checkIn || {};
    return `
      <p>${t('checkinIntro')}</p>
      <div class="kv"><span>${t('mesilaMonthly')}</span><strong>${money(m.monthlyBalance)}</strong></div>
      <div class="kv"><span>${t('income')}</span><strong>${money(m.monthlyIncome)}</strong></div>
      <div class="kv"><span>${t('expenses')}</span><strong>${money(m.monthlyExpenseAll)}</strong></div>
      <div class="field"><label>${t('noteShort')}</label><input id="checkin-note" value="${escapeHtml(saved.month === ym ? saved.note || '' : '')}" /></div>
      <button type="button" class="btn primary block" id="save-checkin">${t('save')}</button>
      ${saved.month === ym && saved.by ? `<p class="muted">${escapeHtml(saved.by)}</p>` : ''}`;
  }

  function bindCheckin(root) {
    $('#save-checkin', root).addEventListener('click', () => {
      const snap = window.HouseholdSync ? window.HouseholdSync.snapshot() : {};
      state.checkIn = {
        month: currentYM(),
        note: $('#checkin-note', root).value || '',
        updatedAt: new Date().toISOString(),
        by: snap.memberName || '',
      };
      persist();
      toast(t('saved'));
      openMorePanel('checkin');
    });
  }

  function clearInviteHash() {
    if (!location.hash) return;
    history.replaceState(null, '', location.pathname + location.search);
  }

  function householdDraft() {
    const root = $('#modal-body');
    if (!root || morePanel !== 'household') return null;
    const invite = $('#household-join input[name="invite"]', root);
    const name = $('#household-join input[name="name"]', root);
    const role = $('#household-join select[name="role"]', root);
    const passphrase = $('#household-join input[name="passphrase"]', root);
    if (!invite && !name) return null;
    return {
      invite: invite ? invite.value : '',
      name: name ? name.value : '',
      role: role ? role.value : '',
      passphrase: passphrase ? passphrase.value : '',
    };
  }

  function restoreHouseholdDraft(draft) {
    if (!draft) return;
    const root = $('#modal-body');
    const invite = $('#household-join input[name="invite"]', root);
    const name = $('#household-join input[name="name"]', root);
    const role = $('#household-join select[name="role"]', root);
    const passphrase = $('#household-join input[name="passphrase"]', root);
    if (invite && draft.invite) invite.value = draft.invite;
    if (name && draft.name) name.value = draft.name;
    if (role && draft.role) role.value = draft.role;
    if (passphrase && draft.passphrase) passphrase.value = draft.passphrase;
  }

  function refreshOpenHousehold() {
    if (morePanel !== 'household' || !$('#modal-backdrop').classList.contains('open')) return;
    if ($('#household-join') && !$('#invite-link')) {
      fillPendingInvite();
      return;
    }
    const draft = householdDraft();
    openMorePanel('household');
    restoreHouseholdDraft(draft);
    fillPendingInvite();
  }

  let inviteHandling = null;
  let inviteQueued = false;
  let handledInviteHash = '';

  async function handleInviteLink() {
    if (inviteHandling) {
      inviteQueued = true;
      return inviteHandling;
    }
    inviteHandling = (async () => {
      do {
        inviteQueued = false;
        await applyInviteLink();
      } while (inviteQueued);
    })().finally(() => { inviteHandling = null; });
    return inviteHandling;
  }

  function hideOnboardOverlay() {
    const root = $('#onboard');
    if (!root) return;
    root.classList.add('hidden');
    root.innerHTML = '';
  }

  async function applyInviteLink() {
    if (!window.HouseholdSync) return;
    const invite = window.HouseholdSync.parseInvite(location.hash);
    if (!invite) return;
    handledInviteHash = location.hash;
    hideOnboardOverlay();
    const before = window.HouseholdSync.snapshot();
    if (before.mode === 'household' && before.status !== 'revoked' && before.status !== 'rekey') {
      await window.HouseholdSync.syncNow();
    }
    const snap = window.HouseholdSync.snapshot();
    const sameHousehold = Boolean(snap.householdId && invite.householdId === snap.householdId);
    const stale = snap.mode === 'household' && (
      snap.status === 'revoked'
      || snap.status === 'rekey'
      || (invite.householdId && snap.householdId && invite.householdId !== snap.householdId)
    );
    const revokedSameInvite = snap.status === 'revoked' && snap.inviteSecret && invite.inviteSecret === snap.inviteSecret;
    if (stale && sameHousehold && !invite.passphrase && !snap.creator && !revokedSameInvite) {
      try {
        await window.HouseholdSync.leaveHousehold();
        await window.HouseholdSync.joinHousehold({
          invite,
          name: snap.memberName || t('roleWife'),
          role: snap.role || 'wife',
        });
        pendingInviteHref = '';
        clearInviteHash();
        toast(t('saved'));
        setView('more');
        openMorePanel('household');
      } catch (e) {
        pendingInviteHref = location.href;
        setView('more');
        openMorePanel('household');
        fillPendingInvite();
        toast(t('syncFailed'));
      }
      return;
    }
    if (snap.mode === 'household' && !stale && snap.status !== 'offline' && snap.status !== 'error' && snap.status !== 'syncing') {
      pendingInviteHref = '';
      clearInviteHash();
      return;
    }
    pendingInviteHref = location.href;
    const draft = householdDraft();
    const alreadyOpen = morePanel === 'household' && $('#modal-backdrop').classList.contains('open') && $('#household-join');
    if (!alreadyOpen) {
      setView('more');
      openMorePanel('household');
    }
    restoreHouseholdDraft(draft);
    fillPendingInvite();
    const warn = $('#join-other-warn');
    if (warn && snap.householdId && invite.householdId !== snap.householdId) warn.classList.remove('hidden');
  }

  function fillPendingInvite() {
    if (!pendingInviteHref) return;
    const input = $('#household-join input[name="invite"]');
    if (input) input.value = pendingInviteHref;
  }

  function sourceLabel(key) {
    if (key === 'housingAmount') return t('setupHousingAmount');
    if (key.indexOf('income:') === 0) {
      const who = key.slice(7);
      return t(who === 'wife' ? 'earnWife' : who === 'kollel' ? 'earnKollel' : who === 'stipend' ? 'earnStipend' : 'earnHusband');
    }
    const map = { tuition: 'expTuition', gan: 'expGan', arnona: 'expArnona', electricity: 'expElectric', water: 'expWater', gas: 'expGas', cellular: 'expCell', health: 'expHealth', transport: 'expTransport', maaser: 'expMaaser', gemach: 'expGemach', food: 'expFood' };
    if (key.indexOf('exp:') === 0) return t(map[key.slice(4)] || 'setupExpenses');
    if (key.indexOf('year:') === 0) {
      const yearMap = { pesach: 'yearPesach', sukkot: 'yearSukkot', bein: 'yearBein', clothes: 'yearClothes', simcha: 'yearSimcha', kislev: 'yearKislev', tubishvat: 'yearTu', lagbaomer: 'yearLag', school: 'yearSchool' };
      return t(yearMap[key.slice(5)] || 'setupYearly');
    }
    return key;
  }

  function chipRow(name, options, selected) {
    return `<div class="setup-chips" data-setup="${name}">${options.map((opt) =>
      `<button type="button" class="setup-chip" data-value="${escapeHtml(opt.id)}" aria-pressed="${selected === opt.id ? 'true' : 'false'}"><bdi dir="ltr">${escapeHtml(opt.label)}</bdi></button>`
    ).join('')}</div>`;
  }

  function ensureSetupDraft() {
    if (!setupDraft) {
      setupDraft = { family: '', kids: '', housing: '', housingBand: '', earners: '', income: {}, toggles: null, yearly: {} };
    }
    return setupDraft;
  }

  function renderOnboard() {
    const root = $('#onboard');
    if (!root) return;
    const draft = ensureSetupDraft();
    const steps = 8;
    root.classList.remove('hidden');
    let body = '';
    if (onboardStep === 0) {
      body = `<h2 id="onboard-title">${t('setupLang')}</h2><p>${t('onboard1Body')}</p>
        <div class="setup-chips">
          <button type="button" class="setup-chip" data-setup-lang="he" aria-pressed="${state.lang === 'he' ? 'true' : 'false'}">עברית</button>
          <button type="button" class="setup-chip" data-setup-lang="ru" aria-pressed="${state.lang === 'ru' ? 'true' : 'false'}">Русский</button>
        </div>`;
    } else if (onboardStep === 1) {
      body = `<h2 id="onboard-title">${t('setupChildren')}</h2>
        ${chipRow('kids', [{ id: '0', label: t('kids0') }, { id: '1-2', label: '1-2' }, { id: '3-4', label: '3-4' }, { id: '5-6', label: '5-6' }, { id: '7+', label: '7+' }], draft.kids)}`;
    } else if (onboardStep === 2) {
      body = `<h2 id="onboard-title">${t('setupHousing')}</h2>
        ${chipRow('housing', [
          { id: 'rent', label: t('rent') },
          { id: 'mortgage', label: t('mortgage') },
          { id: 'own', label: t('ownHome') },
          { id: 'parents', label: t('parentsHome') },
        ], draft.housing)}
        ${(draft.housing === 'rent' || draft.housing === 'mortgage') ? `<p>${t('setupHousingAmount')}</p>${chipRow('housingBand', [
          { id: 'u2500', label: state.lang === 'ru' ? 'до 2 500' : 'עד 2,500' },
          { id: '2500-4000', label: '2,500–4,000' },
          { id: '4000-5500', label: '4,000–5,500' },
          { id: '5500-7500', label: '5,500–7,500' },
          { id: '7500+', label: '7,500+' },
        ], draft.housingBand)}` : ''}`;
    } else if (onboardStep === 3) {
      const who = draft.earners ? window.BudgetSetup.earners(draft) : [];
      const incomeLabel = (person) => t(person === 'husband' ? 'earnHusband' : person === 'wife' ? 'earnWife' : person === 'kollel' ? 'earnKollel' : 'earnStipend');
      body = `<h2 id="onboard-title">${t('setupEarners')}</h2>
        ${chipRow('earners', [
          { id: 'husband', label: t('earnHusband') },
          { id: 'wife', label: t('earnWife') },
          { id: 'both', label: t('earnBoth') },
          { id: 'kollel', label: t('earnKollel') },
          { id: 'stipend', label: t('earnStipend') },
        ], draft.earners)}
        ${who.map((person) => `<p>${t('setupIncome')} · ${escapeHtml(incomeLabel(person))}</p>${chipRow('income-' + person, [
          { id: 'u4', label: state.lang === 'ru' ? 'до 4 000' : 'עד 4,000' },
          { id: '4-7', label: '4–7' },
          { id: '7-10', label: '7–10' },
          { id: '10-14', label: '10–14' },
          { id: '14+', label: '14+' },
        ], draft.income[person] || '')}`).join('')}`;
    } else if (onboardStep === 4) {
      if (!draft.toggles) draft.toggles = window.BudgetSetup.defaultToggles(draft);
      const labels = {
        tuition: t('expTuition'), gan: t('expGan'), arnona: t('expArnona'), electricity: t('expElectric'),
        water: t('expWater'), gas: t('expGas'), cellular: t('expCell'), health: t('expHealth'),
        transport: t('expTransport'), maaser: t('expMaaser'), gemach: t('expGemach'), food: t('expFood'),
      };
      body = `<h2 id="onboard-title">${t('setupExpenses')}</h2>
        <p class="muted">${t('setupFood')}: ${moneyText(window.BudgetSetup.expenseAmount('food', draft))}</p>
        <div class="setup-chips">${window.BudgetSetup.EXPENSE_KEYS.map((key) => {
          const amount = window.BudgetSetup.expenseAmount(key, draft);
          return `<button type="button" class="setup-chip" data-toggle="${key}" aria-pressed="${draft.toggles[key] ? 'true' : 'false'}">${escapeHtml(labels[key])} · ${moneyText(amount)}</button>`;
        }).join('')}</div>
        <button type="button" class="btn primary block" id="setup-accept">${t('setupAccept')}</button>`;
    } else if (onboardStep === 5) {
      const labels = { pesach: t('yearPesach'), sukkot: t('yearSukkot'), bein: t('yearBein'), clothes: t('yearClothes'), simcha: t('yearSimcha'), kislev: t('yearKislev'), tubishvat: t('yearTu'), lagbaomer: t('yearLag'), school: t('yearSchool') };
      if (!draft.yearly) draft.yearly = {};
      body = `<h2 id="onboard-title">${t('setupYearly')}</h2>
        <p class="muted">${t('yearlyHint')}</p>
        <div class="setup-chips">${Object.keys(window.SETUP_ESTIMATES.yearly).map((key) => {
          const amount = window.BudgetSetup.yearlyAmount(key, draft);
          const on = draft.yearly[key] !== false;
          return `<button type="button" class="setup-chip" data-year-draft="${key}" aria-pressed="${on ? 'true' : 'false'}">${escapeHtml(labels[key] || key)} · ${t('estimateMark')}${moneyText(amount)}</button>`;
        }).join('')}</div>
        <button type="button" class="btn primary block" id="setup-yearly-accept">${t('setupYearlyAccept')}</button>`;
    } else if (onboardStep === 6) {
      body = `<h2 id="onboard-title">${t('setupDebts')}</h2>
        <div class="setup-chips">
          <button type="button" class="setup-chip" data-debts="yes" aria-pressed="${draft.debts === 'yes' ? 'true' : 'false'}">${t('debtsYes')}</button>
          <button type="button" class="setup-chip" data-debts="no" aria-pressed="${draft.debts === 'no' ? 'true' : 'false'}">${t('debtsNo')}</button>
        </div>`;
    } else {
      const built = window.BudgetSetup.buildBudget(Object.assign({}, draft, { toggles: draft.toggles || window.BudgetSetup.defaultToggles(draft) }), todayISO());
      body = `<h2 id="onboard-title">${t('setupSummary')}</h2>
        <p class="estimate-banner">${t('setupEstimate')}</p>
        <p class="muted">${state.lang === 'ru' ? window.SETUP_ESTIMATES.disclaimerRu : window.SETUP_ESTIMATES.disclaimerHe}</p>
        <div class="stack">${built.sources.slice(0, 8).map((row) => `<div class="kv"><span>${escapeHtml(sourceLabel(row.key))}</span><strong>${t('estimateMark')}${moneyText(row.amount)}</strong></div>`).join('')}</div>
        <button type="button" class="btn primary block" id="setup-create">${t('setupCreate')}</button>
        <button type="button" class="btn block" id="onboard-shared" style="margin-top:8px">${t('onboardShared')}</button>`;
    }
    root.innerHTML = `
      <div class="onboard-card">
        ${langSwitchHtml()}
        <div class="onboard-progress setup-progress">${Array.from({ length: steps }, (_, i) => `<span class="${i <= onboardStep ? 'on' : ''}"></span>`).join('')}</div>
        ${body}
        <div class="onboard-actions">
          ${onboardStep > 0 ? `<button type="button" class="btn ghost" id="onboard-back">${t('onboardBack')}</button>` : ''}
          <button type="button" class="btn ghost" id="onboard-skip">${t('onboardSkip')}</button>
          <button type="button" class="btn" id="setup-later">${t('setupSkipStep')}</button>
          ${onboardStep < 4 || onboardStep === 6 ? `<button type="button" class="btn primary" id="onboard-next">${onboardStep === 0 ? t('setupStart') : t('onboardNext')}</button>` : ''}
        </div>
      </div>`;
    try {
      history.replaceState({ onboard: true, step: onboardStep }, '');
    } catch (e) { /* ignore */ }
    bindLangSwitch(root);
    root.querySelectorAll('[data-setup-lang]').forEach((btn) => {
      btn.addEventListener('click', () => setLang(btn.dataset.setupLang));
    });
    root.querySelectorAll('[data-year-draft]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.yearDraft;
        draft.yearly = draft.yearly || {};
        draft.yearly[key] = draft.yearly[key] === false;
        renderOnboard();
      });
    });
    const yearlyAccept = $('#setup-yearly-accept', root);
    if (yearlyAccept) yearlyAccept.addEventListener('click', () => {
      draft.yearly = draft.yearly || {};
      Object.keys(window.SETUP_ESTIMATES.yearly).forEach((key) => {
        if (draft.yearly[key] !== false) draft.yearly[key] = true;
      });
      draft.yearlyChosen = true;
      onboardStep = 6;
      renderOnboard();
    });
    root.querySelectorAll('[data-debts]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.debts = btn.dataset.debts;
        draft.toggles = draft.toggles || window.BudgetSetup.defaultToggles(draft);
        draft.toggles.gemach = draft.debts === 'yes';
        onboardStep = 7;
        renderOnboard();
      });
    });
    root.querySelectorAll('.setup-chip[data-value]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const group = btn.parentElement.dataset.setup;
        const value = btn.dataset.value;
        if (group === 'family') draft.family = value;
        else if (group === 'kids') {
          draft.kids = value;
          draft.family = value === '0' || value === '1-2' ? (value === '0' ? '1-2' : '3-4') : value === '3-4' ? '5-6' : '7+';
        }
        else if (group === 'housing') draft.housing = value;
        else if (group === 'housingBand') draft.housingBand = value;
        else if (group === 'earners') draft.earners = value;
        else if (group && group.indexOf('income-') === 0) draft.income[group.slice(7)] = value;
        draft.toggles = null;
        if (group === 'kids') onboardStep = 2;
        if ((group === 'housing' && (value === 'own' || value === 'parents')) || group === 'housingBand') onboardStep = 3;
        if (group && group.indexOf('income-') === 0) {
          const ready = window.BudgetSetup.earners(draft).every((who) => draft.income[who]);
          if (ready) onboardStep = 4;
        }
        renderOnboard();
      });
    });
    root.querySelectorAll('[data-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.toggle;
        draft.toggles[key] = !draft.toggles[key];
        renderOnboard();
      });
    });
    const accept = $('#setup-accept', root);
    if (accept) accept.addEventListener('click', () => { onboardStep = 5; renderOnboard(); });
    const create = $('#setup-create', root);
    if (create) create.addEventListener('click', () => { applyQuickStart(draft); finishOnboard(); });
    $('#onboard-skip', root).addEventListener('click', finishOnboard);
    const back = $('#onboard-back', root);
    if (back) {
      back.addEventListener('click', () => {
        onboardStep = Math.max(0, onboardStep - 1);
        renderOnboard();
      });
    }
    $('#setup-later', root).addEventListener('click', () => {
      if (onboardStep >= 7) {
        applyQuickStart(draft);
        finishOnboard();
      } else { onboardStep += 1; renderOnboard(); }
    });
    const next = $('#onboard-next', root);
    if (next) next.addEventListener('click', () => { onboardStep += 1; renderOnboard(); });
    const shared = $('#onboard-shared', root);
    if (shared) {
      shared.addEventListener('click', () => {
        applyQuickStart(draft);
        finishOnboard();
        setView('more');
        openMorePanel('household');
      });
    }
  }

  function yearlyKeyForHoliday(holidayId) {
    const yearly = (window.SETUP_ESTIMATES && window.SETUP_ESTIMATES.yearly) || {};
    return Object.keys(yearly).find((key) => yearly[key].holidayId === holidayId) || '';
  }

  function yearlyKeyForCategory(categoryId) {
    const yearly = (window.SETUP_ESTIMATES && window.SETUP_ESTIMATES.yearly) || {};
    return Object.keys(yearly).find((key) => yearly[key].categoryId === categoryId) || '';
  }

  function preservedYearlyAmount(key) {
    const row = window.SETUP_ESTIMATES.yearly[key];
    if (!row) return 0;
    const plan = state.plans && state.plans[row.categoryId];
    if (plan && Number(plan.amount) > 0) return Number(plan.amount);
    const holiday = row.holidayId && (state.holidays || []).find((item) => item.id === row.holidayId && Number(item.planned) > 0);
    if (holiday) return Number(holiday.planned);
    const answers = (state.setup && state.setup.answers) || {};
    return window.BudgetSetup.yearlyAmount(key, answers);
  }

  function syncYearlyAmount(key, amount, now, estimate) {
    const row = window.SETUP_ESTIMATES.yearly[key];
    if (!row) return;
    const stamp = now || new Date().toISOString();
    const value = Math.max(0, Number(amount) || 0);
    state.plans = state.plans || {};
    const prev = state.plans[row.categoryId] || {};
    state.plans[row.categoryId] = value > 0
      ? { amount: value, frequency: 'yearly', estimate: !!estimate, updatedAt: stamp }
      : { amount: Number(prev.amount) > 0 ? Number(prev.amount) : 0, frequency: 'yearly', deleted: true, estimate: !!prev.estimate, updatedAt: stamp };
    if (row.holidayId) {
      let found = false;
      (state.holidays || []).forEach((holiday) => {
        if (holiday.id !== row.holidayId) return;
        found = true;
        holiday.planned = value;
        holiday.updatedAt = stamp;
      });
      if (!found) {
        state.holidays = state.holidays || [];
        state.holidays.push({ id: row.holidayId, categoryId: row.categoryId, year: new Date().getFullYear(), planned: value, updatedAt: stamp });
      }
    }
    state.setup = state.setup || {};
    state.setup.answers = state.setup.answers || {};
    state.setup.answers.yearly = state.setup.answers.yearly || {};
    state.setup.answers.yearly[key] = value > 0;
    state.setup.answersAt = state.setup.answersAt || {};
    state.setup.answersAt['yearly.' + key] = stamp;
  }

  function earnerIncomeAsk(who) {
    if (who === 'wife') return t('incomeWifeAsk');
    if (who === 'kollel') return t('incomeKollelAsk');
    if (who === 'stipend') return t('incomeStipendAsk');
    return t('incomeHusbandAsk');
  }

  function syncLinkedBill(categoryId, amount) {
    const now = new Date().toISOString();
    (state.recurring || []).forEach((row) => {
      if (!row || row.categoryId !== categoryId) return;
      if (String(row.id).indexOf('setup-rec-') !== 0) return;
      if (row.deleted && row.userDeleted && amount > 0) return;
      if (amount > 0) {
        row.deleted = false;
        row.userDeleted = false;
        row.amount = amount;
      } else {
        row.deleted = true;
        row.amount = 0;
      }
      row.updatedAt = now;
    });
  }

  function applyQuickStart(draft) {
    const answers = Object.assign({}, draft, { toggles: draft.toggles || window.BudgetSetup.defaultToggles(draft) });
    const now = new Date().toISOString();
    state.setup = state.setup || {};
    state.setup.answers = answers;
    state.setup.updatedAt = now;
    Store.stampSetupAnswers(state.setup, now);
    const built = window.BudgetSetup.buildBudget(answers, todayISO());
    state.plans = state.plans || {};
    Object.keys(built.plans).forEach((catId) => {
      if (state.plans[catId] && state.plans[catId].amount && !state.plans[catId].estimate) return;
      state.plans[catId] = built.plans[catId];
    });
    built.recurring.forEach((row) => {
      if ((state.recurring || []).some((item) => item.id === row.id)) return;
      state.recurring.push(row);
    });
    built.holidays.forEach((row) => {
      const holiday = (state.holidays || []).find((item) => item.id === row.id);
      if (!holiday || holiday.planned) return;
      holiday.planned = row.planned;
      holiday.updatedAt = row.updatedAt;
    });
    if (liveList().length) {
      state.setup.keptExisting = true;
      toast(t('setupKept'));
    }
    state.setup.generated = true;
    state.setup.confirmed = state.setup.confirmed || {};
    if (answers.housingBand || answers.housingExact) state.setup.confirmed.housingAmount = true;
    persist();
    setView('home');
  }

  function paintSetupHome() {
    const setupBox = $('#home-setup');
    const questionBox = $('#home-question');
    if (!setupBox || !questionBox) return;
    const setup = state.setup || {};
    if (!setup.generated) {
      setupBox.classList.add('hidden');
      questionBox.classList.add('hidden');
      return;
    }
    const pct = window.BudgetSetup.accuracy(setup);
    setupBox.classList.remove('hidden');
    setupBox.innerHTML = `<div class="setup-ring" style="--pct:${pct}"><strong>${pct}%</strong></div>
      <div><strong>${t('accuracyLabel')}</strong><div class="muted">${t('setupEstimate')}</div></div>`;
    const today = todayISO();
    const question = window.BudgetSetup.nextQuestion(setup, today);
    if (!question || setup.questionDoneOn === today) {
      questionBox.classList.add('hidden');
      questionBox.innerHTML = '';
      return;
    }
    questionBox.classList.remove('hidden');
    const incomeQ = question.indexOf('income:') === 0;
    const bands = question === 'housingAmount'
      ? [['u2500', state.lang === 'ru' ? 'до 2 500' : 'עד 2,500'], ['2500-4000', '2,500–4,000'], ['4000-5500', '4,000–5,500'], ['5500-7500', '5,500–7,500'], ['7500+', '7,500+']]
      : incomeQ
      ? [['u4', state.lang === 'ru' ? 'до 4 000' : 'עד 4,000'], ['4-7', '4–7'], ['7-10', '7–10'], ['10-14', '10–14'], ['14+', '14+']]
      : [['low', state.lang === 'ru' ? 'меньше' : 'פחות'], ['mid', state.lang === 'ru' ? 'как оценка' : 'כמו ההערכה'], ['high', state.lang === 'ru' ? 'больше' : 'יותר']];
    const qLabel = question === 'housingAmount' ? t('setupHousingAmount')
      : question.indexOf('income:') === 0 ? earnerIncomeAsk(question.slice(7))
      : question.indexOf('exp:') === 0 ? t(({ tuition: 'expTuition', gan: 'expGan', arnona: 'expArnona', electricity: 'expElectric', water: 'expWater', gas: 'expGas', cellular: 'expCell', health: 'expHealth', transport: 'expTransport', maaser: 'expMaaser', gemach: 'expGemach', food: 'expFood' })[question.slice(4)] || 'dailyQuestion')
      : question;
    questionBox.innerHTML = `<strong>${t('dailyQuestion')}</strong><p>${escapeHtml(qLabel)}</p>
      <div class="setup-chips">${bands.map(([id, label]) => `<button type="button" class="setup-chip" data-answer="${id}"><bdi dir="ltr">${label}</bdi></button>`).join('')}</div>
      <button type="button" class="btn ghost" id="question-later">${t('setupLater')}</button>`;
    questionBox.querySelectorAll('[data-answer]').forEach((btn) => {
      btn.addEventListener('click', () => answerDailyQuestion(question, btn.dataset.answer));
    });
    const later = $('#question-later', questionBox);
    if (later) later.addEventListener('click', () => {
      state.setup.questionDoneOn = today;
      state.setup.updatedAt = new Date().toISOString();
      persist();
      paintSetupHome();
    });
  }

  function answerDailyQuestion(question, band) {
    const setup = state.setup;
    const answers = setup.answers || {};
    let amount = 0;
    let entryId = '';
    if (question === 'housingAmount') {
      amount = window.SETUP_ESTIMATES.housingMid[band] || window.BudgetSetup.housingAmount(answers);
      entryId = 'setup-exp-housing';
    } else if (question.indexOf('income:') === 0) {
      const who = question.slice(7);
      amount = window.SETUP_ESTIMATES.incomeMid[band] || window.BudgetSetup.incomeAmount(answers, who);
      entryId = 'setup-inc-' + who;
    } else if (question.indexOf('exp:') === 0) {
      const key = question.slice(4);
      const base = window.BudgetSetup.expenseAmount(key, answers);
      amount = band === 'low' ? Math.round(base * 0.8) : band === 'high' ? Math.round(base * 1.2) : base;
      entryId = 'setup-exp-' + key;
    }
    const categoryId = question === 'housingAmount'
      ? window.SETUP_ESTIMATES.items.housing.categoryId
      : question.indexOf('income:') === 0
        ? (window.SETUP_ESTIMATES.incomeCategories[question.slice(7)] || window.SETUP_ESTIMATES.incomeCategories.husband)
        : (window.SETUP_ESTIMATES.items[question.slice(4)] && window.SETUP_ESTIMATES.items[question.slice(4)].categoryId);
    if (categoryId && amount > 0) {
      state.plans = state.plans || {};
      const prev = state.plans[categoryId] || {};
      const now = new Date().toISOString();
      state.plans[categoryId] = {
        amount,
        frequency: prev.frequency || 'monthly',
        estimate: band === 'mid' ? !!prev.estimate : false,
        updatedAt: now,
      };
      syncLinkedBill(categoryId, amount);
      if (question.indexOf('income:') === 0) {
        const maaserId = window.SETUP_ESTIMATES.items.maaser.categoryId;
        const maaserPlan = state.plans[maaserId];
        if (maaserPlan && maaserPlan.estimate && !maaserPlan.deleted) {
          const income = window.BudgetSetup.earners(setup.answers || {}).reduce((sum, who) => {
            const plan = state.plans[window.SETUP_ESTIMATES.incomeCategories[who]];
            return sum + Number((plan && plan.amount) || 0);
          }, 0);
          const maaser = Math.round(income * (Number(state.maaserRate) || 0.1));
          state.plans[maaserId] = { amount: maaser, frequency: 'monthly', estimate: true, updatedAt: now };
          syncLinkedBill(maaserId, maaser);
        }
      }
    }
    const entry = state.entries.find((row) => row.id === entryId && !row.deleted);
    if (entry && amount > 0) {
      entry.amount = amount;
      entry.note = '';
      entry.updatedAt = new Date().toISOString();
      if (window.HouseholdSync) window.HouseholdSync.stampEntry(entry);
    }
    setup.confirmed = setup.confirmed || {};
    setup.confirmed[question] = true;
    setup.questionDoneOn = todayISO();
    setup.updatedAt = new Date().toISOString();
    persist();
    renderHome();
  }

  function renderYearly() {
    const labels = { pesach: t('yearPesach'), sukkot: t('yearSukkot'), bein: t('yearBein'), clothes: t('yearClothes'), simcha: t('yearSimcha'), kislev: t('yearKislev'), tubishvat: t('yearTu'), lagbaomer: t('yearLag'), school: t('yearSchool') };
    return `<p class="muted">${t('yearlyHint')}</p><div class="setup-chips">${Object.keys(window.SETUP_ESTIMATES.yearly).map((key) => {
      const yearlyAnswers = state.setup && state.setup.answers && state.setup.answers.yearly;
      const choice = window.BudgetGuide.yearlyChoice(state, key);
      const on = yearlyAnswers && Object.prototype.hasOwnProperty.call(yearlyAnswers, key)
        ? !!yearlyAnswers[key]
        : !!choice.on;
      const amount = preservedYearlyAmount(key);
      return `<button type="button" class="setup-chip" data-year="${key}" aria-pressed="${on ? 'true' : 'false'}">${escapeHtml(labels[key])} · ${moneyText(amount)}</button>`;
    }).join('')}</div>`;
  }

  function bindYearly(root) {
    root.querySelectorAll('[data-year]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.year;
        const now = new Date().toISOString();
        const turningOff = btn.getAttribute('aria-pressed') === 'true';
        const kept = preservedYearlyAmount(key);
        const estimate = window.BudgetSetup.yearlyAmount(key, (state.setup && state.setup.answers) || {});
        syncYearlyAmount(key, turningOff ? 0 : kept, now, !turningOff && kept === estimate);
        if (turningOff) {
          const row = window.SETUP_ESTIMATES.yearly[key];
          if (row.holidayId) {
            (state.holidays || []).forEach((holiday) => {
              if (holiday.id !== row.holidayId) return;
              holiday.planned = kept;
              holiday.updatedAt = now;
            });
          }
          if (state.plans[row.categoryId]) state.plans[row.categoryId].amount = kept;
        }
        state.setup.confirmed = state.setup.confirmed || {};
        state.setup.confirmed['year:' + key] = true;
        state.setup.updatedAt = now;
        persist();
        openMorePanel('yearly');
      });
    });
  }

  function lastMonthBillCandidates() {
    const ym = currentYM();
    const prev = prevMonthKey(ym);
    const prevBills = Store.entriesForMonth(state, prev).filter((e) => !e.deleted && e.recurringId);
    const byRecurring = new Map();
    prevBills.forEach((e) => {
      if (!byRecurring.has(e.recurringId)) byRecurring.set(e.recurringId, e);
    });
    const out = [];
    byRecurring.forEach((entry, recurringId) => {
      const exists = state.entries.some((e) => !e.deleted && Store.monthKey(e.date) === ym && e.recurringId === recurringId);
      out.push({
        recurringId,
        categoryId: entry.categoryId,
        amount: Number(entry.amount || 0),
        note: entry.note || '',
        exists,
      });
    });
    return out.filter((row) => row.amount > 0);
  }

  function templateBillCandidates() {
    const ym = currentYM();
    return (state.recurring || []).filter((r) => !r.deleted && Number(r.amount) > 0).map((r) => ({
      recurringId: r.id,
      categoryId: r.categoryId,
      amount: Number(r.amount || 0),
      note: r.note || '',
      exists: state.entries.some((e) => !e.deleted && Store.monthKey(e.date) === ym && e.recurringId === r.id),
      fromTemplate: true,
    }));
  }

  function renderBills() {
    const ym = currentYM();
    const rows = (state.recurring || []).filter((row) => !row.deleted);
    return `<p class="muted">${t('confirmBillsHint')}</p>
      <div class="stack">${rows.map((row) => `<div class="kv"><span class="selectable">${escapeHtml(catName(row.categoryId))}</span><strong class="money selectable" dir="ltr">${moneyText(row.amount)}</strong></div>`).join('') || `<div class="empty">${t('noEntries')}</div>`}</div>
      <button type="button" class="btn block" id="copy-last-month-bills">${t('copyLastMonthBills')}</button>
      <button type="button" class="btn block" id="copy-template-bills">${t('copyTemplateBills')}</button>
      <button type="button" class="btn primary block" id="confirm-bills">${t('confirmBills')}</button>
      <p class="muted">${escapeHtml(ym)}</p>`;
  }

  function bindBills(root) {
    const copyBills = $('#copy-last-month-bills', root);
    if (copyBills) {
      copyBills.addEventListener('click', () => {
        const candidates = lastMonthBillCandidates();
        const fresh = candidates.filter((row) => !row.exists);
        if (!candidates.length) {
          toast(t('copyLastMonthEmpty'));
          return;
        }
        if (!fresh.length) {
          toast(t('copyLastMonthNone'));
          return;
        }
        const preview = fresh.slice(0, 8).map((row) => `${catName(row.categoryId)}: ${moneyText(row.amount)}`).join('\n');
        const more = fresh.length > 8 ? `\n… +${fresh.length - 8}` : '';
        if (!confirm(`${t('copyLastMonthBillsConfirm')}\n\n${preview}${more}`)) return;
        const ym = currentYM();
        const now = new Date().toISOString();
        const added = [];
        const revived = [];
        fresh.forEach((row) => {
          const day = '01';
          const template = (state.recurring || []).find((r) => r.id === row.recurringId);
          const useDay = template ? String(Math.min(28, Math.max(1, template.day || 1))).padStart(2, '0') : day;
          const id = ('r-' + row.recurringId + '-' + ym).slice(0, 80);
          const buried = state.entries.find((e) => e.id === id && e.deleted);
          if (buried) {
            revived.push({
              row: buried,
              snapshot: Object.assign({}, buried),
            });
            buried.deleted = false;
            buried.deletedAt = '';
            buried.undeletedAt = now;
            buried.amount = row.amount;
            buried.categoryId = row.categoryId;
            buried.date = ym + '-' + useDay;
            buried.recurringId = row.recurringId;
            buried.note = row.note || '';
            buried.updatedAt = now;
            if (window.HouseholdSync) window.HouseholdSync.stampEntry(buried);
            return;
          }
          if (state.entries.some((e) => e.id === id && !e.deleted)) return;
          const entry = {
            id,
            type: 'expense',
            categoryId: row.categoryId,
            amount: row.amount,
            date: ym + '-' + useDay,
            note: row.note || '',
            recurringId: row.recurringId,
            createdAt: now,
            updatedAt: now,
          };
          if (window.HouseholdSync) window.HouseholdSync.stampEntry(entry);
          state.entries.push(entry);
          added.push(entry);
        });
        if (!persist()) {
          added.forEach((entry) => {
            const idx = state.entries.indexOf(entry);
            if (idx >= 0) state.entries.splice(idx, 1);
          });
          revived.forEach((item) => {
            Object.keys(item.row).forEach((key) => {
              if (!(key in item.snapshot)) delete item.row[key];
            });
            Object.assign(item.row, item.snapshot);
          });
          return;
        }
        toast(t('copyLastMonthDone').replace('{n}', String(fresh.length)));
        closeModal();
        setView('history');
      });
    }
    const copyTemplates = $('#copy-template-bills', root);
    if (copyTemplates) {
      copyTemplates.addEventListener('click', () => {
        const candidates = templateBillCandidates();
        const fresh = candidates.filter((row) => !row.exists);
        if (!candidates.length) {
          toast(t('copyTemplatesEmpty'));
          return;
        }
        if (!fresh.length) {
          toast(t('copyLastMonthNone'));
          return;
        }
        const preview = fresh.slice(0, 8).map((row) => `${catName(row.categoryId)}: ${moneyText(row.amount)}`).join('\n');
        const more = fresh.length > 8 ? `\n… +${fresh.length - 8}` : '';
        if (!confirm(`${t('copyTemplateBillsConfirm')}\n\n${preview}${more}`)) return;
        const ym = currentYM();
        const now = new Date().toISOString();
        const added = [];
        const revived = [];
        fresh.forEach((row) => {
          const template = (state.recurring || []).find((r) => r.id === row.recurringId);
          const useDay = template ? String(Math.min(28, Math.max(1, template.day || 1))).padStart(2, '0') : '01';
          const id = ('r-' + row.recurringId + '-' + ym).slice(0, 80);
          const buried = state.entries.find((e) => e.id === id && e.deleted);
          if (buried) {
            revived.push({ row: buried, snapshot: Object.assign({}, buried) });
            buried.deleted = false;
            buried.deletedAt = '';
            buried.undeletedAt = now;
            buried.amount = row.amount;
            buried.categoryId = row.categoryId;
            buried.date = ym + '-' + useDay;
            buried.recurringId = row.recurringId;
            buried.note = row.note || '';
            buried.updatedAt = now;
            if (window.HouseholdSync) window.HouseholdSync.stampEntry(buried);
            return;
          }
          if (state.entries.some((e) => e.id === id && !e.deleted)) return;
          const entry = {
            id,
            type: 'expense',
            categoryId: row.categoryId,
            amount: row.amount,
            date: ym + '-' + useDay,
            note: row.note || '',
            recurringId: row.recurringId,
            createdAt: now,
            updatedAt: now,
          };
          if (window.HouseholdSync) window.HouseholdSync.stampEntry(entry);
          state.entries.push(entry);
          added.push(entry);
        });
        if (!persist()) {
          added.forEach((entry) => {
            const idx = state.entries.indexOf(entry);
            if (idx >= 0) state.entries.splice(idx, 1);
          });
          revived.forEach((item) => {
            Object.keys(item.row).forEach((key) => {
              if (!(key in item.snapshot)) delete item.row[key];
            });
            Object.assign(item.row, item.snapshot);
          });
          return;
        }
        toast(t('copyLastMonthDone').replace('{n}', String(fresh.length)));
        closeModal();
        setView('history');
      });
    }
    const btn = $('#confirm-bills', root);
    if (!btn) return;
    btn.addEventListener('click', () => {
      const ym = currentYM();
      (state.recurring || []).forEach((r) => {
        if (r.deleted) return;
        const setupId = 'setup-exp-' + String(r.id).replace('setup-rec-', '');
        const exists = state.entries.some((e) => !e.deleted && Store.monthKey(e.date) === ym && (e.recurringId === r.id || e.id === setupId));
        if (exists) return;
        const id = ('r-' + r.id + '-' + ym).slice(0, 80);
        const buried = state.entries.find((e) => e.id === id && e.deleted);
        const day = String(Math.min(28, Math.max(1, r.day))).padStart(2, '0');
        if (buried) {
          const stamp = new Date().toISOString();
          buried.deleted = false;
          buried.deletedAt = '';
          buried.undeletedAt = stamp;
          buried.amount = Number(r.amount);
          buried.categoryId = r.categoryId;
          buried.date = ym + '-' + day;
          buried.recurringId = r.id;
          buried.updatedAt = stamp;
          if (window.HouseholdSync) window.HouseholdSync.stampEntry(buried);
          return;
        }
        const row = {
          id,
          type: 'expense',
          categoryId: r.categoryId,
          amount: Number(r.amount),
          date: ym + '-' + day,
          note: r.note || '',
          recurringId: r.id,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        if (window.HouseholdSync) window.HouseholdSync.stampEntry(row);
        state.entries.push(row);
      });
      state.setup = state.setup || {};
      state.setup.billsMonth = ym;
      state.setup.updatedAt = new Date().toISOString();
      persist();
      toast(t('saved'));
      closeModal();
      setView('home');
    });
  }

  function parseBankCsv(text) {
    return Store.parseBankCsv(text);
  }

  function renderCsv() {
    return `<p class="muted">${t('csvHint')}</p>
      <label for="csv-paste">${t('csvPaste')}</label>
      <textarea id="csv-paste" rows="6"></textarea>
      <label class="btn block" for="csv-file">${t('importFile')}<input id="csv-file" type="file" accept=".csv,text/csv" class="sr-only" /></label>
      <div id="csv-preview" class="stack"></div>
      <p class="muted" id="csv-stats"></p>
      <button type="button" class="btn primary block" id="csv-import">${t('csvImport')}</button>`;
  }

  function bindCsv(root) {
    let rows = [];
    let skipped = 0;
    const paint = () => {
      const box = $('#csv-preview', root);
      const stats = $('#csv-stats', root);
      box.innerHTML = rows.slice(0, 12).map((row) => `<div class="kv"><span>${escapeHtml(row.date)} · ${escapeHtml(row.merchant || row.note || catName(row.categoryId))} · ${row.type === 'income' ? t('quickIncome') : t('quickExpense')}</span><strong>${moneyText(row.amount)}</strong></div>`).join('');
      if (stats) stats.textContent = t('importSummary').replace('{ok}', String(rows.length)).replace('{skip}', String(skipped));
    };
    $('#csv-paste', root).addEventListener('input', (ev) => {
      rows = parseBankCsv(ev.target.value);
      skipped = rows.skipped || 0;
      paint();
    });
    $('#csv-file', root).addEventListener('change', async (ev) => {
      const file = ev.target.files && ev.target.files[0];
      if (file) {
        rows = parseBankCsv(await file.text());
        skipped = rows.skipped || 0;
        paint();
      }
    });
    $('#csv-import', root).addEventListener('click', () => {
      if (!rows.length) {
        toast(t('importSummary').replace('{ok}', '0').replace('{skip}', String(skipped || 0)));
        return;
      }
      const entries = Store.bankRowsToEntries(rows);
      entries.forEach((entry) => {
        if (window.HouseholdSync) window.HouseholdSync.stampEntry(entry);
        state.entries.push(entry);
      });
      if (!persist()) {
        entries.forEach((entry) => {
          const idx = state.entries.indexOf(entry);
          if (idx >= 0) state.entries.splice(idx, 1);
        });
        return;
      }
      toast(t('importSummary').replace('{ok}', String(entries.length)).replace('{skip}', String(skipped)));
      closeModal();
      setView('history');
    });
  }

  function finishOnboard() {
    storageSet(ONBOARD_KEY, '1');
    const root = $('#onboard');
    if (root) {
      root.classList.add('hidden');
      root.innerHTML = '';
    }
    try {
      if (history.state && history.state.onboard) history.replaceState(null, '', location.pathname + location.search + location.hash);
    } catch (e) { /* ignore */ }
  }

  function goalMonthly(goal) {
    if (!goal || !goal.targetDate) return Number(goal && goal.monthly) || 0;
    const end = new Date(goal.targetDate + 'T12:00:00');
    const now = new Date();
    const months = Math.max(1, (end.getFullYear() - now.getFullYear()) * 12 + (end.getMonth() - now.getMonth()));
    return Math.ceil(Math.max(0, Number(goal.target) - Number(goal.saved || 0)) / months);
  }

  function debtPlanHtml() {
    if (!window.BudgetGuide) return '';
    const plan = window.BudgetGuide.debtPlan(state, todayISO());
    if (!plan.items.length) return '';
    return `<div class="panel" style="box-shadow:none;margin:0 0 12px">
      ${plan.debtFree ? `<div class="kv"><span>${t('debtFree')}</span><strong>${escapeHtml(plan.debtFree)}</strong></div>` : ''}
      ${plan.items.map((row) => `<div class="kv"><span>${escapeHtml(row.name || '')} · ${escapeHtml(urgencyLabel(row.urgency))}</span><strong>${row.payoff ? escapeHtml(row.payoff) : '—'}</strong></div>`).join('')}
    </div>`;
  }

  function paintGuideHome() {
    const safeBox = $('#home-safe');
    const guideBox = $('#home-guide');
    if (!safeBox || !guideBox || !window.BudgetGuide) return;
    const ym = currentYM();
    const safe = window.BudgetGuide.safeToSpend(state, ym, todayISO());
    if (safe.planned > 0) {
      safeBox.classList.remove('hidden');
      safeBox.innerHTML = `<div class="muted">${t('safeToday')}</div>
        <div class="value money" dir="ltr">${safe.over ? escapeHtml(t('safeOver')) : moneyText(safe.today)}</div>
        <div class="muted">${t('safeHint')}</div>
        <div class="kv"><span>${t('plannedLeft')}</span><strong dir="ltr">${moneyText(safe.left)}</strong></div>
        <div class="kv"><span>${t('leftThisMonth')}</span><strong dir="ltr">${moneyText(Store.mesilaBalances(state, ym, String(new Date().getFullYear())).cashBalance)}</strong></div>`;
    } else {
      safeBox.classList.add('hidden');
      safeBox.innerHTML = '';
    }
    const answers = (state.setup && state.setup.answers) || {};
    const week = Math.floor(Date.now() / 604800000) % window.SETUP_ESTIMATES.principles.length;
    const principle = window.SETUP_ESTIMATES.principles[week];
    const upcoming = window.BudgetGuide.upcoming(state, todayISO(), answers);
    const fund = window.BudgetGuide.yearlyFund(state, String(new Date().getFullYear()));
    const meeting = (state.meetings && state.meetings[ym]) || {};
    const billsDue = (state.recurring || []).some((row) => !row.deleted) && (!state.setup || state.setup.billsMonth !== ym);
    guideBox.classList.remove('hidden');
    guideBox.innerHTML = `
      <strong>${t('principleTitle')}</strong>
      <p>${escapeHtml(state.lang === 'ru' ? principle.ru : principle.he)}</p>
      <button type="button" class="btn" id="principle-go">${t('onboardNext')}</button>
      ${billsDue ? `<button type="button" class="btn primary block" id="home-bills" style="margin-top:8px">${t('monthBills')}</button>` : ''}
      <div class="kv" style="margin-top:10px"><span>${t('fundStatus')}</span><strong dir="ltr">${moneyText(fund.balance)}</strong></div>
      <div class="muted">${t('fundHint')}</div>
      <div class="muted">${t('yearlyFund')}: ${moneyText(Number((state.funds && state.funds.yearlyMonthly) || fund.suggested))}</div>
      <button type="button" class="btn primary" id="fund-deposit">${(state.funds && state.funds.yearlyDepositMonth) === ym ? t('fundDeposited') : t('fundDeposit')}</button>
      <button type="button" class="btn" id="fund-apply">${t('fundSetMonthly')}</button>
      <strong style="display:block;margin-top:12px">${t('timelineTitle')}</strong>
      ${upcoming.map((row) => `<div class="kv"><span>${escapeHtml(state.lang === 'ru' ? row.ru : row.he)} · ${row.days} ${t('daysLeft')}</span><strong>${moneyText(row.amount)}</strong></div>
        <div class="muted">${row.covered ? t('fundCovers') : t('fundShort')}</div>`).join('') || `<div class="muted">${t('noEntries')}</div>`}
      <button type="button" class="btn block" id="home-meeting" style="margin-top:8px">${meeting.conclusion ? t('meetingDone') : t('meetingStart')}</button>`;
    const go = $('#principle-go', guideBox);
    if (go) go.addEventListener('click', () => {
      setView('more');
      openMorePanel(principle.action === 'snapshot' ? 'snapshot' : principle.action);
    });
    const bills = $('#home-bills', guideBox);
    if (bills) bills.addEventListener('click', () => { setView('more'); openMorePanel('bills'); });
    const apply = $('#fund-apply', guideBox);
    if (apply) apply.addEventListener('click', () => {
      state.funds = state.funds || {};
      state.funds.yearlyMonthly = fund.suggested;
      state.fundsUpdatedAt = new Date().toISOString();
      persist({ settings: 'funds' });
      toast(t('saved'));
      renderHome();
    });
    const deposit = $('#fund-deposit', guideBox);
    if (deposit) deposit.addEventListener('click', () => {
      state.funds = state.funds || {};
      if (state.funds.yearlyDepositMonth === ym) {
        toast(t('fundDeposited'));
        return;
      }
      const amount = Number(state.funds.yearlyMonthly) || fund.suggested;
      if (!(amount > 0)) return;
      state.funds.yearlyMonthly = amount;
      state.funds.yearlySetAside = Number(state.funds.yearlySetAside || 0) + amount;
      state.funds.yearlyDepositMonth = ym;
      state.fundsUpdatedAt = new Date().toISOString();
      persist({ settings: 'funds' });
      toast(t('saved'));
      renderHome();
    });
    const meet = $('#home-meeting', guideBox);
    if (meet) meet.addEventListener('click', () => {
      const row = (state.meetings && state.meetings[currentYM()]) || {};
      meetingStep = row.step >= 5 ? 4 : Math.min(4, Number(row.step) || 0);
      setView('more');
      openMorePanel('meeting');
    });
  }

  function renderSnapshot() {
    const snap = window.BudgetGuide.snapshot(state, currentYM(), String(new Date().getFullYear()));
    const finding = { gap: t('findingGap'), debtShare: t('findingDebt'), net: t('findingNet'), steady: t('findingSteady') };
    return `<div class="kv"><span>${t('snapshotIncome')}</span><strong>${moneyText(snap.income)}</strong></div>
      <div class="kv"><span>${t('snapshotExpense')}</span><strong>${moneyText(snap.expenses)}</strong></div>
      <div class="kv"><span>${t('snapshotGapNoDebt')}</span><strong>${moneyText(snap.diffNoDebt)}</strong></div>
      <div class="kv"><span>${t('snapshotGapDebt')}</span><strong>${moneyText(snap.diffDebt)}</strong></div>
      <div class="kv"><span>${t('debtMonthly')}</span><strong>${moneyText(snap.debtMonthly)}</strong></div>
      <div class="kv"><span>${t('debtsTitle')}</span><strong>${moneyText(snap.debtTotal)}</strong></div>
      <div class="kv"><span>${t('netWorth')}</span><strong>${moneyText(snap.netWorth)}</strong></div>
      <div class="stack" style="margin-top:10px">${snap.findings.map((key) => `<p>${escapeHtml(finding[key] || key)}</p>`).join('')}</div>`;
  }

  function renderMeeting() {
    const ym = currentYM();
    const row = (state.meetings && state.meetings[ym]) || { step: 0, conclusion: '', husband: false, wife: false };
    const steps = [t('meetingBalance'), t('meetingFund'), t('meetingDebts'), t('meetingPlan'), t('meetingClose')];
    const m = Store.mesilaBalances(state, ym, String(new Date().getFullYear()));
    const fund = window.BudgetGuide.yearlyFund(state, String(new Date().getFullYear()));
    const detail = [
      moneyText(m.monthlyBalance),
      moneyText(fund.balance),
      moneyText(m.debtTotal),
      moneyText(window.BudgetGuide.planAmount(state, 'monthly')),
      row.conclusion || '',
    ];
    const saved = row.step >= 5 ? 4 : Math.min(4, Number(row.step) || 0);
    const step = Math.min(4, meetingStep || saved);
    return `<p class="muted">${t('meetingHint')}</p>
      ${copyShareBar({ copyId: 'meeting-copy', shareId: 'meeting-share' })}
      <strong>${escapeHtml(steps[step])}</strong>
      <p class="selectable">${escapeHtml(detail[step])}</p>
      ${step === 4 ? `<div class="field"><label for="meeting-note">${t('meetingClose')}</label><input id="meeting-note" value="${escapeHtml(row.conclusion || '')}" /></div>` : ''}
      <button type="button" class="btn primary block" id="meeting-next" style="margin-top:8px">${step === 4 ? t('meetingDone') : t('meetingNext')}</button>
      <button type="button" class="btn block" id="meet-husband">${t('confirmHusband')}</button>
      <button type="button" class="btn block" id="meet-wife">${t('confirmWife')}</button>
      <p class="muted">${row.husband ? t('confirmHusband') : ''} ${row.wife ? t('confirmWife') : ''}</p>`;
  }

  function saveMeeting(patch) {
    const ym = currentYM();
    state.meetings = state.meetings || {};
    const prev = state.meetings[ym] || {};
    state.meetings[ym] = Object.assign({ step: 0, conclusion: '', husband: false, wife: false }, prev, patch, { updatedAt: new Date().toISOString() });
    persist();
  }

  function bindMeeting(root) {
    bindCopyShare(root, () => meetingSummaryText(), { copyId: 'meeting-copy', shareId: 'meeting-share', title: t('meetingTitle') });
    $('#meeting-next', root).addEventListener('click', () => {
      const note = $('#meeting-note', root);
      const current = Math.min(4, meetingStep || 0);
      if (current >= 4) {
        saveMeeting({ step: 5, conclusion: note ? note.value : '' });
        closeModal();
        setView('home');
        return;
      }
      meetingStep += 1;
      saveMeeting({ step: meetingStep });
      openMorePanel('meeting');
    });
    $('#meet-husband', root).addEventListener('click', () => { saveMeeting({ husband: true }); openMorePanel('meeting'); });
    $('#meet-wife', root).addEventListener('click', () => { saveMeeting({ wife: true }); openMorePanel('meeting'); });
  }

  function renderWishes() {
    const today = todayISO();
    const rows = (state.wishes || []).filter((row) => !row.deleted && !row.decided);
    return `<form id="wish-form" class="stack">
        <div class="field"><label>${t('debtName')}</label><input name="name" required /></div>
        <div class="field"><label>${t('amount')}</label><input name="amount" type="number" min="1" required /></div>
        <div class="setup-chips">
          <button type="submit" class="setup-chip" name="kind" value="want">${t('wishWant')}</button>
          <button type="submit" class="setup-chip" name="kind" value="need">${t('wishNeed')}</button>
        </div>
      </form>
      <div class="stack">${rows.map((row) => {
        const ready = row.kind === 'need' || (Date.now() - Date.parse(row.createdAt)) >= 7 * 86400000;
        return `<div class="panel" style="box-shadow:none" data-wish="${escapeHtml(row.id)}">
          <strong>${escapeHtml(row.name)}</strong> · ${moneyText(row.amount)}
          <div class="muted">${ready ? t('wishStill') : t('wishWait')}</div>
          ${ready ? `<button type="button" class="btn" data-wish-goal>${t('wishGoal')}</button>
            <button type="button" class="btn" data-wish-drop>${t('wishDrop')}</button>` : ''}
        </div>`;
      }).join('')}</div>`;
  }

  function bindWishes(root) {
    $('#wish-form', root).addEventListener('submit', (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const kind = (ev.submitter && ev.submitter.value) || 'want';
      state.wishes = state.wishes || [];
      state.wishes.push({
        id: Store.uid(),
        name: String(fd.get('name') || '').trim(),
        amount: readMoneyField(fd.get('amount')),
        kind,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      persist();
      openMorePanel('wishes');
    });
    root.querySelectorAll('[data-wish]').forEach((card) => {
      const row = (state.wishes || []).find((item) => item.id === card.dataset.wish);
      const goalBtn = card.querySelector('[data-wish-goal]');
      const dropBtn = card.querySelector('[data-wish-drop]');
      if (goalBtn) goalBtn.addEventListener('click', () => {
        row.decided = 'goal';
        row.updatedAt = new Date().toISOString();
        state.goals.push({ id: Store.uid(), name: row.name, target: row.amount, saved: 0, updatedAt: row.updatedAt });
        persist();
        openMorePanel('wishes');
      });
      if (dropBtn) dropBtn.addEventListener('click', () => {
        row.decided = 'drop';
        row.updatedAt = new Date().toISOString();
        persist();
        openMorePanel('wishes');
      });
    });
  }

  function renderDocs() {
    const docs = window.SETUP_ESTIMATES.documents || [];
    const have = state.documents || {};
    const done = docs.filter((row) => have[row.id]).length;
    return `<p>${t('docsProgress')}: ${done}/${docs.length}</p>
      <div class="stack">${docs.map((row) => `<label class="legacy-toggle"><input type="checkbox" data-doc="${row.id}" ${have[row.id] ? 'checked' : ''} /> ${escapeHtml(state.lang === 'ru' ? row.ru : row.he)}</label>`).join('')}</div>`;
  }

  function bindDocs(root) {
    root.querySelectorAll('[data-doc]').forEach((box) => {
      box.addEventListener('change', () => {
        state.documents = state.documents || {};
        state.documents[box.dataset.doc] = box.checked;
        state.docsUpdatedAt = new Date().toISOString();
        persist();
      });
    });
  }

  function renderSplit() {
    const example = Object.assign({}, window.SETUP_ESTIMATES.splitExample, state.splitRef || {});
    const actual = window.BudgetGuide.actualSplit(state, currentYM());
    return `<p class="muted">${t('splitHint')}</p>
      ${['food', 'housing', 'education', 'other'].map((key) => `<div class="field"><label>${t(key === 'food' ? 'splitFood' : key === 'housing' ? 'splitHousing' : key === 'education' ? 'splitEducation' : 'splitOther')}</label>
        <input data-split="${key}" type="number" min="0" max="100" value="${example[key] || 0}" />
        <div class="muted">${actual.shares[key] || 0}%</div></div>`).join('')}
      <button type="button" class="btn primary block" id="split-save">${t('save')}</button>`;
  }

  function bindSplit(root) {
    $('#split-save', root).addEventListener('click', () => {
      const next = {};
      root.querySelectorAll('[data-split]').forEach((input) => { next[input.dataset.split] = Number(input.value) || 0; });
      state.splitRef = next;
      state.splitUpdatedAt = new Date().toISOString();
      persist();
      toast(t('saved'));
    });
  }

  function hasSavedHouseholdData() {
    if (liveList().length) return true;
    if (state.setup && (state.setup.generated || (state.setup.answers && Object.keys(state.setup.answers).length))) return true;
    if (state.plans && Object.keys(state.plans).some((id) => state.plans[id] && Number(state.plans[id].amount) > 0 && !state.plans[id].deleted)) return true;
    if ((state.recurring || []).some((row) => row && !row.deleted)) return true;
    if ((state.debts || []).some((row) => row && !row.deleted)) return true;
    if ((state.goals || []).some((row) => row && !row.deleted)) return true;
    const snap = window.HouseholdSync ? window.HouseholdSync.snapshot() : null;
    if (snap && snap.mode === 'household') return true;
    return false;
  }

  function renderLearn() {
    const cards = window.MESILA_LEARN || [];
    if (!cards.length) return `<div class="empty">${t('noEntries')}</div>`;
    return `<p class="muted">${t('learnHint')}</p>
      <div class="stack learn-stack">${cards.map((card, idx) => `
        <button type="button" class="learn-card" data-learn="${idx}" aria-expanded="false">
          <strong>${escapeHtml(state.lang === 'ru' ? card.ruTitle : card.heTitle)}</strong>
          <span class="learn-body hidden">${escapeHtml(state.lang === 'ru' ? card.ru : card.he)}</span>
        </button>`).join('')}</div>`;
  }

  function bindLearn(root) {
    root.querySelectorAll('[data-learn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const body = btn.querySelector('.learn-body');
        const open = body && body.classList.contains('hidden');
        root.querySelectorAll('.learn-body').forEach((el) => el.classList.add('hidden'));
        root.querySelectorAll('[data-learn]').forEach((el) => el.setAttribute('aria-expanded', 'false'));
        if (open && body) {
          body.classList.remove('hidden');
          btn.setAttribute('aria-expanded', 'true');
        }
      });
    });
  }

  function renderExercises() {
    const classify = window.MESILA_CLASSIFY_EXERCISE || [];
    const wants = [
      { id: 'bread', he: 'לחם לשבת', ru: 'Хлеб на шабат', answer: 'need' },
      { id: 'phone', he: 'טלפון חדש כי יצא דגם', ru: 'Новый телефон из‑за модели', answer: 'want' },
      { id: 'rent', he: 'שכר דירה', ru: 'Аренда', answer: 'need' },
      { id: 'toys', he: 'צעצוע נוסף לילד', ru: 'Ещё одна игрушка', answer: 'want' },
      { id: 'med', he: 'תרופה לילד', ru: 'Лекарство ребёнку', answer: 'need' },
      { id: 'cafe', he: 'קפה במכולת בהקפה', ru: 'Кофе в долг в лавке', answer: 'want' },
    ];
    const questions = window.MESILA_QUESTIONS || [];
    const checklist = window.MESILA_CHECKLIST || [];
    const classLabels = {
      fixed: t('classFixed'),
      variable: t('classVariable'),
      ongoing: t('classOngoing'),
      yearly: t('classYearly'),
    };
    return `
      <div class="stack">
        <section class="panel" style="box-shadow:none;margin:0">
          <h3>${t('wantsNeedsTitle')}</h3>
          <p class="muted">${t('wantsNeedsHint')}</p>
          <div class="stack" id="wants-exercise">${wants.map((row) => `
            <div class="exercise-row" data-want="${row.id}" data-answer="${row.answer}">
              <strong>${escapeHtml(state.lang === 'ru' ? row.ru : row.he)}</strong>
              <div class="setup-chips">
                <button type="button" class="setup-chip" data-pick="need" aria-label="${t('needLabel')}">${t('needLabel')}</button>
                <button type="button" class="setup-chip" data-pick="want" aria-label="${t('wantLabel')}">${t('wantLabel')}</button>
              </div>
              <div class="field-error" data-feedback aria-live="polite"></div>
            </div>`).join('')}</div>
        </section>
        <section class="panel" style="box-shadow:none;margin:0">
          <h3>${t('classifyTitle')}</h3>
          <p class="muted">${t('classifyHint')}</p>
          <div class="stack" id="classify-exercise">${classify.map((row) => `
            <div class="exercise-row" data-classify="${row.id}" data-answer="${row.answer}">
              <strong>${escapeHtml(state.lang === 'ru' ? row.ru : row.he)}</strong>
              <div class="setup-chips">
                ${Object.keys(classLabels).map((key) => `<button type="button" class="setup-chip" data-pick="${key}" aria-label="${escapeHtml(classLabels[key])}">${escapeHtml(classLabels[key])}</button>`).join('')}
              </div>
              <div class="field-error" data-feedback aria-live="polite"></div>
            </div>`).join('')}</div>
        </section>
        <section class="panel" style="box-shadow:none;margin:0">
          <h3>${t('docsChecklistTitle')}</h3>
          <div class="stack" id="mesila-checklist">${checklist.map((group) => `
            <div>
              <strong>${escapeHtml(state.lang === 'ru' ? group.groupRu : group.groupHe)}</strong>
              ${(group.items || []).map((item) => {
                const checked = !!(state.mesilaDocs && state.mesilaDocs[item.id]);
                return `<label class="legacy-toggle"><input type="checkbox" data-doc="${escapeHtml(item.id)}" ${checked ? 'checked' : ''} /> ${escapeHtml(state.lang === 'ru' ? item.ru : item.he)}</label>`;
              }).join('')}
            </div>`).join('')}</div>
        </section>
        <section class="panel" style="box-shadow:none;margin:0">
          <h3>${t('mesilaQuestionsTitle')}</h3>
          <div class="stack">${questions.map((q) => {
            const val = state.mesilaAnswers && state.mesilaAnswers[q.id];
            return `<div class="exercise-row" data-q="${escapeHtml(q.id)}">
              <strong>${escapeHtml(state.lang === 'ru' ? q.ru : q.he)}</strong>
              <div class="setup-chips">
                <button type="button" class="setup-chip" data-ans="yes" aria-pressed="${val === 'yes' ? 'true' : 'false'}">${t('debtsYes')}</button>
                <button type="button" class="setup-chip" data-ans="no" aria-pressed="${val === 'no' ? 'true' : 'false'}">${t('debtsNo')}</button>
              </div>
            </div>`;
          }).join('')}</div>
        </section>
      </div>`;
  }

  function bindExercises(root) {
    root.querySelectorAll('[data-want], [data-classify]').forEach((row) => {
      row.querySelectorAll('[data-pick]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const ok = btn.dataset.pick === row.dataset.answer;
          const feedback = row.querySelector('[data-feedback]');
          if (feedback) feedback.textContent = ok ? t('exerciseCorrect') : t('exerciseRetry');
          row.querySelectorAll('[data-pick]').forEach((chip) => chip.setAttribute('aria-pressed', chip === btn ? 'true' : 'false'));
        });
      });
    });
    root.querySelectorAll('[data-doc]').forEach((input) => {
      input.addEventListener('change', () => {
        state.mesilaDocs = state.mesilaDocs || {};
        state.mesilaDocs[input.dataset.doc] = !!input.checked;
        state.mesilaDocsUpdatedAt = new Date().toISOString();
        persist({ settings: true });
      });
    });
    root.querySelectorAll('[data-q]').forEach((row) => {
      row.querySelectorAll('[data-ans]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.mesilaAnswers = state.mesilaAnswers || {};
          state.mesilaAnswers[row.dataset.q] = btn.dataset.ans;
          state.mesilaAnswersUpdatedAt = new Date().toISOString();
          row.querySelectorAll('[data-ans]').forEach((chip) => chip.setAttribute('aria-pressed', chip === btn ? 'true' : 'false'));
          persist({ settings: true });
        });
      });
    });
  }

  function renderForms() {
    const incomeLines = [
      { id: 'inc-husband', he: 'שכר / הכנסה – בעל', ru: 'Зарплата / доход — муж' },
      { id: 'inc-wife', he: 'שכר / הכנסה – אשה', ru: 'Зарплата / доход — жена' },
      { id: 'inc-kids', he: 'קצבת ילדים', ru: 'Детское пособие' },
      { id: 'inc-other', he: 'מקור אחר', ru: 'Другой источник' },
    ];
    const expenseLines = [
      { id: 'exp-housing', he: 'דיור', ru: 'Жильё' },
      { id: 'exp-food', he: 'מזון', ru: 'Еда' },
      { id: 'exp-tuition', he: 'שכר לימוד', ru: 'Учёба' },
      { id: 'exp-utilities', he: 'חשבונות שוטפים', ru: 'Текущие счета' },
      { id: 'exp-transport', he: 'תחבורה', ru: 'Транспорт' },
      { id: 'exp-other', he: 'אחר', ru: 'Прочее' },
    ];
    const yearlyLines = [
      { id: 'yr-pesach', he: 'פסח (תוספת)', ru: 'Песах (сверх обычного)' },
      { id: 'yr-tishrei', he: 'חגי תשרי (תוספת)', ru: 'Тишрей (сверх обычного)' },
      { id: 'yr-summer', he: 'קיץ / בין הזמנים', ru: 'Лето / каникулы' },
      { id: 'yr-school', he: 'תחילת שנה', ru: 'Начало учебного года' },
    ];
    const forms = state.mesilaForms || {};
    const lineHtml = (lines, prefix) => lines.map((line) => {
      const val = forms[`${prefix}:${line.id}`] || '';
      return `<div class="field"><label for="form-${prefix}-${line.id}">${escapeHtml(state.lang === 'ru' ? line.ru : line.he)}</label>
        <input id="form-${prefix}-${line.id}" class="touch-field" type="text" inputmode="decimal" data-form="${prefix}:${line.id}" value="${escapeHtml(String(val))}" /></div>`;
    }).join('');
    return `
      <p class="muted">${t('formsHint')}</p>
      <div class="print-forms" id="mesila-forms">
        <section class="panel printable-form">
          <h3>${t('formMonthly')}</h3>
          <h4>${t('income')}</h4>
          ${lineHtml(incomeLines, 'm-inc')}
          <h4>${t('expenses')}</h4>
          ${lineHtml(expenseLines, 'm-exp')}
        </section>
        <section class="panel printable-form">
          <h3>${t('formYearly')}</h3>
          ${lineHtml(yearlyLines, 'y')}
        </section>
        <section class="panel printable-form">
          <h3>${t('formTrack')}</h3>
          <div class="field"><label for="form-track-notes">${t('note')}</label>
            <textarea id="form-track-notes" class="touch-field" rows="4" maxlength="4000" data-form="track:notes">${escapeHtml(forms['track:notes'] || '')}</textarea></div>
        </section>
      </div>
      <div class="btn-row">
        <button type="button" class="btn primary block" id="forms-save">${t('save')}</button>
        <button type="button" class="btn block" id="forms-print">${t('printForms')}</button>
      </div>`;
  }

  function bindForms(root) {
    const saveForms = () => {
      const next = Object.assign({}, state.mesilaForms || {});
      let tooSmall = false;
      root.querySelectorAll('[data-form]').forEach((input) => {
        const key = input.dataset.form;
        if (input.tagName === 'TEXTAREA') {
          next[key] = String(input.value || '').slice(0, 4000);
          return;
        }
        const parsed = normalizeAmountInput(input.value);
        if (String(input.value || '').trim() && parsed.tooSmall) tooSmall = true;
        next[key] = parsed.value;
        if (parsed.value) input.value = parsed.value;
      });
      if (tooSmall) {
        toast(t('amountTooSmall'));
        return false;
      }
      state.mesilaForms = next;
      state.mesilaFormsUpdatedAt = new Date().toISOString();
      if (!persist({ settings: true })) return false;
      return true;
    };
    $('#forms-save', root).addEventListener('click', () => {
      if (saveForms()) toast(t('saved'));
    });
    $('#forms-print', root).addEventListener('click', () => {
      if (!saveForms()) return;
      const backdrop = document.getElementById('modal-backdrop');
      document.body.classList.add('printing-forms');
      if (backdrop) backdrop.classList.add('print-root');
      let cleared = false;
      const clearPrint = () => {
        if (cleared) return;
        cleared = true;
        document.body.classList.remove('printing-forms');
        if (backdrop) backdrop.classList.remove('print-root');
        window.removeEventListener('afterprint', clearPrint);
      };
      window.addEventListener('afterprint', clearPrint);
      window.print();
      setTimeout(clearPrint, 60000);
    });
  }

  function maybeShowOnboard() {
    if (storageGet(ONBOARD_KEY) === '1') return;
    if (hasSavedHouseholdData()) return;
    if (location.hash && location.hash.includes('join=')) return;
    if ($('#household-join')) return;
    onboardStep = 0;
    armOnboardHistory();
    renderOnboard();
  }

  function init() {
    try {
      applyTheme();
    } catch (e) {
      console.warn('theme init failed', e);
    }
    paintStorageBanner();
    applyDir();
    renderStaticLabels();
    bindGlobal();
    window.addEventListener('popstate', () => {
      const root = $('#onboard');
      if (!root || root.classList.contains('hidden')) return;
      if (onboardStep > 0) {
        onboardStep -= 1;
        renderOnboard();
        return;
      }
      // Stay on the first step — do not mark onboarding complete.
      armOnboardHistory();
    });
    const homeAdd = $('#home-add');
    if (homeAdd) homeAdd.addEventListener('click', () => openEntryModal(null));
    const themeBtn = $('#theme-toggle');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const next = resolvedTheme() === 'dark' ? 'light' : 'dark';
        storageSet(THEME_KEY, next);
        applyTheme();
      });
      themeBtn.addEventListener('contextmenu', (ev) => {
        ev.preventDefault();
        const on = storageGet(TEXT_KEY) === '1';
        if (on) storageRemove(TEXT_KEY);
        else storageSet(TEXT_KEY, '1');
        applyTheme();
        toast(t('largeText'));
      });
    }
    const mesilaHelp = $('#mesila-help');
    if (mesilaHelp) {
      mesilaHelp.addEventListener('click', (ev) => {
        ev.preventDefault();
        const text = $('#mesila-help-text');
        const open = text && text.classList.contains('hidden');
        if (text) text.classList.toggle('hidden', !open);
        mesilaHelp.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }
    if (window.HouseholdSync) {
      window.HouseholdSync.onChange(() => {
        paintSyncStatus();
        if (currentView === 'home') renderHome();
        if (currentView === 'history') renderHistory();
        const snap = window.HouseholdSync.snapshot();
        const paint = `${snap.mode}:${snap.status}`;
        if (paint !== lastSyncPaint) {
          lastSyncPaint = paint;
          refreshOpenHousehold();
          if (location.hash && location.hash !== handledInviteHash && (snap.status === 'revoked' || snap.status === 'rekey' || snap.status === 'synced')) {
            handleInviteLink();
          }
        }
      });
      window.HouseholdSync.start();
      window.addEventListener('hashchange', () => { handleInviteLink(); });
      Promise.resolve(handleInviteLink()).finally(() => maybeShowOnboard());
    }
    setView('home');
    paintSyncStatus();
    if (!window.HouseholdSync) maybeShowOnboard();
    const splash = $('#splash');
    if (splash) setTimeout(() => splash.classList.add('hide'), 450);
    if ('serviceWorker' in navigator) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      navigator.serviceWorker.register('./sw.js').then((reg) => reg.update()).catch((err) => console.warn('SW register failed', err));
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || window.__swReloaded) return;
        window.__swReloaded = true;
        window.location.reload();
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
