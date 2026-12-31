/* "More": Mesila forms, event budgets, debts, assets, goals, wants, family, saving and backup, bank import, settings. */
(function () {
  const App = window.App, E = window.Engine, K = window.Catalog, M = window.Money, IO = window.IO;
  const L = (a, b) => App.L(a, b), esc = App.esc, F = (a, o) => App.fmt(a, o);
  const top = (t, back) => `<header class="top"><h1>${esc(t)}</h1>${back ? `<button type="button" class="btn link noprint" data-act="go" data-to="${back}">${L('חזרה', 'Назад')}</button>` : ''}</header>`;
  const sum = E.sum;

  App.screens.more = function () {
    const tool = (to, t, s) => `<button type="button" class="tool" data-act="go" data-to="${to}"><b>${t}</b><span>${s}</span></button>`;
    return top(L('עוד', 'Ещё')) + `<div class="wrap">
      <h2 style="margin:4px 0 0;font-size:16px" class="muted">${L('הכסף', 'Деньги')}</h2><div class="grid2">
      ${tool('forms', L('טפסי מסילה', 'Формы Месилы'), L('תמונת מצב, תקציבים, מעקב. למילוי ולהדפסה', 'Снимок, бюджеты, учёт. Заполнить и распечатать'))}
      ${tool('charts', L('גרפים', 'Графики'), L('עוגה, חודש מול חודש, תחזית הקופה', 'Круг, по месяцам, прогноз фонда'))}
      ${tool('debts', L('חובות והלוואות', 'Долги и займы'), L('גמ״חים, בנק, אשראי, פיגורים', 'Гмахи, банк, карта, долги'))}
      ${tool('events', L('תקציבי אירועים', 'Бюджеты событий'), L('פסח, חתונה, בר מצווה, רכב, דירה', 'Песах, свадьба, бар-мицва, машина, квартира'))}
      ${tool('goals', L('יעדים לטווח ארוך', 'Долгосрочные цели'), L('חתונות, דירה, הרחבה', 'Свадьбы, квартира, расширение'))}
      ${tool('assets', L('נכסים מול התחייבויות', 'Активы и обязательства'), L('מה יש לנו ומה אנחנו חייבים', 'Что есть и что должны'))}
      ${tool('wants', L('צרכים ורצונות', 'Нужды и желания'), L('רשימה שמחכה שבוע לפני קנייה', 'Список, ждущий неделю до покупки'))}
      </div><h2 style="margin:8px 0 0;font-size:16px" class="muted">${L('הבית והמערכת', 'Семья и система')}</h2><div class="grid2">
      ${tool('family', L('המשפחה', 'Семья'), L('הורים וילדים', 'Родители и дети'))}
      ${tool('save', L('שמירה וגיבוי', 'Сохранение и копии'), L('מכשיר, דרייב או מייל', 'Устройство, Drive или почта'))}
      ${tool('importbank', L('ייבוא מהבנק', 'Импорт из банка'), L('קובץ CSV מהבנק או מחברת האשראי', 'CSV из банка или карты'))}
      ${tool('settings', L('הגדרות', 'Настройки'), L('שפה, תצוגה, מעשר', 'Язык, вид, маасер'))}
      </div></div>`;
  };

  // ================= MESILA FORMS =================
  const FORMS = () => [
    ['snap-month', L('תמונת מצב חודשית', 'Месячный снимок'), L('הכנסות והוצאות בחודש, עם ובלי חובות', 'Доходы и расходы в месяц')],
    ['snap-year', L('תמונת מצב שנתית', 'Годовой снимок'), L('הכנסות והוצאות שנתיות ומעגל השנה', 'Годовые доходы, расходы и праздники')],
    ['snap-debts', L('תמונת מצב חובות', 'Снимок долгов'), L('הלוואות, פיגורים וחובות נוספים', 'Займы, просрочки и прочее')],
    ['networth', L('נכסים מול התחייבויות', 'Активы и обязательства'), L('נכסים, מי שחייב לנו, חובות', 'Активы, кто нам должен, долги')],
    ['summary', L('סיכום תמונת המצב', 'Итог снимка'), L('המספרים, המסקנות והבעיות', 'Цифры, выводы, проблемы')],
    ['budget-month', L('התקציב החודשי', 'Месячный бюджет'), L('מתוכנן מול בפועל, בנק ומזומן', 'План и факт, банк и наличные')],
    ['budget-year', L('התקציב השנתי', 'Годовой бюджет'), L('לכל חג: צפוי, בפועל, מהקופה', 'Ожидаемое, факт, из фонда')],
    ['budget-multi', L('התקציב הרב־שנתי', 'Многолетний бюджет'), L('יעדים, סכום חודשי ויתרה', 'Цели, ежемесячно, остаток')],
    ['tracking', L('מעקב תנועות', 'Учёт движений'), L('כל רישום עם סוג ההוצאה', 'Все записи с типом')],
    ['classify', L('טבלת סיווג הוצאות', 'Классификация расходов'), L('קבועות, משתנות, שוטפות, שנתיות', 'Постоянные, переменные, текущие, годовые')],
    ['wants', L('צרכים ורצונות', 'Нужды и желания'), L('מה צריך ומה רוצים', 'Что нужно и что хочется')],
    ['docs', L('המסמכים לאיסוף', 'Документы для сбора'), L('רשימת סימון לפני הפגישה', 'Чек-лист перед встречей')],
    ['questions', L('שאלון מסכם', 'Итоговая анкета'), L('המצב, הבעיה, הפתרון', 'Ситуация, проблема, решение')]
  ];
  App.screens.forms = function () {
    return top(L('טפסי מסילה', 'Формы Месилы'), 'more') + `<div class="wrap"><p class="muted" style="margin:0">${L('כל טופס מתמלא אוטומטית מהנתונים שלכם. אפשר גם להדפיס ריק.', 'Каждая форма заполняется вашими данными. Можно распечатать пустую.')}</p>
      <div class="grid2">${FORMS().map(([id, t, s]) => `<button type="button" class="tool" data-act="go" data-to="form-${id}"><b>${t}</b><span>${s}</span></button>`).join('')}</div></div>`;
  };
  const tbl = (head, rows, foot) => `<div class="scroll"><table class="form"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td${typeof c === 'number' ? ' class="n"' : ''}>${typeof c === 'number' ? F(c) : esc(c == null ? '' : c)}</td>`).join('')}</tr>`).join('')}</tbody>${foot ? `<tfoot><tr>${foot.map(c => `<th${typeof c === 'number' ? ' class="n"' : ''}>${typeof c === 'number' ? F(c) : esc(c)}</th>`).join('')}</tr></tfoot>` : ''}</table></div>`;
  function planRowsFor(groupIds, blank) {
    const rows = [];
    groupIds.forEach(g => K.inGroup(g).forEach(c => {
      const ps = App.S.plan.filter(p => p.cat === c.id);
      if (blank) rows.push([K.label(c, App.S.lang), '', '']);
      else ps.forEach(p => rows.push([K.label(c, App.S.lang) + (p.member ? ' · ' + App.memberName(p.member) : ''), p.amount, p.note || '']));
    }));
    return rows;
  }
  App.screens.form = function (id) {
    const S = App.S, blank = !!App.formBlank, t = E.planTotals(S), f = FORMS().find(x => x[0] === id) || FORMS()[0], mon = E.ym(E.today()), a = E.monthActual(S, mon);
    const H = [L('סעיף', 'Статья'), L('סכום', 'Сумма'), L('הערות', 'Заметки')];
    let body = '';
    const sec = (title, inner) => `<div class="card"><h2>${esc(title)}</h2>${inner}</div>`;
    // A group section: in a filled form, empty groups are left out and each group gets its own total.
    const grpSec = (title, rows) => {
      if (!blank && !rows.length) return '';
      const tot = rows.reduce((x, r) => x + (typeof r[1] === 'number' ? r[1] : 0), 0);
      return sec(title, tbl(H, rows, blank ? null : [L('סה״כ', 'Итого'), tot, '']));
    };
    const kv = (k, v, cls) => `<div class="between"><span>${esc(k)}</span><b class="num ${cls || ''}">${blank ? '_______' : F(v)}</b></div>`;
    if (id === 'snap-month') {
      body = sec(L('הכנסות חודשיות', 'Месячные доходы'), tbl(H, planRowsFor(['inc-salary', 'inc-allow'], blank), blank ? null : [L('סה״כ', 'Итого'), t.incM, '']))
        + ['fixed', 'bills', 'kids', 'daily', 'torah', 'saving'].map(g => grpSec(App.groupName(g), planRowsFor([g], blank))).join('')
        + sec(L('החזרי חובות חודשיים', 'Ежемесячные возвраты долгов'), tbl([L('גמ״ח / בנק / אשראי', 'Гмах / банк / карта'), L('סכום', 'Сумма'), L('תשלומים שנשארו', 'Осталось платежей')], blank ? [['', '', ''], ['', '', '']] : S.debts.map(d => [d.name || '', d.monthly || 0, String(d.left || '')]), blank ? null : [L('סה״כ', 'Итого'), t.debtM, '']))
        + sec(L('סיכום', 'Итог'), kv(L('הוצאות בלי חובות', 'Расходы без долгов'), t.expM) + kv(L('הוצאות כולל חובות', 'Расходы с долгами'), t.expM + t.debtM) + kv(L('הכנסות פחות הוצאות, בלי חובות', 'Доходы минус расходы, без долгов'), t.balNoDebt, t.balNoDebt < 0 ? 'bad' : '') + kv(L('הכנסות פחות הוצאות, כולל חובות', 'Доходы минус расходы, с долгами'), t.balMonth, t.balMonth < 0 ? 'bad' : '')
          + (blank ? '' : `<div class="between"><span>${L('מזון לנפש לשבוע', 'Еда на человека в неделю')}</span><b class="num">${F(E.foodPerPerson(S).perPersonWeek)}</b></div>`));
    } else if (id === 'snap-year') {
      body = sec(L('הכנסות שנתיות', 'Годовые доходы'), tbl(H, planRowsFor(['inc-year'], blank), blank ? null : [L('סה״כ', 'Итого'), t.incY, '']))
        + K.groupsOf('exp', 'y').map(g => grpSec(K.label(g, S.lang), planRowsFor([g.id], blank))).join('')
        + sec(L('מאזן', 'Баланс'), kv(L('יתרה שנתית (הכנסות פחות הוצאות שנתיות)', 'Годовой остаток'), t.incY - t.expY) + kv(L('יתרה חודשית כפול 12', 'Месячный остаток × 12'), t.balMonth * 12) + kv(L('מאזן שנתי כולל', 'Общий годовой баланс'), t.yearTotal, t.yearTotal < 0 ? 'bad' : '') + kv(L('בחלוקה לחודש', 'В пересчёте на месяц'), t.weighted, t.weighted < 0 ? 'bad' : ''));
    } else if (id === 'snap-debts') {
      const types = App.DEBT_TYPES(), tn = v => (types.find(x => x[0] === v) || [, v])[1], urg = u => [, L('דחוף מאוד', 'Очень срочно'), L('דחוף', 'Срочно'), L('לא דחוף', 'Не срочно'), L('עומד', 'Стоит')][u] || '';
      const rows = blank ? [['', '', '', '', '', ''], ['', '', '', '', '', ''], ['', '', '', '', '', '']] : S.debts.map(d => [d.name || tn(d.type), tn(d.type), d.balance || 0, d.monthly || 0, String(d.left || ''), urg(d.urgency)]);
      body = sec(L('כל החובות', 'Все долги'), tbl([L('שם', 'Название'), L('סוג', 'Тип'), L('יתרה', 'Остаток'), L('תשלום חודשי', 'Платёж'), L('נשארו', 'Осталось'), L('דחיפות', 'Срочность')], rows, blank ? null : [L('סה״כ', 'Итого'), '', E.debtTotals(S).balance, E.debtTotals(S).monthly, '', '']));
    } else if (id === 'networth') {
      const nw = E.netWorth(S);
      body = sec(L('נכסים וחסכונות', 'Активы и сбережения'), tbl([L('נכס', 'Актив'), L('שווי', 'Стоимость')], blank ? ASSET_KINDS().map(k => [k[1], '']) : S.assets.map(x => [x.name || (ASSET_KINDS().find(k => k[0] === x.kind) || [, ''])[1], x.value || 0])))
        + sec(L('מי שחייב לנו', 'Кто нам должен'), tbl([L('שם', 'Имя'), L('סכום', 'Сумма'), L('מתי', 'Когда')], blank ? [['', '', ''], ['', '', '']] : S.owed.map(o => [o.name, o.amount || 0, o.due || ''])))
        + sec(L('סיכום', 'Итог'), kv(L('סה״כ נכסים', 'Всего активов'), nw.assets) + kv(L('סה״כ חובות', 'Всего долгов'), nw.debts) + kv(L('יתרה', 'Остаток'), nw.net, nw.net < 0 ? 'bad' : ''));
    } else if (id === 'summary') {
      body = sec(L('המספרים', 'Цифры'), kv(L('הכנסות לחודש (כולל שנתי)', 'Доход в месяц (с годовым)'), t.incM + Math.round(t.incY / 12)) + kv(L('הוצאות לחודש (כולל שנתי)', 'Расход в месяц (с годовым)'), t.expM + Math.round(t.expY / 12)) + kv(L('הפרש חודשי בלי חובות', 'Разница без долгов'), t.weightedNoDebt, t.weightedNoDebt < 0 ? 'bad' : '') + kv(L('הפרש חודשי עם חובות', 'Разница с долгами'), t.weighted, t.weighted < 0 ? 'bad' : '') + kv(L('החזרי חובות בחודש', 'Возврат долгов в месяц'), t.debtM) + kv(L('סה״כ חובות', 'Всего долгов'), E.debtTotals(S).balance) + kv(L('נכסים פחות התחייבויות', 'Активы минус обязательства'), E.netWorth(S).net))
        + sec(L('המסקנות שלנו', 'Наши выводы'), `<label class="sr" for="n-c">${L('מסקנות', 'Выводы')}</label><textarea class="t" id="n-c" data-change="note" data-k="conclusions">${esc(blank ? '' : S.notes.conclusions)}</textarea>`)
        + sec(L('הבעיות שזיהינו', 'Найденные проблемы'), `<label class="sr" for="n-p">${L('בעיות', 'Проблемы')}</label><textarea class="t" id="n-p" data-change="note" data-k="problems">${esc(blank ? '' : S.notes.problems)}</textarea>`);
    } else if (id === 'budget-month') {
      const rows = [];
      K.groupsOf('exp', 'm').forEach(g => K.inGroup(g.id).forEach(c => {
        const plan = sum(S.plan.filter(p => p.cat === c.id), p => p.amount), bank = sum(S.tx.filter(x => x.cat === c.id && E.ym(x.date) === mon && x.pay !== 'cash'), x => x.kind === 'refund' ? -x.amount : x.kind === 'exp' ? x.amount : 0), cash = sum(S.tx.filter(x => x.cat === c.id && E.ym(x.date) === mon && x.pay === 'cash'), x => x.kind === 'refund' ? -x.amount : x.kind === 'exp' ? x.amount : 0);
        if (blank || plan || bank || cash) rows.push([K.label(c, S.lang), blank ? '' : plan, blank ? '' : bank, blank ? '' : cash]);
      }));
      body = sec(L('הוצאות החודש', 'Расходы месяца'), tbl([L('סעיף', 'Статья'), L('מתוכנן', 'План'), L('בפועל בנק ואשראי', 'Факт банк/карта'), L('בפועל מזומן', 'Факт наличные')], rows, blank ? null : [L('סה״כ', 'Итого'), t.expM, a.exp - sum(S.tx.filter(x => E.ym(x.date) === mon && x.pay === 'cash' && x.kind === 'exp'), x => x.amount), sum(S.tx.filter(x => E.ym(x.date) === mon && x.pay === 'cash' && x.kind === 'exp'), x => x.amount)]))
        + sec(L('יתרה', 'Остаток'), kv(L('הכנסות מתוכננות', 'План доходов'), t.incM) + kv(L('הכנסות בפועל', 'Факт доходов'), a.inc) + kv(L('יתרה בפועל', 'Фактический остаток'), a.inc - a.exp, a.inc - a.exp < 0 ? 'bad' : ''));
    } else if (id === 'budget-year') {
      body = K.groupsOf('exp', 'y').map(g => {
        const rows = K.inGroup(g.id).map(c => { const plan = sum(S.plan.filter(p => p.cat === c.id), p => p.amount), act = sum(S.tx.filter(x => x.cat === c.id && x.date >= yearStart()), x => x.kind === 'refund' ? -x.amount : x.kind === 'exp' ? x.amount : 0), fromFund = sum(S.tx.filter(x => x.cat === c.id && x.fromFund && x.date >= yearStart()), x => x.amount); return (blank || plan || act) ? [K.label(c, S.lang), blank ? '' : plan, blank ? '' : act, blank ? '' : fromFund] : null; }).filter(Boolean);
        return rows.length ? sec(K.label(g, S.lang), tbl([L('סעיף', 'Статья'), L('צפוי', 'Ожидается'), L('בפועל', 'Факт'), L('מהקופה', 'Из фонда')], rows)) : '';
      }).join('') || `<p class="empty">${L('עוד אין סעיפים שנתיים. אפשר להוסיף בתכנון.', 'Годовых статей пока нет.')}</p>`;
    } else if (id === 'budget-multi') {
      body = sec(L('יעדים', 'Цели'), tbl([L('מטרה', 'Цель'), L('תאריך יעד', 'Срок'), L('סכום יעד', 'Сумма'), L('בחודש', 'В месяц'), L('נחסך', 'Накоплено')], blank ? [['', '', '', '', ''], ['', '', '', '', '']] : S.goals.map(g => [g.name, g.date || '', g.target || 0, goalMonthly(g), g.saved || 0])));
    } else if (id === 'tracking') {
      const list = S.tx.filter(x => E.ym(x.date) === mon).sort((x, y) => x.date.localeCompare(y.date));
      const cl = v => (App.CLS().find(c => c[0] === v) || [, ''])[1];
      body = sec(L('מעקב תנועות לחודש הנוכחי', 'Учёт за текущий месяц'), tbl([L('תאריך', 'Дата'), L('פירוט', 'Описание'), L('הכנסה', 'Доход'), L('הוצאה', 'Расход'), L('סוג', 'Тип')], blank ? Array.from({ length: 15 }, () => ['', '', '', '', '']) : list.map(x => [x.date, App.catName(x.cat) + (x.note ? ' · ' + x.note : ''), x.kind !== 'exp' ? x.amount : '', x.kind === 'exp' ? x.amount : '', cl(x.cls)])))
        + (blank ? '' : sec(L('לפי סוג ההוצאה', 'По типу расхода'), App.CLS().map(([v, n]) => kv(n, a.byCls[v] || 0)).join('')));
    } else if (id === 'classify') {
      const col = gs => gs.flatMap(g => K.inGroup(g).map(c => K.label(c, S.lang)));
      const cols = [col(['fixed']), col(['bills']), col(['daily', 'kids']), col(K.groupsOf('exp', 'y').map(g => g.id)).slice(0, 40)];
      const n = Math.max(...cols.map(c => c.length));
      body = sec(f[1], tbl([L('קבועות', 'Постоянные'), L('משתנות', 'Переменные'), L('שוטפות', 'Текущие'), L('שנתיות', 'Годовые')], Array.from({ length: n }, (_, i) => cols.map(c => c[i] || ''))));
    } else if (id === 'wants') {
      return App.screens.wants();
    } else if (id === 'docs') {
      body = DOCS().map(([g, items]) => sec(g, items.map((it, i) => { const key = g + ':' + i; return `<label class="row" style="min-height:44px"><input type="checkbox" data-change="doc" data-k="${esc(key)}" ${!blank && S.docs[key] ? 'checked' : ''} style="width:22px;height:22px"> ${esc(it)}</label>`; }).join(''))).join('');
    } else if (id === 'questions') {
      const q = S.questions || (S.questions = [{ s: '', p: '', f: '' }, { s: '', p: '', f: '' }, { s: '', p: '', f: '' }]);
      body = sec(f[1], q.map((r, i) => `<div class="grid2" style="grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:8px">${['s', 'p', 'f'].map(k => `<div><label class="f" for="q${i}${k}">${{ s: L('המצב', 'Ситуация'), p: L('הבעיה', 'Проблема'), f: L('הפתרון', 'Решение') }[k]}</label><textarea class="t" id="q${i}${k}" data-change="q" data-i="${i}" data-k="${k}">${esc(blank ? '' : r[k])}</textarea></div>`).join('')}</div>`).join('') + `<button type="button" class="btn" data-act="q-add">+ ${L('שורה', 'Строка')}</button>`);
    }
    return top(f[1], 'forms') + `<div class="wrap"><div class="row noprint"><div class="seg" style="flex:1" role="group" aria-label="${L('מצב הטופס', 'Вид формы')}"><button type="button" data-act="form-blank" data-v="0" aria-pressed="${!blank}">${L('עם הנתונים שלנו', 'С нашими данными')}</button><button type="button" data-act="form-blank" data-v="1" aria-pressed="${blank}">${L('טופס ריק', 'Пустая форма')}</button></div><button type="button" class="btn" data-act="print">${L('הדפסה', 'Печать')}</button></div>
      <p class="printonly">${esc(f[1])} · ${new Date().toLocaleDateString(S.lang === 'ru' ? 'ru-RU' : 'he-IL')}</p>${body}
      <p class="muted small">${L('על פי מבנה טפסי התקציב של מסילה, בניסוח שלנו.', 'По структуре бюджетных форм Месилы, своими словами.')}</p></div>`;
  };
  function yearStart() { const d = new Date(); d.setMonth(d.getMonth() - 11, 1); return d.toISOString().slice(0, 10); }
  App.ACT['form-blank'] = b => { App.formBlank = b.dataset.v === '1'; App.refresh(); };
  App.ACT.print = () => { try { window.print(); } catch (e) { App.toast(L('ההדפסה לא זמינה כאן. בטלפון: שיתוף ואז הדפסה.', 'Печать здесь недоступна.')); } };
  App.CHANGE.note = b => { App.S.notes[b.dataset.k] = b.value; App.save(); };
  App.CHANGE.doc = b => { App.S.docs[b.dataset.k] = b.checked; App.save(); };
  App.CHANGE.q = b => { App.S.questions[+b.dataset.i][b.dataset.k] = b.value; App.save(); };
  App.ACT['q-add'] = () => { App.S.questions.push({ s: '', p: '', f: '' }); App.save(); App.refresh(); };
  const DOCS = () => [
    [L('בנק', 'Банк'), [L('דפי חשבון של 3 החודשים האחרונים', 'Выписки за 3 месяца'), L('פירוט עמלות והוראות קבע', 'Комиссии и постоянные поручения'), L('דוחות אשראי של 3 חודשים', 'Отчёты по картам за 3 месяца'), L('מצב הלוואות ומשכנתא', 'Займы и ипотека'), L('מסגרת ואוברדראפט', 'Кредитная линия и овердрафт')]],
    [L('חשבונות אחרונים', 'Последние счета'), [L('חשמל, מים, גז', 'Электричество, вода, газ'), L('ארנונה', 'Арнона'), L('טלפון וסלולר', 'Телефон'), L('קופת חולים וביטוח לאומי', 'Больничная касса и Битуах Леуми'), L('מנויים', 'Подписки')]],
    [L('ביטוחים', 'Страховки'), [L('חיים ובריאות', 'Жизнь и здоровье'), L('דירה ורכב', 'Квартира и машина'), L('סיעודי', 'Уход')]],
    [L('חובות', 'Долги'), [L('רשימת גמ״חים', 'Список гмахов'), L('צ׳קים שלא נפרעו', 'Непогашенные чеки'), L('תשלומים שנשארו באשראי', 'Остатки рассрочек'), L('הוצאה לפועל, אם יש', 'Исполнительное производство, если есть'), L('קניות בהקפה', 'Покупки в долг')]],
    [L('עבודה וחיסכון', 'Работа и сбережения'), [L('3 תלושי שכר אחרונים', '3 последних расчётных листа'), L('לעצמאי: דוח רווח והפסד', 'Для ИП: отчёт о прибыли'), L('קופות גמל, פנסיה, קרן השתלמות', 'Пенсионные фонды')]]
  ];

  // ================= DEBTS =================
  App.screens.debts = function () {
    const S = App.S, d = E.debtTotals(S), types = App.DEBT_TYPES();
    return top(L('חובות והלוואות', 'Долги и займы'), 'more') + `<div class="wrap"><div class="card grid2"><div><span class="muted small">${L('סה״כ חובות', 'Всего долгов')}</span><div class="big num">${F(d.balance)}</div></div><div><span class="muted small">${L('החזר בחודש', 'В месяц')}</span><div class="big num">${F(d.monthly)}</div></div></div>
      <div class="card">${S.debts.length ? `<div class="list">${S.debts.map(x => `<button type="button" class="item" data-act="debt-edit" data-id="${esc(x.id)}"><span class="grow"><b>${esc(x.name || (types.find(t => t[0] === x.type) || [, ''])[1])}</b><br><span class="muted small">${esc((types.find(t => t[0] === x.type) || [, ''])[1])}${x.left ? ' · ' + App.plural(x.left, L('תשלום אחד נשאר', ''), L('תשלומים נשארו', ''), 'платёж остался', 'платежа осталось', 'платежей осталось') : ''}</span></span><span class="num">${F(x.monthly)}<br><span class="muted small">${F(x.balance)}</span></span></button>`).join('')}</div>` : `<p class="empty">${L('לא נרשמו חובות', 'Долгов нет')}</p>`}
      <button type="button" class="btn primary block" data-act="debt-edit">${L('להוסיף חוב', 'Добавить долг')}</button></div></div>`;
  };
  App.ACT['debt-edit'] = b => {
    const S = App.S, d = S.debts.find(x => x.id === b.dataset.id) || App.newDebt(), isNew = !S.debts.includes(d);
    App.sheet(isNew ? L('חוב חדש', 'Новый долг') : L('עריכת חוב', 'Изменить долг'), App.debtRow(d) + `<label class="f" for="du-${d.id}">${L('דחיפות', 'Срочность')}</label><select class="t" id="du-${d.id}">${[1, 2, 3, 4].map(u => `<option value="${u}"${d.urgency === u ? ' selected' : ''}>${[, L('דחוף מאוד', 'Очень срочно'), L('דחוף', 'Срочно'), L('לא דחוף', 'Не срочно'), L('עומד', 'Стоит')][u]}</option>`).join('')}</select>
      <div class="row" style="margin-top:12px"><button type="button" class="btn primary" style="flex:1" id="d-ok">${L('שמירה', 'Сохранить')}</button>${isNew ? '' : `<button type="button" class="btn danger" id="d-del">${L('מחיקה', 'Удалить')}</button>`}</div>`, h => {
      h.querySelector('#d-ok').onclick = () => {
        const r = h.querySelector('.debt-row'), mo = App.readAmount(r, 'dm:' + d.id), ba = App.readAmount(r, 'db:' + d.id);
        if (!mo.ok || !ba.ok || mo.negative || ba.negative) return App.toast(L('סכום לא תקין', 'Неверная сумма'));
        Object.assign(d, { name: r.querySelector('[name=dname]').value.trim(), type: r.querySelector('[name=dtype]').value, monthly: mo.agorot, balance: ba.agorot, left: parseInt(r.querySelector('[name=dleft]').value, 10) || 0, urgency: +h.querySelector('#du-' + d.id).value });
        if (isNew) S.debts.push(d); App.save(); App.closeSheet(); App.refresh();
      };
      const del = h.querySelector('#d-del'); if (del) del.onclick = () => { const i = S.debts.indexOf(d); S.debts.splice(i, 1); App.save(); App.closeSheet(); App.refresh(); App.toast(L('נמחק', 'Удалено'), () => { S.debts.splice(i, 0, d); App.save(); App.refresh(); }); };
    });
  };

  // ================= ASSETS =================
  const ASSET_KINDS = () => [['home', L('דירת מגורים', 'Квартира')], ['invest', L('נכס להשקעה', 'Инвестиционная недвижимость')], ['funds', L('קרנות ומניות', 'Фонды и акции')], ['gemel', L('קופת גמל', 'Копат гемель')], ['pension', L('פנסיה', 'Пенсия')], ['hishtalmut', L('קרן השתלמות', 'Керен иштальмут')], ['saving', L('תוכנית חיסכון', 'Накопления')], ['gemach-dep', L('הפקדה בגמ״ח', 'Вклад в гмах')], ['car', L('רכב', 'Машина')], ['other', L('אחר', 'Другое')]];
  App.screens.assets = function () {
    const S = App.S, nw = E.netWorth(S);
    return top(L('נכסים מול התחייבויות', 'Активы и обязательства'), 'more') + `<div class="wrap"><div class="card grid2"><div><span class="muted small">${L('נכסים', 'Активы')}</span><div class="big num">${F(nw.assets)}</div></div><div><span class="muted small">${L('חובות', 'Долги')}</span><div class="big num">${F(nw.debts)}</div></div><div><span class="muted small">${L('יתרה', 'Остаток')}</span><div class="big num ${nw.net < 0 ? 'bad' : 'good'}">${F(nw.net)}</div></div></div>
      <div class="card"><h2>${L('נכסים', 'Активы')}</h2>${S.assets.map((x, i) => `<div class="pl"><label for="as-${i}">${esc(x.name || (ASSET_KINDS().find(k => k[0] === x.kind) || [, ''])[1])}</label><input class="t num" id="as-${i}" inputmode="decimal" value="${M.plain(x.value)}" data-change="asset" data-i="${i}"></div>`).join('')}
        <label class="f" for="as-new">${L('להוסיף נכס', 'Добавить актив')}</label><div class="row"><select class="t" id="as-new" style="flex:1">${ASSET_KINDS().map(k => `<option value="${k[0]}">${k[1]}</option>`).join('')}</select><button type="button" class="btn" data-act="asset-add">${L('הוספה', 'Добавить')}</button></div></div>
      <div class="card"><h2>${L('מי שחייב לנו', 'Кто нам должен')}</h2>${S.owed.map((o, i) => `<div class="pl"><label for="ow-${i}">${esc(o.name)}</label><input class="t num" id="ow-${i}" inputmode="decimal" value="${M.plain(o.amount)}" data-change="owed" data-i="${i}"></div>`).join('')}
        <div class="row"><label class="sr" for="ow-n">${L('שם', 'Имя')}</label><input class="t" id="ow-n" placeholder="${L('שם', 'Имя')}" style="flex:1"><button type="button" class="btn" data-act="owed-add">${L('הוספה', 'Добавить')}</button></div></div></div>`;
  };
  App.ACT['asset-add'] = () => { const k = document.getElementById('as-new').value; App.S.assets.push({ id: App.uid(), kind: k, name: (ASSET_KINDS().find(x => x[0] === k) || [, ''])[1], value: 0 }); App.save(); App.refresh(); };
  App.CHANGE.asset = b => { const p = M.parse(b.value || '0'); if (!p.ok) return App.toast(L('סכום לא תקין', 'Неверная сумма')); App.S.assets[+b.dataset.i].value = p.agorot; App.save(); App.refresh(); };
  App.ACT['owed-add'] = () => { const n = document.getElementById('ow-n').value.trim(); if (!n) return; App.S.owed.push({ id: App.uid(), name: n, amount: 0, due: '' }); App.save(); App.refresh(); };
  App.CHANGE.owed = b => { const p = M.parse(b.value || '0'); if (!p.ok) return App.toast(L('סכום לא תקין', 'Неверная сумма')); App.S.owed[+b.dataset.i].amount = p.agorot; App.save(); App.refresh(); };

  // ================= GOALS =================
  function goalMonthly(g) {
    if (!g.target || !g.date) return 0;
    const months = Math.max(1, (new Date(g.date) - new Date()) / (30.44 * 864e5));
    return Math.max(0, Math.round((g.target - (g.saved || 0)) / months));
  }
  App.screens.goals = function () {
    const S = App.S;
    return top(L('יעדים לטווח ארוך', 'Долгосрочные цели'), 'more') + `<div class="wrap">${S.goals.map((g, i) => `<div class="card"><div class="between"><h2 style="margin:0">${esc(g.name)}</h2><button type="button" class="btn link" data-act="goal-del" data-i="${i}">${L('הסרה', 'Удалить')}</button></div>
      <div class="grid2"><div><label class="f" for="gt-${i}">${L('סכום יעד', 'Целевая сумма')}</label><input class="t num" id="gt-${i}" inputmode="decimal" value="${M.plain(g.target)}" data-change="goal" data-i="${i}" data-k="target"></div><div><label class="f" for="gd-${i}">${L('תאריך יעד', 'Срок')}</label><input class="t" type="date" id="gd-${i}" value="${esc(g.date || '')}" data-change="goal" data-i="${i}" data-k="date"></div>
      <div><label class="f" for="gs-${i}">${L('נחסך עד היום', 'Накоплено')}</label><input class="t num" id="gs-${i}" inputmode="decimal" value="${M.plain(g.saved)}" data-change="goal" data-i="${i}" data-k="saved"></div><div><span class="f" style="display:block">${L('צריך לחסוך בחודש', 'Нужно в месяц')}</span><b class="big num">${F(goalMonthly(g))}</b></div></div>
      ${window.Charts.meter(g.saved || 0, g.target || 1, false)}</div>`).join('')}
      <div class="card"><label class="f" for="g-new">${L('יעד חדש (למשל חתונה של הבן הגדול)', 'Новая цель')}</label><div class="row"><input class="t" id="g-new" style="flex:1"><button type="button" class="btn primary" data-act="goal-add">${L('הוספה', 'Добавить')}</button></div>
      <div class="chips" style="margin-top:8px">${[L('חתונה', 'Свадьба'), L('דירה לילד', 'Квартира ребёнку'), L('הרחבת הדירה', 'Расширение квартиры'), L('בר מצווה', 'Бар-мицва')].map(x => `<button type="button" class="chip" data-act="goal-quick" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div></div></div>`;
  };
  App.ACT['goal-add'] = () => { const n = document.getElementById('g-new').value.trim(); if (!n) return; App.S.goals.push({ id: App.uid(), name: n, target: 0, date: '', saved: 0 }); App.save(); App.refresh(); };
  App.ACT['goal-quick'] = b => { document.getElementById('g-new').value = b.dataset.v; App.ACT['goal-add'](); };
  App.ACT['goal-del'] = b => { const i = +b.dataset.i, g = App.S.goals[i]; App.S.goals.splice(i, 1); App.save(); App.refresh(); App.toast(L('הוסר', 'Удалено'), () => { App.S.goals.splice(i, 0, g); App.save(); App.refresh(); }); };
  App.CHANGE.goal = b => { const g = App.S.goals[+b.dataset.i]; if (b.dataset.k === 'date') g.date = b.value; else { const p = M.parse(b.value || '0'); if (!p.ok) return App.toast(L('סכום לא תקין', 'Неверная сумма')); g[b.dataset.k] = p.agorot; } App.save(); App.refresh(); };

  // ================= WANTS =================
  App.screens.wants = function () {
    const S = App.S, week = 7 * 864e5;
    const item = (w, i) => `<div class="item"><span class="grow">${esc(w.text)}<br><span class="muted small">${w.kind === 'want' ? (Date.now() - new Date(w.date) < week ? L('מחכה שבוע לפני שמחליטים', 'Ждёт неделю до решения') : L('עבר שבוע. עדיין רוצים?', 'Прошла неделя. Всё ещё хотите?')) : L('צורך', 'Нужда')}</span></span><button type="button" class="btn link" data-act="want-del" data-i="${i}">${L('הסרה', 'Удалить')}</button></div>`;
    return top(L('צרכים ורצונות', 'Нужды и желания'), 'more') + `<div class="wrap"><div class="card"><label class="f" for="w-new">${L('מה לרשום?', 'Что записать?')}</label><input class="t" id="w-new"><div class="row" style="margin-top:8px"><button type="button" class="btn" data-act="want-add" data-k="need">${L('צריך', 'Нужно')}</button><button type="button" class="btn" data-act="want-add" data-k="want">${L('רוצה', 'Хочется')}</button></div></div>
      <div class="grid2"><div class="card"><h2>${L('צרכים', 'Нужды')}</h2>${S.wants.map((w, i) => w.kind === 'need' ? item(w, i) : '').join('') || `<p class="empty">—</p>`}</div><div class="card"><h2>${L('רצונות', 'Желания')}</h2>${S.wants.map((w, i) => w.kind === 'want' ? item(w, i) : '').join('') || `<p class="empty">—</p>`}</div></div></div>`;
  };
  App.ACT['want-add'] = b => { const v = document.getElementById('w-new').value.trim(); if (!v) return; App.S.wants.push({ id: App.uid(), text: v, kind: b.dataset.k, date: new Date().toISOString() }); App.save(); App.refresh(); };
  App.ACT['want-del'] = b => { App.S.wants.splice(+b.dataset.i, 1); App.save(); App.refresh(); };

  // ================= EVENTS =================
  App.screens.events = function () {
    const S = App.S;
    return top(L('תקציבי אירועים', 'Бюджеты событий'), 'more') + `<div class="wrap"><div class="card"><h2>${L('תקציב חדש', 'Новый бюджет')}</h2><div class="chips">${Object.entries(K.EVENTS).map(([k, v]) => `<button type="button" class="chip" data-act="event-new" data-t="${k}">${esc(S.lang === 'ru' ? v.ru : v.he)}</button>`).join('')}</div></div>
      ${S.events.map(ev => { const p = sum(ev.lines, l => l.planned || 0), a = sum(ev.lines, l => l.actual || 0); return `<button type="button" class="card tool" data-act="go" data-to="event-${esc(ev.id)}"><b>${esc(ev.name)}</b><span class="num">${L('מתוכנן', 'План')} ${F(p)} · ${L('בפועל', 'Факт')} ${F(a)}</span></button>`; }).join('')}</div>`;
  };
  App.ACT['event-new'] = b => { const t = K.EVENTS[b.dataset.t], ev = { id: App.uid(), type: b.dataset.t, name: App.S.lang === 'ru' ? t.ru : t.he, date: '', lines: t.lines.map(n => ({ id: App.uid(), name: n, planned: 0, actual: 0, prio: '' })) }; App.S.events.push(ev); App.save(); App.go('event-' + ev.id); };
  App.screens.event = function (id) {
    const S = App.S, ev = S.events.find(e => e.id === id); if (!ev) return App.screens.events();
    const prios = [['must', L('הכרחי', 'Обязательно')], ['maybe', L('אפשרי', 'Возможно')], ['luxury', L('מותרות', 'Роскошь')]];
    const p = sum(ev.lines, l => l.planned || 0), a = sum(ev.lines, l => l.actual || 0);
    return top(ev.name, 'events') + `<div class="wrap"><div class="card grid2"><div><span class="muted small">${L('מתוכנן', 'План')}</span><div class="big num">${F(p)}</div></div><div><span class="muted small">${L('בפועל', 'Факт')}</span><div class="big num ${a > p && p ? 'bad' : ''}">${F(a)}</div></div></div>
      <div class="card"><div class="row noprint" style="margin-bottom:8px"><button type="button" class="btn" data-act="print">${L('הדפסה', 'Печать')}</button><button type="button" class="btn danger" data-act="event-del" data-id="${esc(ev.id)}">${L('מחיקת התקציב', 'Удалить бюджет')}</button></div>
      <div class="scroll"><table class="form"><thead><tr><th>${L('סעיף', 'Статья')}</th><th>${L('מתוכנן', 'План')}</th><th>${L('בפועל', 'Факт')}</th><th>${L('עדיפות', 'Приоритет')}</th></tr></thead><tbody>
      ${ev.lines.map((l, i) => `<tr><td>${esc(l.name)}</td><td><label class="sr" for="ep-${i}">${L('מתוכנן', 'План')}</label><input class="t num" id="ep-${i}" inputmode="decimal" value="${l.planned ? M.plain(l.planned) : ''}" data-change="ev-line" data-e="${esc(ev.id)}" data-i="${i}" data-k="planned"></td><td><label class="sr" for="ea-${i}">${L('בפועל', 'Факт')}</label><input class="t num" id="ea-${i}" inputmode="decimal" value="${l.actual ? M.plain(l.actual) : ''}" data-change="ev-line" data-e="${esc(ev.id)}" data-i="${i}" data-k="actual"></td><td><label class="sr" for="er-${i}">${L('עדיפות', 'Приоритет')}</label><select class="t" id="er-${i}" data-change="ev-line" data-e="${esc(ev.id)}" data-i="${i}" data-k="prio"><option value=""></option>${prios.map(([v, n]) => `<option value="${v}"${l.prio === v ? ' selected' : ''}>${n}</option>`).join('')}</select></td></tr>`).join('')}
      </tbody></table></div><div class="row" style="margin-top:8px"><label class="sr" for="el-new">${L('סעיף נוסף', 'Ещё статья')}</label><input class="t" id="el-new" placeholder="${L('סעיף נוסף', 'Ещё статья')}" style="flex:1"><button type="button" class="btn" data-act="ev-add" data-id="${esc(ev.id)}">${L('הוספה', 'Добавить')}</button></div></div></div>`;
  };
  App.CHANGE['ev-line'] = b => { const ev = App.S.events.find(e => e.id === b.dataset.e), l = ev.lines[+b.dataset.i]; if (b.dataset.k === 'prio') l.prio = b.value; else { const p = M.parse(b.value || '0'); if (!p.ok) return App.toast(L('סכום לא תקין', 'Неверная сумма')); l[b.dataset.k] = p.agorot; } App.save(); App.refresh(); };
  App.ACT['ev-add'] = b => { const v = document.getElementById('el-new').value.trim(); if (!v) return; App.S.events.find(e => e.id === b.dataset.id).lines.push({ id: App.uid(), name: v, planned: 0, actual: 0, prio: '' }); App.save(); App.refresh(); };
  App.ACT['event-del'] = b => App.confirm(L('למחוק את התקציב?', 'Удалить бюджет?'), L('אפשר לבטל מיד אחרי.', 'Можно отменить сразу после.'), L('מחיקה', 'Удалить'), () => { const i = App.S.events.findIndex(e => e.id === b.dataset.id), ev = App.S.events[i]; App.S.events.splice(i, 1); App.save(); App.go('events'); App.toast(L('נמחק', 'Удалено'), () => { App.S.events.splice(i, 0, ev); App.save(); App.refresh(); }); }, true);

  // ================= FAMILY =================
  App.screens.family = function () {
    const S = App.S;
    return top(L('המשפחה', 'Семья'), 'more') + `<div class="wrap"><div class="card">${S.members.map((m, i) => `<div class="row" style="margin-bottom:8px"><label class="sr" for="mn-${i}">${L('שם', 'Имя')}</label><input class="t" id="mn-${i}" value="${esc(m.name)}" data-change="mem" data-i="${i}" data-k="name" style="flex:2"><label class="sr" for="mr-${i}">${L('תפקיד', 'Роль')}</label><select class="t" id="mr-${i}" data-change="mem" data-i="${i}" data-k="role" style="flex:1"><option value="parent"${m.role === 'parent' ? ' selected' : ''}>${L('הורה', 'Родитель')}</option><option value="child"${m.role === 'child' ? ' selected' : ''}>${L('ילד', 'Ребёнок')}</option></select><button type="button" class="icon-btn" data-act="mem-del" data-i="${i}" aria-label="${L('הסרה', 'Удалить')}">✕</button></div>`).join('') || `<p class="empty">${L('עוד לא נרשמו בני משפחה', 'Члены семьи не указаны')}</p>`}
      <div class="row"><button type="button" class="btn" data-act="mem-add" data-r="child">+ ${L('ילד', 'Ребёнок')}</button><button type="button" class="btn" data-act="mem-add" data-r="parent">+ ${L('הורה', 'Родитель')}</button></div></div></div>`;
  };
  App.CHANGE.mem = b => { App.S.members[+b.dataset.i][b.dataset.k] = b.value; App.save(); };
  App.ACT['mem-add'] = b => { App.S.members.push({ id: App.uid(), name: '', role: b.dataset.r, born: null }); App.save(); App.refresh(); setTimeout(() => { const ins = document.querySelectorAll('[data-change=mem][data-k=name]'); if (ins.length) ins[ins.length - 1].focus(); }, 30); };
  App.ACT['mem-del'] = b => {
    const i = +b.dataset.i, m = App.S.members[i], used = App.S.plan.some(p => p.member === m.id) || App.S.tx.some(t => t.member === m.id);
    const go = () => { App.S.members.splice(i, 1); App.S.plan = App.S.plan.filter(p => p.member !== m.id); App.S.tx.forEach(t => { if (t.member === m.id) t.member = null; }); App.save(); App.refresh(); };
    if (used) App.confirm(L('להסיר את ', 'Удалить ') + (m.name || ''), L('הסעיפים המתוכננים שלו יימחקו, והרשומות יעברו ל"כל הבית".', 'Его плановые строки удалятся, записи перейдут на «вся семья».'), L('הסרה', 'Удалить'), go, true); else go();
  };

  // ================= SAVE & BACKUP =================
  App.screens.save = function () {
    const S = App.S, st = S.settings, last = st.lastBackup ? new Date(st.lastBackup).toLocaleDateString(S.lang === 'ru' ? 'ru-RU' : 'he-IL') : L('עוד לא', 'Ещё нет');
    const opt = (v, t, s) => `<button type="button" class="option" data-act="storage" data-v="${v}" aria-pressed="${st.storage === v}"><span><b>${t}</b><span class="muted small">${s}</span></span></button>`;
    return top(L('שמירה וגיבוי', 'Сохранение и копии'), 'more') + `<div class="wrap">
      <div class="card"><h2>${L('איפה נשמר העותק', 'Где хранится копия')}</h2><div class="list" style="gap:10px">
        ${opt('device', L('רק במכשיר', 'Только на устройстве'), L('שום דבר לא יוצא מהטלפון. גיבוי יומי אוטומטי בתוך המכשיר.', 'Ничего не покидает телефон.'))}
        ${opt('drive', L('גוגל דרייב', 'Google Drive'), window.IO.Drive.ready() ? L('שמירה ישירה לדרייב שלכם.', 'Прямое сохранение в ваш Drive.') : L('שמירת קובץ לדרייב דרך תפריט השיתוף, עם תזכורת שבועית.', 'Файл в Drive через меню «Поделиться».'))}
        ${opt('email', L('במייל', 'По почте'), L('קובץ גיבוי נשלח אליכם במייל, עם תזכורת שבועית.', 'Копия уходит вам на почту.'))}</div>
        ${st.storage === 'email' ? `<label class="f" for="bk-email">${L('כתובת המייל', 'Адрес почты')}</label><input class="t" id="bk-email" type="email" dir="ltr" value="${esc(st.email || '')}" data-change="email" autocomplete="email">` : ''}
        <p class="muted small">${L('גיבוי אחרון: ', 'Последняя копия: ')}${esc(last)}</p>
        <button type="button" class="btn primary block" data-act="backup-now">${st.storage === 'email' ? L('לשלוח גיבוי למייל', 'Отправить копию') : st.storage === 'drive' ? L('לשמור בדרייב', 'Сохранить в Drive') : L('לשמור קובץ גיבוי', 'Сохранить файл копии')}</button></div>
      <div class="card"><h2>${L('שחזור', 'Восстановление')}</h2><p class="muted small" style="margin-top:0">${L('לפני כל שחזור נשמר עותק של מה שיש עכשיו.', 'Перед восстановлением сохраняется текущая копия.')}</p>
        <label class="btn block">${L('שחזור מקובץ', 'Восстановить из файла')}<input type="file" accept=".json,application/json" class="sr" data-change="restore-file"></label>
        <button type="button" class="btn block" style="margin-top:8px" data-act="snapshots">${L('גיבויים אוטומטיים במכשיר', 'Автокопии на устройстве')}</button></div>
      <div class="card"><h2>${L('ייצוא', 'Экспорт')}</h2><div class="row"><button type="button" class="btn" data-act="export-csv">${L('קובץ לאקסל (CSV)', 'Файл для Excel (CSV)')}</button><button type="button" class="btn" data-act="export-plan">${L('התכנון לאקסל', 'План в Excel')}</button></div></div></div>`;
  };
  App.ACT.storage = b => { App.S.settings.storage = b.dataset.v; App.save(); App.refresh(); };
  App.CHANGE.email = b => { App.S.settings.email = b.value.trim(); App.save(); };
  const backupName = () => 'תקציב-משפחתי-' + E.today() + '.json';
  App.ACT['backup-now'] = async () => {
    const S = App.S, st = S.settings, json = JSON.stringify(S, null, 1);
    let res;
    if (st.storage === 'drive' && IO.Drive.ready()) {
      try { st.driveFileId = await IO.Drive.save(S); res = 'drive'; } catch (e) { App.toast(navigator.onLine ? L('השמירה לדרייב לא הצליחה. נסו שוב.', 'Не удалось сохранить в Drive.') : L('אין חיבור לאינטרנט. הנתונים שמורים במכשיר.', 'Нет интернета. Данные на устройстве.')); return; }
    } else {
      res = await IO.deliver(backupName(), json, 'application/json');
      if (res === 'cancelled') return;
      if (res === 'failed') return showCopy(json);
      if (st.storage === 'email' && res === 'downloaded' && st.email) {
        // No share sheet: open the mail app; the file was downloaded, to attach.
        location.href = 'mailto:' + encodeURIComponent(st.email) + '?subject=' + encodeURIComponent(L('גיבוי תקציב משפחתי ', 'Копия бюджета ') + E.today()) + '&body=' + encodeURIComponent(L('קובץ הגיבוי ירד למכשיר. צרפו אותו להודעה הזו.', 'Файл копии скачан. Прикрепите его к письму.'));
      }
    }
    st.lastBackup = new Date().toISOString(); App.save(); App.renderBanner();
    App.toast(res === 'drive' ? L('נשמר בדרייב', 'Сохранено в Drive') : res === 'shared' ? L('הקובץ נשלח', 'Файл отправлен') : L('קובץ הגיבוי ירד', 'Файл копии скачан'));
    if (location.hash === '#save') App.refresh();
  };
  function showCopy(text) {
    App.sheet(L('העתקת הגיבוי', 'Копировать копию'), `<p class="muted small">${L('הורדת קבצים לא זמינה כאן. אפשר להעתיק את הטקסט ולשמור אותו.', 'Скачивание недоступно. Скопируйте текст.')}</p><label class="sr" for="cp-t">${L('גיבוי', 'Копия')}</label><textarea class="t" id="cp-t" readonly style="min-height:160px" dir="ltr">${esc(text)}</textarea><button type="button" class="btn primary" id="cp-b">${L('העתקה', 'Копировать')}</button>`, h => { h.querySelector('#cp-b').onclick = async () => { try { await navigator.clipboard.writeText(text); App.toast(L('הועתק', 'Скопировано')); } catch (e) { h.querySelector('#cp-t').select(); } }; });
  }
  App.CHANGE['restore-file'] = async b => {
    const file = b.files && b.files[0]; if (!file) return;
    let data; try { data = JSON.parse(await file.text()); } catch (e) { return App.toast(L('הקובץ לא נקרא. צריך קובץ גיבוי של האפליקציה (JSON).', 'Файл не прочитан. Нужна копия приложения (JSON).')); }
    if (!window.Store.valid(data)) return App.toast(L('זה לא קובץ גיבוי של התקציב', 'Это не копия бюджета'));
    const before = JSON.parse(JSON.stringify(App.S));
    await window.Store.keepCopy(before, 'restore');
    App.S = window.Store.migrate(data); App.S.setupDone = true; App.registerCustom();
    await App.save(true); App.applyLang(); App.renderNav(); App.renderSetup(); App.go('home');
    App.toast(L('שוחזר. הנתונים הקודמים נשמרו בצד.', 'Восстановлено. Прежние данные сохранены.'), async () => { App.S = before; await App.save(true); App.applyLang(); App.renderNav(); App.renderSetup(); App.refresh(); });
  };
  App.ACT.snapshots = async () => {
    const list = await window.Store.snapshots();
    App.sheet(L('גיבויים אוטומטיים', 'Автокопии'), list.length ? `<div class="list">${list.map((s, i) => `<div class="item"><span class="grow">${new Date(s.at).toLocaleString(App.S.lang === 'ru' ? 'ru-RU' : 'he-IL')}<br><span class="muted small">${s.state ? App.plural(s.state.tx.length, L('רשומה אחת', ''), L('רשומות', ''), 'запись', 'записи', 'записей') : L('פגום', 'повреждена')}</span></span>${s.state ? `<button type="button" class="btn" data-act="snap-restore" data-i="${i}">${L('שחזור', 'Восстановить')}</button>` : ''}</div>`).join('')}</div>` : `<p class="empty">${L('עוד אין גיבויים. הם נוצרים פעם ביום.', 'Копий пока нет. Создаются раз в день.')}</p>`);
    App._snaps = list;
  };
  App.ACT['snap-restore'] = async b => {
    const s = App._snaps[+b.dataset.i]; if (!s || !s.state) return;
    const before = JSON.parse(JSON.stringify(App.S)); await window.Store.keepCopy(before, 'snapshot');
    App.S = window.Store.migrate(s.state); App.registerCustom(); await App.save(true); App.closeSheet(); App.applyLang(); App.renderNav(); App.renderSetup(); App.go('home');
    App.toast(L('שוחזר', 'Восстановлено'), async () => { App.S = before; await App.save(true); App.refresh(); });
  };
  App.ACT['export-csv'] = async () => {
    const rows = [[L('תאריך', 'Дата'), L('סוג', 'Тип'), L('סכום', 'Сумма'), L('תחום', 'Раздел'), L('של מי', 'Чьё'), L('אמצעי תשלום', 'Оплата'), L('הערה', 'Заметка')]].concat(App.S.tx.slice().sort((a, b) => a.date.localeCompare(b.date)).map(t => [t.date, { exp: L('הוצאה', 'Расход'), inc: L('הכנסה', 'Доход'), refund: L('החזר', 'Возврат') }[t.kind], (t.amount / 100).toFixed(2), App.catName(t.cat), t.member ? App.memberName(t.member) : '', (App.PAYS().find(p => p[0] === t.pay) || [, ''])[1], t.note || '']));
    const r = await IO.deliver('רשומות-' + E.today() + '.csv', IO.toCSV(rows), 'text/csv;charset=utf-8'); if (r === 'failed') showCopy(IO.toCSV(rows));
  };
  App.ACT['export-plan'] = async () => {
    const rows = [[L('קבוצה', 'Группа'), L('סעיף', 'Статья'), L('של מי', 'Чьё'), L('תדירות', 'Частота'), L('סכום', 'Сумма')]].concat(App.S.plan.map(p => { const c = App.cat(p.cat) || {}; return [App.groupName(c.group), App.catName(p.cat), p.member ? App.memberName(p.member) : '', c.freq === 'y' ? L('שנתי', 'Год') : L('חודשי', 'Месяц'), (p.amount / 100).toFixed(2)]; }));
    const r = await IO.deliver('תכנון-' + E.today() + '.csv', IO.toCSV(rows), 'text/csv;charset=utf-8'); if (r === 'failed') showCopy(IO.toCSV(rows));
  };

  // ================= BANK IMPORT =================
  const WORDS = { groceries: ['שופרסל', 'רמי לוי', 'יוחננוף', 'ויקטורי', 'אושר עד', 'יש חסד', 'סופר', 'מחסני השוק', 'קשת טעמים'], makolet: ['מכולת', 'מינימרקט'], electric: ['חברת החשמל', 'חשמל'], water: ['מים', 'הגיחון', 'מי '], gas: ['אמישראגז', 'פזגז', 'סופרגז', 'גז'], 'phone-mobile': ['פרטנר', 'סלקום', 'פלאפון', 'גולן', 'הוט מובייל', '019', '012'], internet: ['נטפרי', 'אתרוג', 'רימון', 'בזק'], fuel: ['פז', 'סונול', 'דלק', 'דור אלון', 'ten'], health: ['סופר פארם', 'בית מרקחת', 'מכבי', 'כללית', 'מאוחדת', 'לאומית'], arnona: ['עירייה', 'ארנונה'], 'travel-misc': ['רב קו', 'רב-קו', 'אגד', 'דן ', 'מונית', 'גט'], 'kupat-cholim': ['קופת חולים'], 'bank-fees': ['עמלה', 'ריבית'] };
  const guess = note => { const n = (note || '').toLowerCase(); for (const [c, ws] of Object.entries(WORDS)) if (ws.some(w => n.includes(w.toLowerCase()))) return c; return null; };
  App.screens.importbank = function () {
    return top(L('ייבוא מהבנק', 'Импорт из банка'), 'more') + `<div class="wrap"><div class="card"><p style="margin-top:0">${L('מורידים מאתר הבנק או חברת האשראי קובץ CSV של התנועות ובוחרים אותו כאן. הקובץ נקרא במכשיר ולא נשלח לשום מקום.', 'Скачайте CSV с движениями из банка и выберите его здесь. Файл читается на устройстве.')}</p>
      <label class="btn primary block">${L('בחירת קובץ', 'Выбрать файл')}<input type="file" accept=".csv,text/csv,text/plain" class="sr" data-change="import-file"></label>
      <p class="muted small">${L('שורה שכבר קיימת לא תיובא שוב. סכום שלילי נרשם כהחזר.', 'Повторы не импортируются. Отрицательная сумма = возврат.')}</p></div><div id="imp-res"></div></div>`;
  };
  App.CHANGE['import-file'] = async b => {
    const file = b.files && b.files[0]; if (!file) return;
    let text; try { text = await file.text(); } catch (e) { return App.toast(L('הקובץ לא נקרא', 'Файл не прочитан')); }
    const rows = IO.parseCSV(text), res = IO.importRows(rows, App.S, guess), box = document.getElementById('imp-res');
    const why = { date: L('תאריך לא מזוהה', 'Дата не распознана'), amount: L('סכום חסר או לא תקין', 'Нет суммы'), dup: L('כבר קיים', 'Уже есть') };
    if (res.error === 'empty' || !rows.length) { box.innerHTML = `<div class="banner warn">${L('הקובץ ריק', 'Файл пуст')}</div>`; return; }
    App._imp = res.added;
    box.innerHTML = `<div class="card"><h2>${L('מה נמצא בקובץ', 'Что найдено')}</h2><p>${App.plural(res.added.length, L('שורה אחת חדשה', ''), L('שורות חדשות', ''), 'новая строка', 'новые строки', 'новых строк')} · ${App.plural(res.skipped.length, L('שורה אחת דולגה', ''), L('שורות דולגו', ''), 'строка пропущена', 'строки пропущены', 'строк пропущено')}</p>
      ${res.skipped.length ? `<details class="grp"><summary>${L('אילו שורות דולגו ולמה', 'Какие строки пропущены')}</summary>${res.skipped.map(s => `<div class="small"><b>${L('שורה', 'Строка')} ${s.line}:</b> ${esc(why[s.why])} <span class="muted">${esc(s.raw.slice(0, 60))}</span></div>`).join('')}</details>` : ''}
      ${res.added.length ? `<div class="list">${res.added.slice(0, 8).map(App.txItem).join('')}</div><button type="button" class="btn primary block" data-act="import-ok">${L('להוסיף את השורות', 'Добавить строки')}</button>` : ''}</div>`;
  };
  App.ACT['import-ok'] = () => { const add = App._imp || []; App.S.tx.push(...add); App._imp = null; App.save(); App.go('tx'); App.toast(L('נוספו ', 'Добавлено ') + add.length, () => { const ids = new Set(add.map(t => t.id)); App.S.tx = App.S.tx.filter(t => !ids.has(t.id)); App.save(); App.refresh(); }); };

  // ================= SETTINGS =================
  App.screens.settings = function () {
    const S = App.S, st = S.settings;
    return top(L('הגדרות', 'Настройки'), 'more') + `<div class="wrap"><div class="card">
      <label class="f">${L('שפה', 'Язык')}</label><div class="chips"><button type="button" class="chip" data-act="set-lang" data-l="he" aria-pressed="${S.lang !== 'ru'}">עברית</button><button type="button" class="chip" data-act="set-lang" data-l="ru" aria-pressed="${S.lang === 'ru'}">Русский</button></div>
      <label class="f">${L('תצוגה', 'Вид')}</label><div class="chips">${[['auto', L('לפי הטלפון', 'Как в телефоне')], ['light', L('בהיר', 'Светлый')], ['dark', L('כהה', 'Тёмный')]].map(([v, n]) => `<button type="button" class="chip" data-act="theme" data-v="${v}" aria-pressed="${st.theme === v}">${n}</button>`).join('')}</div></div>
      <div class="card"><div class="between"><span><b>${L('מעשר', 'Маасер')}</b><br><span class="muted small">${L('מופיע רק בגרפים, בלי תזכורות', 'Только в графиках, без напоминаний')}</span></span><button type="button" class="chip" data-act="toggle-maaser" aria-pressed="${!!st.maaserOn}">${st.maaserOn ? L('פועל', 'Вкл.') : L('כבוי', 'Выкл.')}</button></div>
      ${st.maaserOn ? `<div class="chips" style="margin-top:8px">${[10, 20].map(p => `<button type="button" class="chip" data-act="maaser-pct" data-v="${p}" aria-pressed="${st.maaserPct === p}">${p === 10 ? L('מעשר 10%', 'Маасер 10%') : L('חומש 20%', 'Хомеш 20%')}</button>`).join('')}</div>` : ''}</div>
      <div class="card"><button type="button" class="btn block" data-act="open-setup-q">${L('לחזור לשאלון הפתיחה', 'Вернуться к вопросам')}</button><button type="button" class="btn danger block" style="margin-top:8px" data-act="reset-all">${L('למחוק הכל ולהתחיל מחדש', 'Удалить всё и начать заново')}</button></div>
      <p class="muted small">${L('גרסה 1.0 · עובד בלי אינטרנט', 'Версия 1.0 · работает без интернета')}</p></div>`;
  };
  App.ACT.theme = b => { App.S.settings.theme = b.dataset.v; App.applyLang(); App.save(); App.refresh(); };
  App.ACT['maaser-pct'] = b => { App.S.settings.maaserPct = +b.dataset.v; App.save(); App.refresh(); };
  App.ACT['reset-all'] = () => App.confirm(L('למחוק את כל הנתונים?', 'Удалить все данные?'), L('עותק של מה שיש עכשיו יישמר בגיבויים האוטומטיים, ואפשר לשחזר ממנו.', 'Копия сохранится в автокопиях.'), L('למחוק הכל', 'Удалить всё'), async () => {
    await window.Store.keepCopy(App.S, 'reset'); const lang = App.S.lang; App.S = window.Store.blank(); App.S.lang = lang; await App.save(true); App.renderSetup(); App.go('home');
  }, true);
})();
