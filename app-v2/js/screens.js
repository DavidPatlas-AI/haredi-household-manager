/* Main screens: home, entries, add/edit, plan, charts. */
(function () {
  const App = window.App, E = window.Engine, K = window.Catalog, CH = window.Charts, M = window.Money;
  const L = (a, b) => App.L(a, b), esc = App.esc, F = (a, o) => App.fmt(a, o);
  const top = (t, extra) => `<header class="top"><h1>${esc(t)}</h1>${extra || ''}</header>`;
  const dateLabel = d => new Date(d + 'T12:00:00').toLocaleDateString(App.S.lang === 'ru' ? 'ru-RU' : 'he-IL', { day: 'numeric', month: 'short' });

  // ================= HOME =================
  App.screens.home = function () {
    const S = App.S, st = E.status(S), p = st.p, a = st.a, now = new Date();
    const greg = now.toLocaleDateString(S.lang === 'ru' ? 'ru-RU' : 'he-IL', { month: 'long', year: 'numeric' });
    const heb = E.hebMonthLabel(now, S.lang);
    const pillTxt = { deficit: L('התכנון בגירעון', 'План в дефиците'), tight: L('מאוזן בקושי', 'Почти без запаса'), ok: L('מאוזן', 'Сбалансирован'), empty: L('עוד אין תקציב', 'Бюджета пока нет') }[st.level];
    if (!p.hasPlan && !a.count) {
      return `<section class="hero" aria-labelledby="h-month"><div class="between"><strong id="h-month">${esc(heb || greg)}</strong><span class="lbl">${esc(greg)}</span></div><span class="pill empty">${pillTxt}</span><div class="amount num">₪0</div></section>
      <div class="wrap"><div class="card"><h2>${L('בואו נבנה את התקציב', 'Давайте составим бюджет')}</h2><p class="muted" style="margin-top:0">${L('כמה דקות של שאלות, והמסך הזה יראה כמה נשאר בכל חודש, מה מגיע בחגים ומה הוצאתם על כל ילד.', 'Несколько минут вопросов, и здесь будет видно, сколько остаётся, что впереди в праздники и сколько ушло на каждого ребёнка.')}</p><button type="button" class="btn primary block" data-act="open-setup">${L('לשאלון', 'К вопросам')}</button></div></div>`;
    }
    const hero = p.hasPlan
      ? `<div class="lbl">${p.weighted < 0 ? L('חסר בכל חודש לפי התכנון', 'Не хватает в месяц по плану') : L('נשאר בכל חודש לפי התכנון', 'Остаётся в месяц по плану')}</div><div class="amount num">${F(p.weighted)}</div>`
      : `<div class="lbl">${L('נשאר החודש', 'Осталось в этом месяце')}</div><div class="amount num">${F(a.inc - a.exp)}</div>`;
    const tiles = `<div class="tiles"><div class="tile"><span class="lbl">${L('נכנס החודש', 'Пришло')}</span><b class="num">${F(a.inc)}</b></div><div class="tile"><span class="lbl">${L('יצא החודש', 'Ушло')}</span><b class="num">${F(a.exp)}</b></div><div class="tile"><span class="lbl">${L('נשאר בתקציב', 'Осталось по плану')}</span><b class="num">${F(st.leftThisMonth)}</b></div></div>`;
    // Breakdown: actual this month if there are entries, otherwise the plan.
    const useActual = a.exp > 0, src = useActual ? a.byGroup : p.byGroup;
    const items = Object.entries(src).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]);
    const top5 = items.slice(0, 6), rest = items.slice(6).reduce((s, x) => s + x[1], 0);
    const dItems = top5.map(([g, v]) => ({ n: App.groupName(g), v })).concat(rest ? [{ n: L('אחר', 'Другое'), v: rest }] : []);
    if (!useActual && p.debtM) dItems.push({ n: L('החזרי חובות', 'Возврат долгов'), v: p.debtM, c: '#ff6f59' });
    const kids = App.kids().map(k => {
      const plan = p.byMember[k.id] || 0, spent = a.byMember[k.id] || 0;
      return `<div style="margin-bottom:10px"><div class="between small"><span>${esc(k.name || L('ילד', 'Ребёнок'))}</span><span class="num">${F(spent)} / ${F(plan)}</span></div>${CH.meter(spent, plan || spent || 1, plan && spent > plan)}</div>`;
    }).join('');
    const hol = E.nextHolidays(S, 3), fund = E.fundBalance(S), dep = Math.max(0, Math.round((p.expY - p.incY) / 12));
    const recent = S.tx.slice().sort((x, y) => y.date.localeCompare(x.date) || 0).slice(0, 5);
    return `<section class="hero" aria-labelledby="h-month">
      <div class="between"><strong id="h-month">${esc(heb || greg)}</strong><span class="lbl">${App.plural(st.daysLeft, L('נשאר יום אחד', ''), L('ימים נשארו', ''), 'остался день', 'дня осталось', 'дней осталось')}</span></div>
      <span class="pill ${st.level}" role="status">${pillTxt}</span>${hero}${tiles}</section>
    <div class="wrap">
      ${p.hasPlan && p.weighted < 0 ? `<div class="banner bad"><span>${L('ההוצאות המתוכננות גבוהות מההכנסות ב-', 'Плановые расходы выше доходов на ')}<b class="num">${F(-p.weighted)}</b>${L(' בחודש. אפשר לעבור על הסעיפים בתכנון.', ' в месяц. Проверьте статьи в «План».')}</span><button type="button" class="btn" data-act="go" data-to="plan">${L('לתכנון', 'К плану')}</button></div>` : ''}
      ${dItems.length ? `<div class="card"><h2>${useActual ? L('לאן הלך הכסף החודש', 'Куда ушли деньги в этом месяце') : L('לאן מתוכנן הכסף', 'Куда запланированы деньги')}</h2><div class="row" style="align-items:center;flex-wrap:nowrap">${CH.donut(dItems, L('תרשים לפי תחום', 'Диаграмма по разделам'))}${CH.legend(dItems, v => F(v))}</div><button type="button" class="btn link" data-act="go" data-to="charts">${L('כל הגרפים', 'Все графики')}</button></div>` : ''}
      ${kids ? `<div class="card"><h2>${L('לכל ילד החודש', 'На каждого ребёнка в месяц')}</h2>${kids}<p class="muted small" style="margin:0">${L('יצא מתוך מתוכנן לחודש', 'Потрачено из плана на месяц')}</p></div>` : ''}
      ${hol.length || fund ? `<div class="card"><h2>${L('הקופה השנתית', 'Годовой фонд')}</h2><div class="between"><span>${L('יש בקופה', 'В фонде')}</span><b class="num big">${F(fund)}</b></div>
        ${hol.map(h => `<div style="margin-top:10px"><div class="between small"><span>${esc(App.groupName(h.group))} · ${App.plural(h.days, L('מחר', ''), L('ימים', ''), 'день', 'дня', 'дней')}</span><span class="num">${F(h.covered)} / ${F(h.planned)}</span></div>${CH.meter(h.covered, h.planned, false)}</div>`).join('')}
        ${dep ? `<button type="button" class="btn block" style="margin-top:12px" data-act="fund-deposit">${L('להפקיד את ההפרשה של החודש', 'Внести взнос за месяц')} · <span class="num">${F(dep)}</span></button>` : ''}</div>` : ''}
      <div class="card"><div class="between"><h2 style="margin:0">${L('אחרונים', 'Последние')}</h2><button type="button" class="btn link" data-act="go" data-to="tx">${L('הכל', 'Все')}</button></div>
        ${recent.length ? `<div class="list">${recent.map(txItem).join('')}</div>` : `<p class="empty">${L('עוד לא נרשמו הוצאות או הכנסות. הכפתור הכתום מוסיף.', 'Записей пока нет. Оранжевая кнопка добавляет.')}</p>`}</div>
    </div>`;
  };
  App.ACT['fund-deposit'] = () => {
    const p = E.planTotals(App.S), dep = Math.max(0, Math.round((p.expY - p.incY) / 12));
    const f = { id: App.uid(), date: E.today(), amount: dep, note: L('הפרשה חודשית', 'Ежемесячный взнос') };
    App.S.fund.push(f); App.save(); App.refresh();
    App.toast(L('הופקד לקופה ', 'Внесено в фонд ') + M.plain(dep) + ' ₪', () => { App.S.fund = App.S.fund.filter(x => x !== f); App.save(); App.refresh(); });
  };

  function txItem(t) {
    const sign = t.kind === 'inc' ? '+' : t.kind === 'refund' ? '+' : '−';
    const cls = t.kind === 'exp' ? '' : 'good';
    const who = t.member ? ' · ' + esc(App.memberName(t.member)) : '';
    return `<button type="button" class="item" data-act="edit-tx" data-id="${esc(t.id)}"><span class="grow"><b>${esc(App.catName(t.cat))}</b>${t.kind === 'refund' ? ` <span class="muted small">(${L('החזר', 'возврат')})</span>` : ''}<br><span class="muted small">${dateLabel(t.date)}${who}${t.note ? ' · ' + esc(t.note) : ''}</span></span><b class="num ${cls}">${sign}${F(t.amount, { exact: true }).replace('−', '')}</b></button>`;
  }
  App.txItem = txItem;

  // ================= ENTRIES =================
  App.screens.tx = function () {
    const S = App.S, f = App.txFilter || (App.txFilter = { month: E.ym(E.today()), cat: '', member: '' });
    const months = [...new Set(S.tx.map(t => E.ym(t.date)).concat([E.ym(E.today())]))].sort().reverse();
    const used = new Set(S.tx.map(t => t.cat));
    let list = S.tx.filter(t => (!f.month || E.ym(t.date) === f.month) && (!f.cat || t.cat === f.cat) && (!f.member || (f.member === '_home' ? !t.member : t.member === f.member)));
    list.sort((a, b) => b.date.localeCompare(a.date));
    const inc = list.filter(t => t.kind === 'inc').reduce((s, t) => s + t.amount, 0), exp = list.reduce((s, t) => s + (t.kind === 'exp' ? t.amount : t.kind === 'refund' ? -t.amount : 0), 0);
    const mLabel = m => new Date(m + '-15').toLocaleDateString(S.lang === 'ru' ? 'ru-RU' : 'he-IL', { month: 'long', year: 'numeric' });
    return top(L('רשומות', 'Записи')) + `<div class="wrap"><div class="card">
      <div class="grid2"><div><label class="f" for="fl-m">${L('חודש', 'Месяц')}</label><select class="t" id="fl-m" data-change="tx-filter" data-k="month"><option value="">${L('כל החודשים', 'Все месяцы')}</option>${months.map(m => `<option value="${m}"${m === f.month ? ' selected' : ''}>${esc(mLabel(m))}</option>`).join('')}</select></div>
      <div><label class="f" for="fl-c">${L('תחום', 'Раздел')}</label><select class="t" id="fl-c" data-change="tx-filter" data-k="cat"><option value="">${L('כל התחומים', 'Все разделы')}</option>${App.catOptions('all', f.cat, { only: used })}</select></div></div>
      ${S.members.length ? `<label class="f" for="fl-w">${L('של מי', 'Чьё')}</label><select class="t" id="fl-w" data-change="tx-filter" data-k="member"><option value="">${L('כולם', 'Все')}</option><option value="_home"${f.member === '_home' ? ' selected' : ''}>${L('כל הבית', 'Вся семья')}</option>${S.members.map(m => `<option value="${esc(m.id)}"${f.member === m.id ? ' selected' : ''}>${esc(m.name || L('ללא שם', 'Без имени'))}</option>`).join('')}</select>` : ''}
      <div class="between" style="margin-top:12px"><span>${L('נכנס', 'Пришло')} <b class="num good">${F(inc)}</b></span><span>${L('יצא', 'Ушло')} <b class="num">${F(exp)}</b></span></div></div>
      <div class="card">${list.length ? `<div class="list">${list.map(txItem).join('')}</div>` : `<p class="empty">${L('אין רשומות בסינון הזה', 'Нет записей по этому фильтру')}</p>`}</div></div>`;
  };
  App.CHANGE['tx-filter'] = b => { App.txFilter[b.dataset.k] = b.value; App.refresh(); };

  // ================= ADD / EDIT =================
  const PAYS = () => [['card', L('אשראי', 'Карта')], ['cash', L('מזומן', 'Наличные')], ['bank', L('העברה או הו״ק', 'Перевод')], ['check', L('צ׳ק', 'Чек')]];
  const CLS = () => [['mitzva', L('מצווה', 'Мицва')], ['essential', L('חיוני', 'Необходимое')], ['useful', L('מועיל', 'Полезное')], ['luxury', L('מותרות', 'Роскошь')]];
  App.PAYS = PAYS; App.CLS = CLS;
  App.ACT.add = () => openTx(null);
  App.ACT['edit-tx'] = b => openTx(App.S.tx.find(t => t.id === b.dataset.id));
  function openTx(t) {
    const S = App.S, isNew = !t;
    const last = S.tx.length ? S.tx[S.tx.length - 1] : null;
    t = t ? Object.assign({}, t) : { id: App.uid(), date: E.today(), kind: 'exp', amount: 0, cat: (last && last.kind === 'exp' && last.cat) || 'groceries', member: null, pay: (last && last.pay) || 'card', cls: null, note: '', fromFund: false, src: 'manual' };
    App._tx = t;
    const recent = [...new Set(S.tx.slice(-30).reverse().filter(x => x.kind !== 'inc').map(x => x.cat))].slice(0, 5);
    const body = `<div class="seg" role="group" aria-label="${L('סוג', 'Тип')}">${[['exp', L('הוצאה', 'Расход')], ['inc', L('הכנסה', 'Доход')], ['refund', L('החזר', 'Возврат')]].map(([v, n]) => `<button type="button" data-act="tx-kind" data-v="${v}" aria-pressed="${t.kind === v}">${n}</button>`).join('')}</div>
      ${App.amountField('tx', t.amount, { label: L('סכום', 'Сумма'), max: 2000 })}
      <label class="f" for="tx-cat">${L('תחום', 'Раздел')}</label><select class="t" id="tx-cat">${App.catOptions(t.kind === 'inc' ? 'inc' : 'exp', t.cat)}</select>
      ${t.kind !== 'inc' && recent.length ? `<div class="chips" style="margin-top:6px">${recent.map(c => `<button type="button" class="chip" data-act="tx-cat" data-v="${c}" aria-pressed="${c === t.cat}">${esc(App.catName(c))}</button>`).join('')}</div>` : ''}
      ${S.members.length ? `<label class="f">${L('של מי?', 'Чей расход?')}</label><div class="chips" role="group">${[{ id: '', name: L('כל הבית', 'Вся семья') }].concat(S.members).map(m => `<button type="button" class="chip" data-act="tx-member" data-v="${esc(m.id)}" aria-pressed="${(t.member || '') === m.id}">${esc(m.name || L('ללא שם', 'Без имени'))}</button>`).join('')}</div>` : ''}
      <div class="grid2"><div><label class="f" for="tx-date">${L('תאריך', 'Дата')}</label><input class="t" type="date" id="tx-date" value="${esc(t.date)}"></div>
      <div><label class="f" for="tx-pay">${L('אמצעי תשלום', 'Способ оплаты')}</label><select class="t" id="tx-pay">${PAYS().map(([v, n]) => `<option value="${v}"${t.pay === v ? ' selected' : ''}>${n}</option>`).join('')}</select></div></div>
      <label class="f" for="tx-note">${L('הערה', 'Заметка')}</label><input class="t" id="tx-note" value="${esc(t.note)}" maxlength="120">
      <details class="grp"><summary>${L('עוד פרטים', 'Ещё')}</summary>
        <label class="f">${L('סוג ההוצאה (מסילה)', 'Тип расхода (Месила)')}</label><div class="chips">${CLS().map(([v, n]) => `<button type="button" class="chip" data-act="tx-cls" data-v="${v}" aria-pressed="${t.cls === v}">${n}</button>`).join('')}</div>
        <label class="row" style="margin-top:10px;min-height:44px"><input type="checkbox" id="tx-fund" ${t.fromFund ? 'checked' : ''} style="width:22px;height:22px"> ${L('שולם מהקופה השנתית', 'Оплачено из годового фонда')}</label></details>
      <div class="row" style="margin-top:8px"><button type="button" class="btn primary" style="flex:1" data-act="tx-save">${L('שמירה', 'Сохранить')}</button>${isNew ? '' : `<button type="button" class="btn danger" data-act="tx-del">${L('מחיקה', 'Удалить')}</button>`}</div>`;
    App.sheet(isNew ? L('רישום חדש', 'Новая запись') : L('עריכת רישום', 'Изменить запись'), body);
  }
  function grab() {
    const h = document.getElementById('sheet'), t = App._tx;
    t.cat = h.querySelector('#tx-cat').value; t.date = h.querySelector('#tx-date').value || E.today();
    t.pay = h.querySelector('#tx-pay').value; t.note = h.querySelector('#tx-note').value.trim();
    const ff = h.querySelector('#tx-fund'); t.fromFund = !!(ff && ff.checked);
    return h;
  }
  App.ACT['tx-kind'] = b => { const h = grab(), p = App.readAmount(h, 'tx'); App._tx.kind = b.dataset.v; if (p.ok) App._tx.amount = p.agorot; if (b.dataset.v === 'inc' && App.cat(App._tx.cat).type !== 'inc') App._tx.cat = 'salary-h'; if (b.dataset.v !== 'inc' && App.cat(App._tx.cat).type === 'inc') App._tx.cat = 'groceries'; const keep = App._tx; openTx(keep); App._tx = keep; };
  App.ACT['tx-cat'] = b => { document.getElementById('tx-cat').value = b.dataset.v; b.parentNode.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c === b)); };
  App.ACT['tx-member'] = b => { App._tx.member = b.dataset.v || null; b.parentNode.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c === b)); };
  App.ACT['tx-cls'] = b => { App._tx.cls = App._tx.cls === b.dataset.v ? null : b.dataset.v; b.parentNode.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c.dataset.v === App._tx.cls)); };
  App.ACT['tx-save'] = () => {
    const h = grab(), t = App._tx, p = App.readAmount(h, 'tx');
    const err = h.querySelector('.amt .err');
    if (!p.ok || !p.agorot) { err.textContent = L('צריך סכום גדול מאפס', 'Нужна сумма больше нуля'); h.querySelector('.amt-text').focus(); return; }
    if (p.negative) { err.textContent = L('סכום לא יכול להיות שלילי. להחזר כספי בחרו "החזר"', 'Сумма не может быть отрицательной. Для возврата выберите «Возврат»'); return; }
    t.amount = p.agorot;
    const S = App.S, i = S.tx.findIndex(x => x.id === t.id), before = i >= 0 ? S.tx[i] : null;
    if (i >= 0) S.tx[i] = t; else S.tx.push(t);
    // Paying a yearly cost from the fund takes it out of the fund too.
    S.fund = S.fund.filter(f => f.tx !== t.id);
    if (t.fromFund && t.kind === 'exp') S.fund.push({ id: App.uid(), date: t.date, amount: -t.amount, note: App.catName(t.cat), tx: t.id });
    App.save(); App.closeSheet(); App.refresh();
    App.toast(before ? L('הרישום עודכן', 'Запись обновлена') : L('נשמר', 'Сохранено'), () => {
      if (before) S.tx[S.tx.findIndex(x => x.id === t.id)] = before; else S.tx = S.tx.filter(x => x.id !== t.id);
      S.fund = S.fund.filter(f => f.tx !== t.id); App.save(); App.refresh();
    });
  };
  App.ACT['tx-del'] = () => {
    const S = App.S, t = S.tx.find(x => x.id === App._tx.id); if (!t) return App.closeSheet();
    const funds = S.fund.filter(f => f.tx === t.id);
    S.tx = S.tx.filter(x => x !== t); S.fund = S.fund.filter(f => f.tx !== t.id);
    App.save(); App.closeSheet(); App.refresh();
    App.toast(L('נמחק', 'Удалено'), () => { S.tx.push(t); S.fund.push(...funds); App.save(); App.refresh(); });
  };

  // ================= PLAN =================
  App.screens.plan = function () {
    const S = App.S, t = E.planTotals(S), tab = App.planTab || 'm';
    const groups = tab === 'inc' ? K.groupsOf('inc') : K.groupsOf('exp', tab);
    const kids = App.kids();
    const groupHtml = groups.map(g => {
      const cs = K.inGroup(g.id);
      const rows = cs.map(c => {
        const base = planRow(c, null);
        const kidRows = c.kid ? kids.map(k => (App.planLine(c.id, k.id) || App._addKid === c.id + ':' + k.id) ? planRow(c, k) : '').join('') : '';
        const addKid = c.kid && kids.length ? `<div class="chips" style="margin:-2px 0 6px">${kids.filter(k => !App.planLine(c.id, k.id)).map(k => `<button type="button" class="chip" style="min-height:36px;font-size:13px" data-act="plan-kid" data-c="${c.id}" data-k="${esc(k.id)}">+ ${esc(k.name || L('ילד', 'Ребёнок'))}</button>`).join('')}</div>` : '';
        return base + kidRows + addKid;
      }).join('');
      const tot = S.plan.filter(p => cs.some(c => c.id === p.cat)).reduce((s, p) => s + (p.amount || 0), 0);
      return `<details class="grp"${App._open === g.id ? ' open' : ''} data-g="${g.id}"><summary>${esc(K.label(g, S.lang))}<span class="num muted">${tot ? F(tot) : ''}</span></summary>${rows}
        <button type="button" class="btn link" data-act="plan-custom" data-g="${g.id}">+ ${L('שורה אישית', 'Своя строка')}</button>${customRows(g.id)}</details>`;
    }).join('');
    return top(L('תכנון', 'План'), `<button type="button" class="btn link noprint" data-act="open-setup-q">${L('לשאלון', 'Вопросы')}</button>`) + `<div class="wrap">
      <div class="card"><div class="grid2">
        <div><span class="muted small">${L('הכנסות בחודש', 'Доходы в месяц')}</span><div class="big num">${F(t.incM)}</div></div>
        <div><span class="muted small">${L('הוצאות בחודש', 'Расходы в месяц')}</span><div class="big num">${F(t.expM)}</div></div>
        <div><span class="muted small">${L('החזרי חובות', 'Возврат долгов')}</span><div class="big num">${F(t.debtM)}</div></div>
        <div><span class="muted small">${L('שנתי לחודש (נטו)', 'Годовое в месяц (нетто)')}</span><div class="big num">${F(Math.round((t.expY - t.incY) / 12))}</div></div></div>
        <div class="between" style="border-top:1px solid var(--line);margin-top:10px;padding-top:10px"><b>${t.weighted < 0 ? L('חסר בכל חודש', 'Не хватает в месяц') : L('נשאר בכל חודש', 'Остаётся в месяц')}</b><b class="big num ${t.weighted < 0 ? 'bad' : 'good'}">${F(t.weighted)}</b></div>
        <div class="between small muted"><span>${L('בלי החזרי חובות', 'Без возврата долгов')}</span><span class="num">${F(t.weightedNoDebt)}</span></div></div>
      <div class="seg" role="group" aria-label="${L('סוג תכנון', 'Тип плана')}">${[['m', L('הוצאות חודשיות', 'Расходы в месяц')], ['y', L('שנתי וחגים', 'Годовые и праздники')], ['inc', L('הכנסות', 'Доходы')]].map(([v, n]) => `<button type="button" data-act="plan-tab" data-v="${v}" aria-pressed="${tab === v}">${n}</button>`).join('')}</div>
      <div class="card">${tab === 'y' ? `<p class="muted small" style="margin-top:0">${L('רק התוספת מעבר לחודש רגיל. הסכום מחולק ל-12 בהפרשה לקופה.', 'Только сверх обычного месяца. Сумма делится на 12.')}</p>` : ''}${groupHtml}</div></div>`;
  };
  function planRow(c, k) {
    const line = App.planLine(c.id, k ? k.id : null), id = 'pl-' + c.id + '-' + (k ? k.id : 'h');
    return `<div class="pl"><label for="${id}">${esc(K.label(c, App.S.lang))}${k ? ' · <b>' + esc(k.name || L('ילד', 'Ребёнок')) + '</b>' : ''}${line && line.est ? ` <span class="muted small">(${L('הערכה', 'оценка')})</span>` : ''}</label><input class="t num" id="${id}" inputmode="decimal" value="${line ? M.plain(line.amount) : ''}" placeholder="0" data-change="plan-amt" data-c="${c.id}" data-k="${k ? esc(k.id) : ''}"></div>`;
  }
  function customRows(g) {
    return (App.S.custom || []).filter(c => c.group === g).map(c => planRow(Object.assign({ he: c.name, ru: c.name }, c), null)).join('');
  }
  App.CHANGE['plan-amt'] = b => {
    const p = M.parse(b.value || '0');
    if (b.value.trim() && (!p.ok || p.negative)) { b.setAttribute('aria-invalid', 'true'); App.toast(L('סכום לא תקין', 'Неверная сумма')); return; }
    b.removeAttribute('aria-invalid');
    App.setPlan(b.dataset.c, b.dataset.k || null, b.value.trim() ? p.agorot : 0);
    const det = b.closest('details'); App._open = det && det.dataset.g;
    App.save(); App.refresh();
  };
  App.ACT['plan-tab'] = b => { App.planTab = b.dataset.v; App._open = null; App.refresh(); };
  App.ACT['plan-kid'] = b => { App._addKid = b.dataset.c + ':' + b.dataset.k; App._open = b.closest('details').dataset.g; App.refresh(); setTimeout(() => { const i = document.getElementById('pl-' + b.dataset.c + '-' + b.dataset.k); if (i) i.focus(); }, 30); };
  App.ACT['open-setup-q'] = () => { App.S.setupDone = false; App.S.setupStep = 1; App.renderSetup(); };
  App.ACT['plan-custom'] = b => {
    App.sheet(L('שורה אישית', 'Своя строка'), `<label class="f" for="cu-n">${L('שם הסעיף', 'Название')}</label><input class="t" id="cu-n" maxlength="40"><button type="button" class="btn primary block" style="margin-top:12px" id="cu-ok">${L('הוספה', 'Добавить')}</button>`, h => {
      h.querySelector('#cu-ok').onclick = () => {
        const name = h.querySelector('#cu-n').value.trim(); if (!name) return;
        const g = K.groupOf[b.dataset.g], id = 'cu-' + App.uid();
        App.S.custom = App.S.custom || []; App.S.custom.push({ id, group: g.id, name });
        K.byId[id] = { id, group: g.id, he: name, ru: name, type: g.type, freq: g.freq, kid: false }; K.cats.push(K.byId[id]);
        App._open = g.id; App.save(); App.closeSheet(); App.refresh();
      };
    });
  };
  // Custom lines live in the state; register them in the catalog on load.
  App.registerCustom = () => (App.S.custom || []).forEach(c => { if (!K.byId[c.id]) { const g = K.groupOf[c.group]; if (!g) return; K.byId[c.id] = { id: c.id, group: g.id, he: c.name, ru: c.name, type: g.type, freq: g.freq, kid: false }; K.cats.push(K.byId[c.id]); } });

  // ================= CHARTS =================
  App.screens.charts = function () {
    const S = App.S, months = E.lastMonths(6), mon = E.ym(E.today()), a = E.monthActual(S, mon), p = E.planTotals(S);
    const ml = m => new Date(m + '-15').toLocaleDateString(S.lang === 'ru' ? 'ru-RU' : 'he-IL', { month: 'short' });
    const rows = months.map(m => { const x = E.monthActual(S, m); return { l: ml(m), a: x.inc, b: x.exp }; });
    const grp = Object.entries(a.exp ? a.byGroup : p.byGroup).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]).map(([g, v]) => ({ n: App.groupName(g), v }));
    const fc = E.forecast(S), fcL = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setMonth(d.getMonth() + i); return d.toLocaleDateString(S.lang === 'ru' ? 'ru-RU' : 'he-IL', { month: 'short' }); });
    const kidsRows = App.kids().map(k => ({ n: k.name || L('ילד', 'Ребёнок'), v: p.byMember[k.id] || 0 })).filter(x => x.v > 0);
    const cls = App.CLS().map(([v, n]) => ({ n, v: a.byCls[v] || 0 })).filter(x => x.v > 0);
    const pay = App.PAYS().map(([v, n]) => ({ n, v: a.byPay[v] || 0 })).filter(x => x.v > 0);
    const food = E.foodPerPerson(S);
    const incomeMonth = a.inc || p.incM, maaserDue = Math.round(incomeMonth * (S.settings.maaserPct || 10) / 100), maaserGiven = (a.byCat.maaser || 0) + (a.byCat.tzedaka || 0);
    const card = (t, inner, note) => `<div class="card"><h2>${t}</h2>${inner}${note ? `<p class="muted small" style="margin:8px 0 0">${note}</p>` : ''}</div>`;
    return top(L('גרפים', 'Графики')) + `<div class="wrap">
      ${grp.length ? card(a.exp ? L('הוצאות החודש לפי תחום', 'Расходы месяца по разделам') : L('התכנון לפי תחום', 'План по разделам'), `<div class="row" style="flex-wrap:nowrap">${CH.donut(grp, L('תרשים עוגה', 'Круговая диаграмма'))}${CH.legend(grp, v => F(v))}</div>`) : ''}
      ${card(L('נכנס מול יצא, חצי שנה', 'Доходы и расходы за полгода'), CH.bars(rows, L('הכנסות והוצאות לפי חודש', 'Доходы и расходы по месяцам'), [L('הכנסות', 'Доходы'), L('הוצאות', 'Расходы')]), L('בהיר: נכנס. כהה: יצא. אדום: חודש שבו יצא יותר משנכנס.', 'Светлое: доходы. Тёмное: расходы. Красное: расходы больше доходов.'))}
      ${p.expY ? card(L('הקופה השנתית בשנה הקרובה', 'Годовой фонд на год вперёд'), CH.line(fc, L('תחזית הקופה', 'Прогноз фонда'), fcL), L('הפקדה חודשית פחות החגים בזמנם. נקודה אדומה: חודש שבו הקופה לא מספיקה.', 'Взносы минус праздники. Красная точка: фонда не хватает.')) : ''}
      ${kidsRows.length ? card(L('מתוכנן לכל ילד בחודש', 'План на каждого ребёнка в месяц'), CH.legend(kidsRows, v => F(v)) + kidsRows.map(x => CH.meter(x.v, Math.max(...kidsRows.map(r => r.v)), false)).join('')) : ''}
      ${cls.length ? card(L('סוג ההוצאה החודש', 'Тип расходов в месяце'), `<div class="row" style="flex-wrap:nowrap">${CH.donut(cls, L('סיווג', 'Классификация'))}${CH.legend(cls, v => F(v))}</div>`) : ''}
      ${pay.length ? card(L('אמצעי תשלום החודש', 'Способы оплаты в месяце'), CH.legend(pay, v => F(v))) : ''}
      ${food.monthly ? card(L('מזון לנפש לשבוע', 'Еда на человека в неделю'), `<div class="big num">${F(food.perPersonWeek)}</div>`, App.plural(food.people, L('נפש אחת', ''), L('נפשות', ''), 'человек', 'человека', 'человек') + ' · ' + L('מזון בחודש ', 'еда в месяц ') + F(food.monthly)) : ''}
      ${S.settings.maaserOn ? card(L('מעשר החודש', 'Маасер в этом месяце'), `<div class="between"><span>${L('ניתן', 'Дано')}</span><b class="num">${F(maaserGiven)}</b></div><div class="between"><span>${S.settings.maaserPct}% ${L('מההכנסה', 'от дохода')}</span><b class="num">${F(maaserDue)}</b></div>`) : ''}
    </div>`;
  };
})();
