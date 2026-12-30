(function () {
  const Store = window.BudgetStore;
  const state = Store.load();
  Store.save(state);
  window.AppState = state;

  let currentView = 'home';
  let editId = null;
  let entryDraft = blankDraft();
  let charts = { cat: null, mom: null };
  let morePanel = null;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function blankDraft(type = 'expense') {
    return {
      type,
      amount: '',
      categoryId: type === 'income' ? 'inc-salary-father' : 'exp-food-other',
      date: todayISO(),
      note: '',
    };
  }

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function currentYM() {
    return Store.monthKey(todayISO());
  }

  function persist() {
    Store.save(state);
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

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2200);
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
    if (name === 'home') renderHome();
    if (name === 'history') renderHistory();
    if (name === 'reports') renderReports();
    if (name === 'more') renderMore();
  }

  function monthEntries(ym = currentYM()) {
    return Store.entriesForMonth(state, ym).sort((a, b) => (a.date < b.date ? 1 : -1));
  }

  function renderHome() {
    const ym = currentYM();
    const entries = monthEntries(ym);
    const income = Store.sumByType(entries, 'income');
    const expenses = Store.sumByType(entries, 'expense');
    const balance = income - expenses;
    $('#home-month').textContent = gregorianMonthLabel(ym);
    $('#home-hebrew').textContent = hebrewMonthLabel(new Date());
    const bal = $('#home-balance');
    bal.textContent = moneyText(balance);
    bal.classList.toggle('pos', balance >= 0);
    bal.classList.toggle('neg', balance < 0);
    $('#home-income').textContent = moneyText(income);
    $('#home-expenses').textContent = moneyText(expenses);

    const warnings = [];
    Object.entries(state.limits || {}).forEach(([catId, limit]) => {
      if (!limit) return;
      const used = Store.categorySpend(state, catId, ym);
      if (used > Number(limit)) warnings.push(`${catLabel(catId, state.lang)}: ${moneyText(used)} / ${moneyText(limit)}`);
    });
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
      list.innerHTML = `<div class="empty"><div>${t('noEntries')}</div><div class="muted">${t('noEntriesHint')}</div></div>`;
      return;
    }
    list.innerHTML = recent.map(entryCard).join('');
    bindEntryActions(list);
  }

  function entryCard(e) {
    const typeClass = e.type === 'income' ? 'income' : 'expense';
    return `<article class="entry-item" data-id="${escapeHtml(e.id)}">
      <div class="meta">
        <div class="title">${escapeHtml(catLabel(e.categoryId, state.lang))}</div>
        <div class="sub">${escapeHtml(e.date)}${e.note ? ' · ' + escapeHtml(e.note) : ''}</div>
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
    const months = [...new Set(state.entries.map((e) => Store.monthKey(e.date)).filter(Boolean))].sort().reverse();
    if (!months.includes(currentYM())) months.unshift(currentYM());
    const selectedMonth = monthSel.dataset.ready === '1' ? monthSel.value : currentYM();
    monthSel.innerHTML = `<option value="">${t('allMonths')}</option>` + months.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(gregorianMonthLabel(m))}</option>`).join('');
    monthSel.value = selectedMonth === '' || months.includes(selectedMonth) ? selectedMonth : currentYM();
    monthSel.dataset.ready = '1';

    const cats = window.BUDGET_CATEGORIES;
    const selectedCat = catSel.value || '';
    catSel.innerHTML = `<option value="">${t('filterCategory')}</option>` + cats.map((c) => `<option value="${c.id}">${state.lang === 'ru' ? c.ru : c.he}</option>`).join('');
    catSel.value = selectedCat;

    let list = [...state.entries].sort((a, b) => (a.date < b.date ? 1 : -1));
    if (monthSel.value) list = list.filter((e) => Store.monthKey(e.date) === monthSel.value);
    if (catSel.value) list = list.filter((e) => e.categoryId === catSel.value);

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
    const monthEntriesList = monthEntries(ym).filter((e) => e.type === 'expense');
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
    state.entries.forEach((e) => {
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
      { id: 'holidays', title: t('holidaysTitle'), sub: t('planned') + ' / ' + t('actual') },
      { id: 'gemach', title: t('gemachTitle'), sub: t('gemachOwed') + ' / ' + t('gemachLent') },
      { id: 'goals', title: t('goalsTitle'), sub: t('progress') },
      { id: 'limits', title: t('limitsTitle'), sub: t('limitWarn') },
      { id: 'recurring', title: t('recurringTitle'), sub: t('applyRecurring') },
      { id: 'settings', title: t('settingsTitle'), sub: 'JSON / CSV / Excel' },
    ];
    box.innerHTML = tools
      .map(
        (tool) => `<button type="button" class="tool-card" data-tool="${tool.id}">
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
        persist();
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
      const actual = state.entries
        .filter((e) => e.type === 'expense' && e.categoryId === h.categoryId && hebrewYearOf(e.date) === year)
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
        let row = state.holidays.find((h) => h.id === id && Number(h.year) === year);
        if (!row) {
          row = { id, categoryId: preset.categoryId, year, planned: 0 };
          state.holidays.push(row);
        }
        row.planned = Math.max(0, Number(input.value) || 0);
        row.categoryId = preset.categoryId;
        row.year = year;
      });
      persist();
      toast(t('saved'));
      openMorePanel('holidays');
    });
  }

  function renderGemach() {
    const items = state.gemachs || [];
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
        persist();
        toast(t('saved'));
        openMorePanel('gemach');
      });
      $('[data-delete-gemach]', card).addEventListener('click', () => {
        state.gemachs = state.gemachs.filter((x) => x.id !== id);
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
      <div class="stack">${(state.goals || []).map((g) => {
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
        persist();
        toast(t('saved'));
        openMorePanel('goals');
      });
      $('[data-del-goal]', card).addEventListener('click', () => {
        state.goals = state.goals.filter((x) => x.id !== id);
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
      persist();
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
      <div class="stack">${(state.recurring || [])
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
    return window.BUDGET_CATEGORIES.filter((c) => !type || c.type === type)
      .map((c) => `<option value="${c.id}">${escapeHtml(state.lang === 'ru' ? c.ru : c.he)}</option>`)
      .join('');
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
      });
      persist();
      toast(t('saved'));
      openMorePanel('recurring');
    });
    root.querySelectorAll('[data-del-recurring]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.closest('[data-recurring]').dataset.recurring;
        state.recurring = state.recurring.filter((r) => r.id !== id);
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
        const exists = state.entries.some(
          (e) => e.recurringId === r.id && Store.monthKey(e.date) === ym
        );
        if (exists) return;
        state.entries.push({
          id: Store.uid(),
          type: 'expense',
          categoryId: r.categoryId,
          amount: Number(r.amount),
          date,
          note: r.note || t('recurringTitle'),
          recurringId: r.id,
          createdAt: new Date().toISOString(),
        });
        added++;
      });
      persist();
      toast(added ? t('recurringApplied') : t('saved'));
      renderHome();
    });
  }

  function renderSettings() {
    return `
      <p class="muted">${t('installHint')}</p>
      <div class="stack">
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
        if (!confirm(t('confirmRestore'))) return;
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
          if (!split.fresh.length && split.duplicates.length) {
            toast(t('importNoneNew'));
            return;
          }
          if (split.duplicates.length) {
            if (!confirm(t('importDupes'))) return;
            state.entries.push(...split.fresh);
          } else {
            state.entries.push(...split.fresh);
          }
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
        <input id="entry-amount" type="number" inputmode="decimal" min="0.01" step="0.01" value="${escapeHtml(entryDraft.amount)}" required autofocus />
      </div>
      <div class="field">
        <label for="entry-cat-search">${t('category')}</label>
        <input id="entry-cat-search" type="search" placeholder="${t('search')}" />
        <div class="cat-picker" id="entry-cat-list" role="listbox" aria-label="${t('category')}"></div>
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

    function paintCats() {
      const q = (search.value || '').trim().toLowerCase();
      const cats = window.BUDGET_CATEGORIES.filter((c) => c.type === entryDraft.type);
      const groups = {};
      cats.forEach((c) => {
        if (q) {
          const label = (state.lang === 'ru' ? c.ru : c.he).toLowerCase();
          if (!label.includes(q) && !c.id.includes(q)) return;
        }
        groups[c.group] = groups[c.group] || [];
        groups[c.group].push(c);
      });
      list.innerHTML = Object.keys(groups)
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

    root.querySelectorAll('#entry-type [data-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.type === entryDraft.type) return;
        entryDraft.type = btn.dataset.type;
        const first = window.BUDGET_CATEGORIES.find((c) => c.type === entryDraft.type);
        entryDraft.categoryId = first.id;
        root.querySelectorAll('#entry-type [data-type]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.type === entryDraft.type ? 'true' : 'false'));
        paintCats();
      });
    });
    search.addEventListener('input', paintCats);
    paintCats();

    $('#save-entry', root).addEventListener('click', () => {
      const amount = Number($('#entry-amount', root).value);
      const date = $('#entry-date', root).value || todayISO();
      const note = $('#entry-note', root).value || '';
      if (!entryDraft.categoryId || Number.isNaN(amount)) {
        toast(t('required'));
        return;
      }
      if (!(amount > 0)) {
        toast(t('amountPositive'));
        return;
      }
      if (editId) {
        const e = state.entries.find((x) => x.id === editId);
        Object.assign(e, { type: entryDraft.type, amount, categoryId: entryDraft.categoryId, date, note });
      } else {
        state.entries.push({
          id: Store.uid(),
          type: entryDraft.type,
          amount,
          categoryId: entryDraft.categoryId,
          date,
          note,
          createdAt: new Date().toISOString(),
        });
      }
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
    Object.keys(state).forEach((k) => delete state[k]);
    Object.assign(state, next);
    window.AppState = state;
    persist();
    applyDir();
    renderStaticLabels();
    setView(currentView);
  }

  function deleteEntry(id) {
    if (!id) return false;
    if (!confirm(t('confirmDelete'))) return false;
    state.entries = state.entries.filter((e) => e.id !== id);
    persist();
    toast(t('deleted'));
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
    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') closeModal();
    });
  }

  function init() {
    applyDir();
    renderStaticLabels();
    bindGlobal();
    setView('home');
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
