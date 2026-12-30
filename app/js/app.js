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
    Store.save(state);
    if (window.HouseholdSync) window.HouseholdSync.schedule();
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

  function moneyText(n) {
    const v = Number(n) || 0;
    const abs = Math.abs(v);
    const whole = Math.abs(abs - Math.round(abs)) < 0.001;
    const formatted = abs.toLocaleString(state.lang === 'ru' ? 'ru-RU' : 'he-IL', {
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: 2,
    });
    return `${v < 0 ? '−' : ''}${t('currency')}${formatted}`;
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
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => {
      el.classList.remove('show');
      el.classList.remove('toast-action');
    }, opts && opts.action ? 4500 : 2200);
  }

  function applyTheme() {
    const saved = localStorage.getItem(THEME_KEY) || '';
    if (saved === 'light' || saved === 'dark') document.documentElement.setAttribute('data-theme', saved);
    else document.documentElement.removeAttribute('data-theme');
    document.documentElement.classList.toggle('text-lg', localStorage.getItem(TEXT_KEY) === '1');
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
    if (fab) fab.classList.toggle('fab-compact', name === 'reports' || name === 'more');
    const main = document.querySelector('main');
    if (main) main.scrollTop = 0;
    if (name === 'home') renderHome();
    if (name === 'history') renderHistory();
    if (name === 'reports') renderReports();
    if (name === 'more') renderMore();
  }

  function monthEntries(ym = currentYM()) {
    return Store.entriesForMonth(state, ym).sort((a, b) => (a.date < b.date ? 1 : -1));
  }

  function roleLabel(role) {
    if (role === 'husband') return t('roleHusband');
    if (role === 'wife') return t('roleWife');
    return t('roleOther');
  }

  function formatSyncTime(iso) {
    const date = new Date(iso);
    if (!iso || Number.isNaN(date.getTime())) return t('syncNever');
    return new Intl.DateTimeFormat(state.lang === 'ru' ? 'ru-RU' : 'he-IL', {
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
    const label = t(`sync_${snap.status}`) || snap.status;
    box.innerHTML = `${escapeHtml(label)} · ${escapeHtml(t('syncLast'))}: <bdi dir="ltr">${escapeHtml(when)}</bdi>`;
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

    const warnings = [];
    Object.entries(state.limits || {}).forEach(([catId, limit]) => {
      if (!limit) return;
      const used = Store.categorySpend(state, catId, ym);
      if (used > Number(limit)) warnings.push(`${catLabel(catId, state.lang)}: ${moneyText(used)} / ${moneyText(limit)}`);
    });
    const status = $('#home-status');
    if (status) {
      status.classList.remove('status-ok', 'status-warn', 'status-bad');
      if (warnings.length || balance < 0) {
        status.classList.add('status-bad');
        status.textContent = t('statusBad');
      } else if (m.weightedMonth < 0) {
        status.classList.add('status-warn');
        status.textContent = t('statusWarn');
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

    const list = $('#home-recent');
    const recent = entries.slice(0, 6);
    if (!recent.length) {
      list.innerHTML = `<div class="empty-state">${emptyIllustration()}<strong>${t('noEntries')}</strong><div class="muted">${t('noEntriesHint')}</div><button type="button" class="btn accent" id="empty-add" style="margin-top:12px">${t('emptyCta')}</button></div>`;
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
        <div class="title">${escapeHtml(catLabel(e.categoryId, state.lang))}</div>
        <div class="sub">${escapeHtml(e.date)}${e.note ? ' · ' + escapeHtml(e.note) : ''}${escapeHtml(classBit)}</div>
        ${byBit}
      </div>
      <div class="amt ${typeClass}">${signedMoney(e.type, e.amount)}</div>
      <div class="entry-actions">
        <button type="button" class="btn ghost" data-action="edit" aria-label="${t('edit')}">${t('edit')}</button>
        <button type="button" class="btn danger" data-action="delete" aria-label="${t('delete')}">${t('delete')}</button>
      </div>
    </article>`;
  }

  function bindEntryActions(root) {
    root.querySelectorAll('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.closest('[data-id]').dataset.id;
        if (btn.dataset.action === 'edit') openEntryModal(id);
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

    const box = $('#history-list');
    if (!list.length) {
      box.innerHTML = `<div class="empty">${t('noEntries')}</div>`;
      return;
    }
    box.innerHTML = list.map(entryCard).join('');
    bindEntryActions(box);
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
    const monthEntriesList = monthEntries(ym).filter((e) => e.type === 'expense' && !(window.isTransferCategory && window.isTransferCategory(e.categoryId)) && matchesMember(e, reportMember));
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
      if (!matchesMember(e, reportMember)) return;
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
    ];
    box.innerHTML = tools
      .map(
        (tool) => `<button type="button" class="tool-card" data-tool="${tool.id}">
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
    }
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
      const catIds = window.holidayCategoryIds ? window.holidayCategoryIds(h) : new Set([h.categoryId]);
      const actual = liveList()
        .filter((e) => e.type === 'expense' && catIds.has(e.categoryId) && hebrewYearOf(e.date) === year)
        .reduce((s, e) => s + Number(e.amount), 0);
      const rem = Number(plan.planned || 0) - actual;
      const pct = plan.planned ? Math.min(100, Math.round((actual / plan.planned) * 100)) : 0;
      return `<div class="panel" style="box-shadow:none;margin:0">
        <div class="row-between"><strong>${state.lang === 'ru' ? h.ru : h.he}</strong><span class="badge">${year}</span></div>
        <div class="field" style="margin-top:10px">
          <label>${t('planned')}</label>
          <input type="number" min="0" inputmode="decimal" data-holiday="${escapeHtml(h.id)}" value="${escapeHtml(String(Number(plan.planned) || 0))}" />
        </div>
        <div class="kv"><span>${t('actual')}</span><strong>${money(actual)}</strong></div>
        <div class="kv"><span>${t('remaining')}</span><strong>${money(rem)}</strong></div>
        <div class="progress ${actual > plan.planned && plan.planned ? 'warn' : ''}"><span style="width:${pct}%"></span></div>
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
        if (!row) {
          row = { id, categoryId: preset.categoryId, year, planned: 0 };
          state.holidays.push(row);
        }
        row.planned = Math.max(0, Number(input.value) || 0);
        row.categoryId = preset.categoryId;
        row.year = year;
        row.updatedAt = new Date().toISOString();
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
        amount: Number(fd.get('amount')),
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
        const amount = Number($('[data-repay-amount]', card).value);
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
        <button class="btn primary block" type="submit">${t('goalAdd')}</button>
      </form>
      <div class="stack">${(state.goals || []).filter((g) => !g.deleted).map((g) => {
        const pct = g.target ? Math.min(100, Math.round((Number(g.saved) / Number(g.target)) * 100)) : 0;
        return `<div class="panel" style="box-shadow:none;margin:0" data-goal="${escapeHtml(g.id)}">
          <div class="row-between"><strong>${escapeHtml(g.name)}</strong><span>${pct}%</span></div>
          <div class="kv"><span>${t('goalSaved')}</span><strong>${money(g.saved)}</strong></div>
          <div class="kv"><span>${t('goalTarget')}</span><strong>${money(g.target)}</strong></div>
          <div class="progress"><span style="width:${pct}%"></span></div>
          <div class="field"><label>${t('goalSaved')}</label><input type="number" min="0" value="${escapeHtml(String(Number(g.saved) || 0))}" data-goal-saved /></div>
          <div class="btn-row">
            <button type="button" class="btn primary" data-save-goal>${t('save')}</button>
            <button type="button" class="btn danger" data-del-goal>${t('delete')}</button>
          </div>
        </div>`;
      }).join('') || `<div class="empty muted">${t('noEntries')}</div>`}</div>`;
  }

  function bindGoals(root) {
    $('#goal-form', root).addEventListener('submit', (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      state.goals.push({
        id: Store.uid(),
        name: String(fd.get('name') || '').trim(),
        target: Number(fd.get('target')),
        saved: Number(fd.get('saved') || 0),
        updatedAt: new Date().toISOString(),
      });
      persist();
      toast(t('saved'));
      openMorePanel('goals');
    });
    root.querySelectorAll('[data-goal]').forEach((card) => {
      const id = card.dataset.goal;
      $('[data-save-goal]', card).addEventListener('click', () => {
        const g = state.goals.find((x) => x.id === id);
        g.saved = Number($('[data-goal-saved]', card).value) || 0;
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
          <div class="field"><label>${t('limitAmount')}</label><input type="number" min="0" inputmode="decimal" data-limit="${escapeHtml(c.id)}" value="${escapeHtml(limit === '' ? '' : String(Number(limit) || 0))}" placeholder="0" /></div>
        </div>`;
      })
      .join('')}<button type="button" class="btn primary block" id="save-limits">${t('save')}</button></div>`;
  }

  function bindLimits(root) {
    $('#save-limits', root).addEventListener('click', () => {
      root.querySelectorAll('[data-limit]').forEach((input) => {
        const v = Number(input.value);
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
    return t('debtBank');
  }

  const DEBT_KIND_ORDER = ['gemach', 'bank', 'credit', 'overdue', 'other'];

  function renderFunds() {
    const funds = state.funds || { yearlyMonthly: 0, multiYearMonthly: 0 };
    return `
      <form id="funds-form" class="stack">
        <div class="field"><label>${t('yearlyFund')}</label>
          <input name="yearlyMonthly" type="number" min="0" step="0.01" value="${escapeHtml(String(funds.yearlyMonthly || 0))}" /></div>
        <div class="field"><label>${t('multiYearFund')}</label>
          <input name="multiYearMonthly" type="number" min="0" step="0.01" value="${escapeHtml(String(funds.multiYearMonthly || 0))}" /></div>
        <p class="muted">${t('mesilaNoteYearly')}</p>
        <button type="submit" class="btn primary block">${t('save')}</button>
      </form>`;
  }

  function bindFunds(root) {
    $('#funds-form', root).addEventListener('submit', (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      state.funds = {
        yearlyMonthly: Math.max(0, Number(fd.get('yearlyMonthly')) || 0),
        multiYearMonthly: Math.max(0, Number(fd.get('multiYearMonthly')) || 0),
      };
      persist({ settings: 'funds' });
      toast(t('saved'));
      openMorePanel('funds');
    });
  }

  function renderPlans() {
    const ym = currentYM();
    const year = String(new Date().getFullYear());
    const rows = Store.plannedVsActual(state, ym, year);
    const catOpts = groupedCategoryOptions('expense');
    return `
      <form id="plan-form" class="panel" style="box-shadow:none;margin:0 0 12px">
        <div class="field"><label>${t('category')}</label><select name="categoryId" id="plan-category" required>${catOpts}</select></div>
        <div class="field"><label>${t('frequency')}</label>
          <select name="frequency" id="plan-frequency"><option value="monthly">${t('freqMonthly')}</option><option value="yearly">${t('freqYearly')}</option></select></div>
        <div class="field"><label>${t('planned')}</label><input name="amount" type="number" min="0.01" step="0.01" required /></div>
        <button type="submit" class="btn primary block">${t('save')}</button>
      </form>
      <div class="stack">${rows.map((r) => `
        <div class="panel" style="box-shadow:none;margin:0" data-plan="${escapeHtml(r.categoryId)}">
          <div class="row-between"><strong>${escapeHtml(catLabel(r.categoryId, state.lang))}</strong>
            <span class="badge">${r.frequency === 'yearly' ? t('freqYearly') : t('freqMonthly')}</span></div>
          <div class="kv"><span>${t('planned')}</span><strong class="money" dir="ltr">${moneyText(r.planned)}</strong></div>
          <div class="kv"><span>${t('actual')}</span><strong class="money" dir="ltr">${moneyText(r.actual)}</strong></div>
          <div class="kv"><span>${t('remaining')}</span><strong class="money" dir="ltr">${moneyText(r.remaining)}</strong></div>
          <div class="progress ${r.actual > r.planned ? 'warn' : ''}"><span style="width:${r.planned ? Math.min(100, Math.round((r.actual / r.planned) * 100)) : 0}%"></span></div>
          <button type="button" class="btn danger" data-del-plan="${escapeHtml(r.categoryId)}" style="margin-top:8px">${t('delete')}</button>
        </div>`).join('') || `<div class="empty muted">${t('noEntries')}</div>`}</div>`;
  }

  function bindPlans(root) {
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
      const amount = Number(fd.get('amount'));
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
          <input id="mortgage-balance" type="number" min="0" step="0.01" value="${escapeHtml(String(state.mortgageBalance || 0))}" /></div>
        <button type="button" class="btn primary block" id="save-mortgage">${t('save')}</button>
      </div>
      <h3>${t('debtsTitle')}</h3>
      <form id="debt-form" class="panel" style="box-shadow:none;margin:0 0 12px">
        <div class="field"><label>${t('debtKind')}</label>
          <select name="kind">
            <option value="gemach">${t('debtGemach')}</option>
            <option value="bank">${t('debtBank')}</option>
            <option value="credit">${t('debtCredit')}</option>
            <option value="overdue">${t('debtOverdue')}</option>
            <option value="other">${t('debtOther')}</option>
          </select></div>
        <div class="field"><label>${t('debtName')}</label><input name="name" required /></div>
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
        state.mortgageBalance = Math.max(0, Number($('#mortgage-balance', root).value) || 0);
        persist({ settings: 'mortgage' });
        toast(t('saved'));
        openMorePanel('debts');
      });
    }
    $('#debt-form', root).addEventListener('submit', (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const balance = Number(fd.get('balance'));
      if (!(balance >= 0) || !fd.get('name')) {
        toast(t('required'));
        return;
      }
      state.debts = state.debts || [];
      state.debts.push({
        id: Store.uid(),
        kind: String(fd.get('kind') || 'bank'),
        updatedAt: new Date().toISOString(),
        name: String(fd.get('name') || ''),
        original: Number(fd.get('original')) || 0,
        balance,
        monthly: Number(fd.get('monthly')) || 0,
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
        value: Number(fd.get('value')) || 0,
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
        amount: Number(fd.get('amount')) || 0,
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
        amount: Number(fd.get('amount')),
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
    const largeOn = localStorage.getItem(TEXT_KEY) === '1';
    return `
      <p class="muted">${t('installHint')}</p>
      <div class="stack">
        <div class="settings-row">
          <button type="button" class="btn block" id="btn-theme" aria-pressed="${darkOn ? 'true' : 'false'}">${t('themeToggle')}</button>
          <button type="button" class="btn block" id="btn-large-text" aria-pressed="${largeOn ? 'true' : 'false'}">${t('largeText')}</button>
        </div>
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
      </div>`;
  }

  function bindSettings(root) {
    const themeBtn = $('#btn-theme', root);
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const cur = document.documentElement.getAttribute('data-theme');
        const next = cur === 'dark' ? 'light' : 'dark';
        localStorage.setItem(THEME_KEY, next);
        applyTheme();
        openMorePanel('settings');
      });
    }
    const largeBtn = $('#btn-large-text', root);
    if (largeBtn) {
      largeBtn.addEventListener('click', () => {
        const on = localStorage.getItem(TEXT_KEY) === '1';
        if (on) localStorage.removeItem(TEXT_KEY);
        else localStorage.setItem(TEXT_KEY, '1');
        applyTheme();
        openMorePanel('settings');
        toast(t('largeText'));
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
          upgrades.forEach((item) => {
            const row = state.entries.find((entry) => entry.id === item.id);
            if (row && !row.classification) {
              row.classification = item.classification;
              row.updatedAt = new Date().toISOString();
            }
          });
          state.entries.push(...split.fresh);
          persist();
          toast(t('importOk'));
          setView(currentView);
        }
        closeModal();
      } catch (e) {
        console.error(e);
        toast(e && e.code === 'INVALID_BACKUP' ? t('restoreInvalid') : t('importFail'));
      }
    });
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
      entryDraft = {
        type: e.type,
        amount: String(e.amount),
        categoryId: e.categoryId,
        date: e.date,
        note: e.note || '',
        classification: e.classification || '',
      };
    } else {
      entryDraft = blankDraft('expense');
    }
    $('#modal-title').textContent = id ? t('editEntry') : t('addEntry');
    $('#modal-body').innerHTML = renderEntryForm();
    bindEntryForm($('#modal-body'));
    openModal();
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
        <input id="entry-amount" class="amount-input" type="number" inputmode="decimal" min="0.01" step="0.01" placeholder="0" value="${escapeHtml(entryDraft.amount)}" required autofocus enterkeyhint="done" />
        <div class="field-error" id="entry-amount-error" aria-live="polite"></div>
      </div>
      <div class="field">
        <label for="entry-cat-search">${t('category')}</label>
        <input id="entry-cat-search" type="search" placeholder="${t('search')}" />
        <label class="legacy-toggle"><input type="checkbox" id="entry-show-legacy" /> ${t('showLegacyCats')}</label>
        <div class="cat-picker" id="entry-cat-list" role="listbox" aria-label="${t('category')}"></div>
      </div>
      <div class="field" id="entry-class-field" style="${entryDraft.type === 'expense' ? '' : 'display:none'}">
        <label for="entry-class">${t('classification')}</label>
        <select id="entry-class">
          <option value="">${t('classNone')}</option>
          ${(window.EXPENSE_CLASSES || []).map((c) => `<option value="${c.id}" ${entryDraft.classification === c.id ? 'selected' : ''}>${escapeHtml(state.lang === 'ru' ? c.ru : c.he)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label for="entry-date">${t('date')}</label>
        <input id="entry-date" type="date" value="${escapeHtml(entryDraft.date)}" />
      </div>
      <div class="field">
        <label for="entry-note">${t('note')}</label>
        <input id="entry-note" type="text" value="${escapeHtml(entryDraft.note)}" />
      </div>
      <div class="btn-row">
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
    }

    function syncClassVisibility() {
      if (classField) classField.style.display = entryDraft.type === 'expense' ? '' : 'none';
      if (entryDraft.type !== 'expense' && classSel) classSel.value = '';
    }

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
    if (amountInput) {
      amountInput.addEventListener('input', () => {
        const amount = Number(amountInput.value);
        if (amountError) amountError.textContent = amountInput.value && !(amount > 0) ? t('amountPositive') : '';
      });
    }

    $('#save-entry', root).addEventListener('click', () => {
      const amount = Number($('#entry-amount', root).value);
      const date = $('#entry-date', root).value || todayISO();
      const note = $('#entry-note', root).value || '';
      const classification = entryDraft.type === 'expense' && classSel ? classSel.value || '' : '';
      if (!entryDraft.categoryId || Number.isNaN(amount)) {
        if (amountError) amountError.textContent = t('required');
        toast(t('required'));
        return;
      }
      if (!(amount > 0)) {
        if (amountError) amountError.textContent = t('amountPositive');
        toast(t('amountPositive'));
        return;
      }
      if (amountError) amountError.textContent = '';
      if (editId) {
        const e = state.entries.find((x) => x.id === editId);
        if (!e || e.deleted) {
          toast(t('entryGone'));
          closeModal();
          setView(currentView);
          return;
        }
        Object.assign(e, {
          type: entryDraft.type,
          amount,
          categoryId: entryDraft.categoryId,
          date,
          note,
          classification: classification || undefined,
        });
        if (!classification) delete e.classification;
        e.updatedAt = new Date().toISOString();
        if (window.HouseholdSync) window.HouseholdSync.stampEntry(e);
      } else {
        const row = {
          id: Store.uid(),
          type: entryDraft.type,
          amount,
          categoryId: entryDraft.categoryId,
          date,
          note,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        if (classification) row.classification = classification;
        if (window.HouseholdSync) window.HouseholdSync.stampEntry(row);
        state.entries.push(row);
        if (window.HouseholdSync) window.HouseholdSync.note('add', catLabel(row.categoryId, state.lang));
      }
      state.lastCategory = state.lastCategory || {};
      state.lastCategory[entryDraft.type] = entryDraft.categoryId;
      persist();
      toast(t('saved'));
      closeModal();
      setView(currentView === 'reports' ? 'home' : currentView);
    });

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
          const live = state.entries.find((e) => e.id === undoEntry.id);
          if (live) {
            live.deleted = false;
            live.deletedAt = '';
            live.updatedAt = new Date().toISOString();
          } else {
            state.entries.push(Object.assign({}, undoEntry, { deleted: false, deletedAt: '', updatedAt: new Date().toISOString() }));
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
    $$('.lang-switch button').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.lang = btn.dataset.lang;
        persist();
        applyDir();
        renderStaticLabels();
        setView(currentView);
        if ($('#modal-backdrop').classList.contains('open')) {
          if (morePanel) openMorePanel(morePanel);
          else if (editId || $('#entry-amount')) openEntryModal(editId);
        }
      });
    });
    $('#history-month').addEventListener('change', renderHistory);
    $('#history-category').addEventListener('change', renderHistory);
    if ($('#history-member')) $('#history-member').addEventListener('change', renderHistory);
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
    if (snap.mode !== 'household' || needsInvite || foreignInvite) {
      const showCreate = snap.mode !== 'household' && !needsInvite && !foreignInvite;
      return `
        <p class="muted">${needsInvite ? t('rejoinExplain') : foreignInvite ? t('joinOtherIntro') : t('householdIntro')}</p>
        ${needsInvite ? `<button type="button" class="btn primary block" id="rejoin-invite">${t('joinWithNewLink')}</button>` : ''}
        ${showCreate ? `<form id="household-create" class="stack">
          <div class="field"><label>${t('memberName')}</label><input name="name" required value="${escapeHtml(t('roleHusband'))}" /></div>
          <div class="field"><label>${t('memberRole')}</label>
            <select name="role"><option value="husband">${t('roleHusband')}</option><option value="wife">${t('roleWife')}</option><option value="other">${t('roleOther')}</option></select></div>
          <div class="field"><label>${t('optionalPassphrase')}</label><input name="passphrase" type="password" autocomplete="new-password" /></div>
          <button class="btn primary block" type="submit">${t('createHousehold')}</button>
        </form>` : ''}
        <form id="household-join" class="stack" style="margin-top:16px">
          <div class="warn-callout ${foreignInvite ? '' : 'hidden'}" id="join-other-warn">${t('joinOtherWarn')}</div>
          <div class="field"><label>${t('inviteLink')}</label><input name="invite" required dir="ltr" autocomplete="off" /></div>
          <div class="field"><label>${t('memberName')}</label><input name="name" required value="${escapeHtml(t('roleWife'))}" /></div>
          <div class="field"><label>${t('memberRole')}</label>
            <select name="role"><option value="wife">${t('roleWife')}</option><option value="husband">${t('roleHusband')}</option><option value="other">${t('roleOther')}</option></select></div>
          <div class="field"><label>${t('optionalPassphrase')}</label><input name="passphrase" type="password" autocomplete="current-password" /></div>
          <button class="btn primary block" type="submit">${t('joinHousehold')}</button>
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
      <div class="field"><label>${t('inviteLink')}</label><input id="invite-link" readonly dir="ltr" value="${escapeHtml(invite)}" /></div>
      <img id="invite-qr" alt="${escapeHtml(t('inviteQr'))}" width="180" height="180" />
      <button type="button" class="btn block" id="copy-invite">${t('copyInvite')}</button>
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

  function bindHousehold(root) {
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
          toast(t('syncFailed'));
        }
      });
    }
    const rejoin = $('#rejoin-invite', root);
    if (rejoin) {
      rejoin.addEventListener('click', () => {
        const invite = window.HouseholdSync.parseInvite(location.hash);
        if (invite) {
          handleInviteLink();
          return;
        }
        const input = $('#household-join input[name="invite"]', root);
        if (input) input.focus();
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
          const different = !!(invite && snap.householdId && invite.householdId !== snap.householdId);
          if (snap.mode === 'household' && (snap.status === 'revoked' || snap.status === 'rekey' || different)) {
            await window.HouseholdSync.leaveHousehold(different ? { forceLocal: true } : undefined);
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
          toast(t('syncFailed'));
        }
      });
    }
    const line = $('#household-sync-line', root);
    if (line && window.HouseholdSync) {
      const snap = window.HouseholdSync.snapshot();
      const when = snap.lastSyncAt ? formatSyncTime(snap.lastSyncAt) : t('syncNever');
      line.innerHTML = `${escapeHtml(t(`sync_${snap.status}`) || snap.status)} · ${escapeHtml(t('syncLast'))}: <bdi dir="ltr">${escapeHtml(when)}</bdi>`;
    }
    fillPendingInvite();
    paintInviteQr(window.HouseholdSync && window.HouseholdSync.currentInvite());
    const copy = $('#copy-invite', root);
    if (copy) copy.addEventListener('click', async () => {
      const link = $('#invite-link', root).value;
      try { await navigator.clipboard.writeText(link); toast(t('copied')); } catch (e) { toast(link); }
    });
    const syncBtn = $('#sync-now', root);
    if (syncBtn) syncBtn.addEventListener('click', () => window.HouseholdSync.syncNow().then(() => openMorePanel('household')));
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
      try {
        await window.HouseholdSync.leaveHousehold();
        toast(t('saved'));
        openMorePanel('household');
      } catch (e) {
        toast(e && e.message === 'creator' ? t('creatorStays') : t('syncFailed'));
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
    const draft = householdDraft();
    openMorePanel('household');
    restoreHouseholdDraft(draft);
    fillPendingInvite();
  }

  let inviteHandling = null;

  async function handleInviteLink() {
    if (inviteHandling) return inviteHandling;
    inviteHandling = applyInviteLink().finally(() => { inviteHandling = null; });
    return inviteHandling;
  }

  async function applyInviteLink() {
    if (!window.HouseholdSync) return;
    const invite = window.HouseholdSync.parseInvite(location.hash);
    if (!invite) return;
    if (window.HouseholdSync.snapshot().mode === 'household') {
      await window.HouseholdSync.syncNow();
    }
    const snap = window.HouseholdSync.snapshot();
    const sameHousehold = Boolean(snap.householdId && invite.householdId === snap.householdId);
    const stale = snap.mode === 'household' && (
      snap.status === 'revoked'
      || snap.status === 'rekey'
      || (invite.householdId && snap.householdId && invite.householdId !== snap.householdId)
    );
    if (stale && sameHousehold && !invite.passphrase && !snap.creator) {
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
    setView('more');
    openMorePanel('household');
    fillPendingInvite();
    const warn = $('#join-other-warn');
    if (warn && snap.householdId && invite.householdId !== snap.householdId) warn.classList.remove('hidden');
  }

  function fillPendingInvite() {
    if (!pendingInviteHref) return;
    const input = $('#household-join input[name="invite"]');
    if (input) input.value = pendingInviteHref;
  }

  function renderOnboard() {
    const root = $('#onboard');
    if (!root) return;
    const steps = [
      { title: t('onboard1Title'), body: t('onboard1Body') },
      { title: t('onboard2Title'), body: t('onboard2Body') },
      { title: t('onboard3Title'), body: t('onboard3Body') },
      { title: t('onboard4Title'), body: t('onboard4Body') },
    ];
    const step = steps[onboardStep] || steps[0];
    root.classList.remove('hidden');
    root.innerHTML = `
      <div class="onboard-card">
        <div class="onboard-progress">${steps.map((_, i) => `<span class="${i <= onboardStep ? 'on' : ''}"></span>`).join('')}</div>
        <h2 id="onboard-title">${escapeHtml(step.title)}</h2>
        <p>${escapeHtml(step.body)}</p>
        <div class="onboard-actions">
          <button type="button" class="btn ghost" id="onboard-skip">${t('onboardSkip')}</button>
          <button type="button" class="btn primary" id="onboard-next">${onboardStep >= steps.length - 1 ? t('onboardDone') : t('onboardNext')}</button>
        </div>
      </div>`;
    $('#onboard-skip', root).addEventListener('click', finishOnboard);
    $('#onboard-next', root).addEventListener('click', () => {
      if (onboardStep >= steps.length - 1) finishOnboard();
      else {
        onboardStep += 1;
        renderOnboard();
      }
    });
  }

  function finishOnboard() {
    localStorage.setItem(ONBOARD_KEY, '1');
    const root = $('#onboard');
    if (root) {
      root.classList.add('hidden');
      root.innerHTML = '';
    }
  }

  function maybeShowOnboard() {
    if (localStorage.getItem(ONBOARD_KEY) === '1') return;
    if (location.hash && location.hash.includes('join=')) return;
    onboardStep = 0;
    renderOnboard();
  }

  function init() {
    applyTheme();
    applyDir();
    renderStaticLabels();
    bindGlobal();
    const homeAdd = $('#home-add');
    if (homeAdd) homeAdd.addEventListener('click', () => openEntryModal(null));
    const themeBtn = $('#theme-toggle');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const cur = document.documentElement.getAttribute('data-theme');
        const next = cur === 'dark' ? 'light' : cur === 'light' ? '' : 'dark';
        if (next) localStorage.setItem(THEME_KEY, next);
        else localStorage.removeItem(THEME_KEY);
        applyTheme();
      });
      themeBtn.addEventListener('contextmenu', (ev) => {
        ev.preventDefault();
        const on = localStorage.getItem(TEXT_KEY) === '1';
        if (on) localStorage.removeItem(TEXT_KEY);
        else localStorage.setItem(TEXT_KEY, '1');
        applyTheme();
        toast(t('largeText'));
      });
    }
    const mesilaHelp = $('#mesila-help');
    if (mesilaHelp) {
      mesilaHelp.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        mesilaHelp.focus();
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
          if (location.hash && (snap.status === 'revoked' || snap.status === 'rekey' || snap.status === 'synced')) {
            handleInviteLink();
          }
        }
      });
      window.HouseholdSync.start();
      window.addEventListener('hashchange', () => { handleInviteLink(); });
      handleInviteLink();
    }
    setView('home');
    paintSyncStatus();
    maybeShowOnboard();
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
