/* Core: state, language, saving, small components, the opening questionnaire. */
(function () {
  const App = window.App = { S: null, ACT: {}, CHANGE: {}, screens: {} };
  const M = window.Money, E = window.Engine, K = window.Catalog, CH = window.Charts;
  const esc = CH.esc;
  App.esc = esc;
  App.L = (he, ru) => (App.S && App.S.lang === 'ru' ? (ru || he) : he);
  const L = App.L;
  App.fmt = (a, o) => M.fmt(a, o);
  App.uid = () => window.IO.uid();
  App.cat = id => K.byId[id];
  App.catName = id => K.label(K.byId[id], App.S.lang) || L('ללא תחום', 'Без категории');
  App.groupName = id => K.label(K.groupOf[id], App.S.lang);
  App.member = id => App.S.members.find(m => m.id === id);
  App.memberName = id => {
    const m = App.member(id); if (!m) return L('כל הבית', 'Вся семья');
    if (m.name) return m.name;
    if (m.role === 'child') { const n = App.S.members.filter(x => x.role === 'child').indexOf(m) + 1; return L('ילד', 'Ребёнок') + ' ' + n; }
    return L('הורה', 'Родитель');
  };
  App.plural = (n, he1, heN, ru1, ru2, ru5) => {
    if (App.S.lang !== 'ru') return n === 1 ? he1 : n + ' ' + heN;
    const r = new Intl.PluralRules('ru').select(n);
    return n + ' ' + (r === 'one' ? ru1 : r === 'few' ? ru2 : ru5);
  };

  // ---------- saving ----------
  let saveTimer = null, saveFailed = false;
  App.save = function (now) {
    clearTimeout(saveTimer);
    const run = async () => {
      const ok = await window.Store.save(App.S);
      if (ok !== !saveFailed) { saveFailed = !ok; App.renderBanner(); }
    };
    if (now) return run();
    saveTimer = setTimeout(run, 250);
  };
  App.saveFailed = () => saveFailed;

  // ---------- toast with undo ----------
  let toastTimer = null;
  App.toast = function (msg, undo) {
    const el = document.getElementById('toast');
    el.innerHTML = `<span>${esc(msg)}</span>${undo ? `<button type="button" id="toast-undo">${L('ביטול', 'Отменить')}</button>` : ''}`;
    el.hidden = false;
    if (undo) document.getElementById('toast-undo').onclick = () => { undo(); el.hidden = true; };
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, undo ? 6000 : 3000);
  };

  // ---------- sheet (modal) ----------
  App.sheet = function (title, body, onMount) {
    const host = document.getElementById('sheet');
    App._lastFocus = document.activeElement;
    host.innerHTML = `<div class="sheet-bg" data-act="sheet-bg"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-t"><div class="between"><h2 id="sheet-t">${esc(title)}</h2><button type="button" class="icon-btn" data-act="sheet-close" aria-label="${L('סגירה', 'Закрыть')}">✕</button></div>${body}</div></div>`;
    host.hidden = false;
    const f = host.querySelector('input,select,textarea,button:not(.icon-btn)'); if (f) setTimeout(() => f.focus(), 30);
    if (onMount) onMount(host);
  };
  App.closeSheet = function () { const h = document.getElementById('sheet'); h.hidden = true; h.innerHTML = ''; if (App._lastFocus) try { App._lastFocus.focus(); } catch (e) {} };
  App.ACT['sheet-close'] = () => App.closeSheet();
  App.ACT['sheet-bg'] = (b, e) => { if (e.target === b) App.closeSheet(); };
  App.confirm = function (title, text, yes, onYes, danger) {
    App.sheet(title, `<p>${esc(text)}</p><div class="row"><button type="button" class="btn ${danger ? 'danger' : 'primary'}" id="cf-yes">${esc(yes)}</button><button type="button" class="btn" data-act="sheet-close">${L('לא עכשיו', 'Не сейчас')}</button></div>`,
      h => { h.querySelector('#cf-yes').onclick = () => { App.closeSheet(); onYes(); }; });
  };

  // ---------- amount field: exact typing + slider + steps ----------
  // Slider max grows with the value, so 1,000 or 25,000 are both reachable.
  App.amountField = function (name, agorot, o) {
    o = o || {};
    const v = (agorot || 0) / 100, id = o.id || ('a-' + name.replace(/[^\w-]/g, '_'));
    const max = Math.max(o.max || 2000, Math.ceil(v * 2 / 100) * 100), step = o.step || (max > 10000 ? 100 : max > 3000 ? 50 : 10);
    return `<div class="amt${o.compact ? ' compact' : ''}" data-amt="${esc(name)}">
      ${o.label !== false ? `<label class="f" for="${id}">${esc(o.label || L('סכום', 'Сумма'))}</label>` : ''}
      <div class="amt-row">
        <button type="button" class="icon-btn" data-act="amt-step" data-d="-${step}" aria-label="${L('פחות', 'Меньше')} ${step}">−</button>
        <input id="${id}" class="amt-text" inputmode="decimal" autocomplete="off" value="${v ? M.plain(agorot) : ''}" placeholder="0" aria-describedby="${id}-e"${o.labelText ? ` aria-label="${esc(o.labelText)}"` : ''}>
        <button type="button" class="icon-btn" data-act="amt-step" data-d="${step}" aria-label="${L('עוד', 'Больше')} ${step}">+</button>
      </div>
      ${o.slider === false ? '' : `<input type="range" class="amt-range" min="0" max="${max}" step="${step}" value="${Math.min(v, max)}" aria-label="${L('סרגל סכום', 'Ползунок суммы')}">`}
      <div class="err" id="${id}-e" aria-live="polite"></div></div>`;
  };
  App.readAmount = function (root, name) {
    const box = root.querySelector(`[data-amt="${CSS.escape(name)}"]`); if (!box) return { ok: true, agorot: 0 };
    const raw = box.querySelector('.amt-text').value;
    if (!raw.trim()) return { ok: true, agorot: 0 };
    const p = M.parse(raw);
    return p;
  };
  function amtSync(box, fromRange) {
    const txt = box.querySelector('.amt-text'), rng = box.querySelector('.amt-range'), err = box.querySelector('.err');
    if (fromRange) { txt.value = (+rng.value).toLocaleString('he-IL'); err.textContent = ''; return; }
    const raw = txt.value.trim(); if (!raw) { err.textContent = ''; if (rng) rng.value = 0; return; }
    const p = M.parse(raw);
    if (!p.ok) { err.textContent = L('אפשר להקליד רק ספרות, נקודה עשרונית ופסיק', 'Только цифры, точка и запятая'); return; }
    if (p.negative) { err.textContent = L('סכום לא יכול להיות שלילי. להחזר כספי בחרו "החזר"', 'Сумма не может быть отрицательной. Для возврата выберите «Возврат»'); return; }
    err.textContent = '';
    if (rng) { const v = p.agorot / 100; if (v > +rng.max) { rng.max = Math.ceil(v * 1.5 / 100) * 100; } rng.value = v; }
  }
  document.addEventListener('input', e => {
    const box = e.target.closest('.amt'); if (box) amtSync(box, e.target.classList.contains('amt-range'));
    if (e.target.id === 'kid-n' && e.target.value !== '') setKidCount(parseInt(e.target.value, 10) || 0);
  });
  App.ACT['amt-step'] = b => {
    const box = b.closest('.amt'), txt = box.querySelector('.amt-text'), p = M.parse(txt.value || '0');
    const v = Math.max(0, (p.ok ? p.agorot / 100 : 0) + (+b.dataset.d));
    txt.value = v.toLocaleString('he-IL'); amtSync(box, false);
    txt.dispatchEvent(new Event('change', { bubbles: true }));
  };

  // ---------- category select, grouped, no duplicates ----------
  App.catOptions = function (type, sel, opts) {
    opts = opts || {};
    return K.groups.filter(g => g.type === type || type === 'all').map(g => {
      const cs = K.inGroup(g.id).filter(c => !opts.only || opts.only.has(c.id));
      if (!cs.length) return '';
      return `<optgroup label="${esc(K.label(g, App.S.lang))}${g.freq === 'y' ? ' · ' + L('שנתי', 'годовое') : ''}">` +
        cs.map(c => `<option value="${c.id}"${c.id === sel ? ' selected' : ''}>${esc(K.label(c, App.S.lang))}</option>`).join('') + '</optgroup>';
    }).join('');
  };

  // ---------- delegation ----------
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const f = App.ACT[b.dataset.act]; if (f) { f(b, e); }
  });
  document.addEventListener('change', e => {
    const b = e.target.closest('[data-change]'); if (!b) return;
    const f = App.CHANGE[b.dataset.change]; if (f) f(b, e);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !document.getElementById('sheet').hidden) App.closeSheet(); });

  // ---------- language / theme ----------
  App.applyLang = function () {
    const ru = App.S.lang === 'ru';
    document.documentElement.lang = ru ? 'ru' : 'he';
    document.documentElement.dir = ru ? 'ltr' : 'rtl';
    document.title = L('תקציב משפחתי', 'Семейный бюджет');
    const th = App.S.settings.theme; if (th === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = th;
  };

  // ---------- banners (saving problems, backup reminder) ----------
  App.renderBanner = function () {
    const el = document.getElementById('banner'); if (!el) return;
    const st = App.S.settings, out = [];
    if (saveFailed) out.push(`<div class="banner bad" role="alert"><span>${L('השמירה במכשיר נכשלה, ייתכן שהזיכרון מלא. כדאי לשמור קובץ גיבוי עכשיו.', 'Не удалось сохранить на устройстве. Сохраните резервный файл сейчас.')}</span><button type="button" class="btn" data-act="backup-now">${L('גיבוי לקובץ', 'Резервный файл')}</button></div>`);
    if (App.loadProblem) out.push(`<div class="banner warn" role="alert"><span>${App.loadProblem.kind === 'restored' ? L('הנתונים השמורים נפגמו. שחזרתי את הגיבוי האחרון מ-', 'Данные повреждены. Восстановлена копия от ') + new Date(App.loadProblem.at).toLocaleDateString(App.S.lang === 'ru' ? 'ru-RU' : 'he-IL') + '. ' + L('העותק הפגום נשמר בצד.', 'Повреждённая копия сохранена отдельно.') : L('הנתונים השמורים נפגמו ולא נמצא גיבוי. העותק הפגום נשמר בצד, ואפשר לשחזר מקובץ.', 'Данные повреждены, копии нет. Можно восстановить из файла.')}</span><button type="button" class="btn link" data-act="dismiss-problem">${L('הבנתי', 'Понятно')}</button></div>`);
    if (st.storage !== 'device' && App.S.setupDone) {
      const days = st.lastBackup ? Math.floor((Date.now() - new Date(st.lastBackup)) / 864e5) : 999;
      if (days >= 7) out.push(`<div class="banner info"><span>${st.storage === 'email' ? L('לא נשלח גיבוי למייל השבוע', 'На этой неделе копия на почту не отправлялась') : L('לא נשמר עותק בדרייב השבוע', 'На этой неделе копия в Drive не сохранялась')}</span><button type="button" class="btn" data-act="backup-now">${st.storage === 'email' ? L('לשלוח עכשיו', 'Отправить') : L('לשמור עכשיו', 'Сохранить')}</button></div>`);
    }
    el.innerHTML = out.join('');
  };
  App.ACT['dismiss-problem'] = () => { App.loadProblem = null; App.renderBanner(); };

  // ---------- router ----------
  App.route = function () {
    const h = (location.hash || '#home').slice(1), [name, arg] = h.split(/-(.+)/);
    const fn = App.screens[name] || App.screens.home;
    document.querySelectorAll('.nav [data-go]').forEach(b => b.setAttribute('aria-current', b.dataset.go === (App.navOf[name] || name) ? 'page' : 'false'));
    document.getElementById('main').innerHTML = fn(arg);
    App.renderBanner();
    if (App.after) { const f = App.after; App.after = null; f(); }
    window.scrollTo(0, 0);
  };
  App.navOf = { forms: 'more', form: 'more', charts: 'more', debts: 'more', family: 'more', save: 'more', settings: 'more', events: 'more', event: 'more', goals: 'more', assets: 'more', wants: 'more', importbank: 'more' };
  App.go = h => { if (location.hash === '#' + h) App.route(); else location.hash = h; };
  App.ACT.go = b => App.go(b.dataset.to);
  window.addEventListener('hashchange', () => App.route());
  App.refresh = () => { App.route(); };

  // ---------- nav ----------
  App.renderNav = function () {
    const ic = {
      home: '<path fill="currentColor" d="M12 3 3 10.5h2.5V20h5v-5.5h3V20h5v-9.5H21z"/>',
      tx: '<path fill="currentColor" d="M5 5h14v2H5zm0 6h14v2H5zm0 6h9v2H5z"/>',
      plan: '<path fill="currentColor" d="M5 3h11l3 3v15H5zm2 2v14h10V7h-2V5zm2 5h6v2H9zm0 4h6v2H9z"/>',
      more: '<path fill="currentColor" d="M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z"/>'
    };
    const b = (go, t) => `<button type="button" data-act="go" data-to="${go}" data-go="${go}" aria-current="false"><svg viewBox="0 0 24 24" aria-hidden="true">${ic[go]}</svg><span>${t}</span></button>`;
    document.getElementById('nav').innerHTML = b('home', L('בית', 'Главная')) + b('tx', L('רשומות', 'Записи')) +
      `<button type="button" class="fab" data-act="add" aria-label="${L('רישום הוצאה או הכנסה', 'Записать расход или доход')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg></button>` +
      b('plan', L('תכנון', 'План')) + b('more', L('עוד', 'Ещё'));
    document.getElementById('nav').setAttribute('aria-label', L('ניווט ראשי', 'Главное меню'));
  };

  // ---------- plan helpers ----------
  App.planLine = (cat, member) => App.S.plan.find(p => p.cat === cat && (p.member || null) === (member || null));
  App.setPlan = function (cat, member, agorot, est) {
    let p = App.planLine(cat, member);
    if (!agorot) { if (p) App.S.plan = App.S.plan.filter(x => x !== p); return; }
    if (!p) { p = { id: App.uid(), cat, member: member || null, amount: 0, note: '', est: !!est }; App.S.plan.push(p); }
    p.amount = agorot; p.est = !!est;
  };
  App.kids = () => App.S.members.filter(m => m.role === 'child');

  // =====================================================================
  // Opening questionnaire: one topic per screen, exact amounts, one skip.
  // =====================================================================
  const STEPS = ['welcome', 'family', 'income', 'housing', 'kids', 'daily', 'debts', 'yearly', 'save'];
  App.STEPS = STEPS;
  function stepFrame(i, title, intro, body, nextLabel) {
    const n = STEPS.length;
    return `<div class="inner"><div class="progress" aria-hidden="true">${STEPS.map((_, j) => `<span class="${j <= i ? 'on' : ''}"></span>`).join('')}</div>
      <div class="between"><span class="muted small">${L('שלב', 'Шаг')} ${i + 1} ${L('מתוך', 'из')} ${n}</span>${i > 0 ? `<button type="button" class="btn link" data-act="setup-back">${L('חזרה', 'Назад')}</button>` : ''}</div>
      <h1 id="setup-t" tabindex="-1">${esc(title)}</h1>${intro ? `<p class="muted" style="margin:0">${esc(intro)}</p>` : ''}
      <form id="setup-form" novalidate>${body}</form>
      <div class="actions">${i > 0 && i < n - 1 ? `<button type="button" class="btn link" data-act="setup-skip">${L('דלג', 'Пропустить')}</button>` : ''}<button type="button" class="btn primary" data-act="setup-next">${esc(nextLabel || L('המשך', 'Далее'))}</button></div></div>`;
  }
  function lines(ids, member) {
    return ids.map(id => App.amountField('p:' + id + ':' + (member || ''), (App.planLine(id, member) || {}).amount, { label: App.catName(id), compact: true })).join('');
  }
  const S_ = {
    welcome() {
      return stepFrame(0, L('ברוכים הבאים לתקציב המשפחתי', 'Добро пожаловать в семейный бюджет'), L('כמה שאלות קצרות, ותראו כמה נשאר בכל חודש ואם יש גירעון. אפשר לדלג על כל שאלה ולהשלים אחר כך.', 'Несколько коротких вопросов, и вы увидите, сколько остаётся каждый месяц. Любой вопрос можно пропустить.'),
        `<label class="f">${L('שפה', 'Язык')}</label><div class="chips" role="group" aria-label="${L('שפה', 'Язык')}"><button type="button" class="chip" data-act="set-lang" data-l="he" aria-pressed="${App.S.lang !== 'ru'}">עברית</button><button type="button" class="chip" data-act="set-lang" data-l="ru" aria-pressed="${App.S.lang === 'ru'}">Русский</button></div>
         <div class="card" style="margin-top:14px"><b>${L('יש לכם כבר גיבוי?', 'Уже есть резервная копия?')}</b><p class="muted small" style="margin:4px 0 8px">${L('אפשר לשחזר מקובץ שנשמר במכשיר, בדרייב או במייל.', 'Можно восстановить из файла с устройства, Drive или почты.')}</p><label class="btn">${L('שחזור מקובץ', 'Восстановить из файла')}<input type="file" accept=".json,application/json" class="sr" data-change="restore-file"></label></div>`,
        L('בואו נתחיל', 'Начнём'));
    },
    family() {
      // Pick numbers first; names and birth years are optional and tucked away.
      const kids = App.kids(), parents = App.S.members.filter(m => m.role === 'parent');
      const pn = parents.length === 1 ? 1 : 2;
      return stepFrame(1, L('מי בבית?', 'Кто в семье?'), L('מספיק לבחור כמה. שמות ושנות לידה אפשר להוסיף, וזה לא חובה.', 'Достаточно выбрать количество. Имена и годы рождения можно добавить по желанию.'),
        `<h3 id="par-h">${L('הורים בבית', 'Родители')}</h3>
         <div class="chips" role="group" aria-labelledby="par-h" id="par-n" data-n="${pn}"><button type="button" class="chip" data-act="par-n" data-n="2" aria-pressed="${pn === 2}">${L('שני הורים', 'Двое родителей')}</button><button type="button" class="chip" data-act="par-n" data-n="1" aria-pressed="${pn === 1}">${L('הורה אחד', 'Один родитель')}</button></div>
         <details class="grp"><summary>${L('שמות ההורים', 'Имена родителей')}<span class="muted small">${L('לא חובה', 'не обязательно')}</span></summary>
           <label class="f" for="pf1">${L('שם ההורה הראשון', 'Имя первого родителя')}</label><input class="t" id="pf1" name="p1" value="${esc((parents[0] || {}).name || '')}" autocomplete="off">
           <div id="pf2-box"${pn === 1 ? ' hidden' : ''}><label class="f" for="pf2">${L('שם ההורה השני', 'Имя второго родителя')}</label><input class="t" id="pf2" name="p2" value="${esc((parents[1] || {}).name || '')}" autocomplete="off"></div>
         </details>
         <h3 id="kid-h">${L('כמה ילדים גרים בבית?', 'Сколько детей живёт дома?')}</h3>
         <div class="kid-count"><button type="button" class="icon-btn big" data-act="kid-n" data-d="-1" aria-label="${L('ילד אחד פחות', 'На одного меньше')}">−</button><input class="t" id="kid-n" inputmode="numeric" pattern="[0-9]*" maxlength="2" value="${kids.length}" aria-labelledby="kid-h" data-change="kid-n"><button type="button" class="icon-btn big" data-act="kid-n" data-d="1" aria-label="${L('עוד ילד', 'Ещё один')}">+</button></div>
         <div id="kid-rows">${kids.map((k, i) => kidRow(k, i)).join('')}</div>`);
    },
    income() {
      return stepFrame(2, L('כמה נכנס בחודש?', 'Сколько приходит в месяц?'), L('סכום נטו, כמו שנכנס לחשבון. הכנסה שלא חוזרת כל חודש נרשמת בהכנסות השנתיות למטה.', 'Сумма нетто. Нерегулярный доход вносится в годовые ниже.'),
        lines(['salary-h', 'salary-w', 'kollel', 'child-allow', 'income-supp', 'rent-aid', 'parents-in', 'grants']) +
        `<details class="grp"><summary>${L('הכנסות שנתיות', 'Годовые доходы')}<span class="muted small">${L('משכורת 13, החזר מס, תמיכות לחג', '13-я зарплата, возврат налога')}</span></summary>${lines(['bonus13', 'tax-back', 'neg-tax', 'yad-avraham', 'holiday-aid', 'food-baskets', 'bein-income'])}</details>`);
    },
    housing() {
      return stepFrame(3, L('דיור וחשבונות', 'Жильё и счета'), L('חשבון שמגיע כל חודשיים: מחלקים ל-2.', 'Счёт раз в два месяца: делите на 2.'),
        lines(['rent', 'arnona', 'vaad', 'electric', 'water', 'gas', 'phone-mobile', 'internet', 'kupat-cholim', 'insurance', 'bituach-leumi', 'generator', 'car-lease']));
    },
    kids() {
      const kids = App.kids();
      if (!kids.length) return stepFrame(4, L('הוצאות הילדים', 'Расходы на детей'), L('לא נרשמו ילדים. אפשר לחזור ולהוסיף, או לרשום הכל יחד.', 'Дети не указаны. Можно вернуться или внести всё вместе.'), lines(['tuition', 'gan', 'babysit', 'chugim', 'kids-bus']));
      return stepFrame(4, L('הוצאות לכל ילד', 'Расходы на каждого ребёнка'), L('רק מה שרלוונטי לכל ילד. השאר ריק.', 'Только то, что относится к каждому. Остальное пусто.'),
        kids.map(k => `<details class="grp"${kids.length <= 2 ? ' open' : ''}><summary>${esc(k.name || L('ילד', 'Ребёнок'))}<span class="muted small num">${App.fmt(App.S.plan.filter(p => p.member === k.id).reduce((s, p) => s + p.amount, 0))}</span></summary>${lines(['tuition', 'gan', 'babysit', 'chugim', 'tutor', 'kids-bus', 'pocket', 'dormitory'], k.id)}</details>`).join(''));
    },
    daily() {
      const ppl = Math.max(1, App.S.members.length);
      return stepFrame(5, L('אוכל והוצאות שוטפות', 'Еда и текущие расходы'), L('בבית של', 'В семье из') + ' ' + ppl + ' ' + L('נפשות. מזון: אפשר לרשום לשבוע, והחשבון יכפיל ב-4.3.', 'человек. Еду можно указать за неделю, умножим на 4,3.'),
        `<div class="card" style="padding:12px">${App.amountField('weekly-food', Math.round(((App.planLine('groceries') || {}).amount || 0) / 4.3), { label: L('קניות מזון לשבוע', 'Продукты за неделю'), compact: true })}</div>` +
        lines(['shabbat', 'produce', 'meat-fish', 'eat-out', 'health', 'travel-misc', 'fuel', 'clothes-m', 'haircut', 'tzedaka', 'mikve', 'misc']) +
        `<div class="card" style="padding:12px;margin-top:10px"><div class="between"><span><b>${L('מעשר', 'Маасер')}</b><br><span class="muted small">${L('כבוי. אם תדליקו, הוא יופיע רק בדוחות, בלי תזכורות.', 'Выключен. Если включить, будет только в отчётах, без напоминаний.')}</span></span><button type="button" class="chip" data-act="toggle-maaser" aria-pressed="${!!App.S.settings.maaserOn}">${App.S.settings.maaserOn ? L('פועל', 'Вкл.') : L('כבוי', 'Выкл.')}</button></div></div>`);
    },
    debts() {
      const has = App.S._hasDebts === undefined ? (App.S.debts.length ? true : null) : App.S._hasDebts;
      return stepFrame(6, L('חובות והלוואות', 'Долги и займы'), L('גמ״חים, הלוואות, צ׳קים דחויים ותשלומים באשראי.', 'Гмахи, займы, отложенные чеки, рассрочки.'),
        `<div class="chips"><button type="button" class="chip" data-act="has-debts" data-v="1" aria-pressed="${has === true}">${L('יש לנו', 'Есть')}</button><button type="button" class="chip" data-act="has-debts" data-v="0" aria-pressed="${has === false}">${L('אין לנו', 'Нет')}</button></div>
         ${has ? `<div id="debt-rows">${(App.S.debts.length ? App.S.debts : [newDebt()]).map(d => debtRow(d)).join('')}</div><button type="button" class="btn" data-act="debt-row-add">+ ${L('עוד חוב', 'Ещё долг')}</button>` : ''}`);
    },
    yearly() {
      const groups = ['tishrei', 'chanuka', 'tubishvat', 'purim', 'pesach', 'lag', 'summer', 'year-fixed', 'year-var', 'simcha'];
      return stepFrame(7, L('חגים, שמחות והוצאות שנתיות', 'Праздники, торжества и годовые'), L('רק התוספת מעבר לחודש רגיל. החשבון מחלק ל-12 ומפריש כל חודש לקופה השנתית.', 'Только сверх обычного месяца. Сумма делится на 12 и откладывается в годовой фонд.'),
        groups.map(g => { const cs = K.inGroup(g); const tot = App.S.plan.filter(p => cs.some(c => c.id === p.cat)).reduce((s, p) => s + p.amount, 0);
          return `<details class="grp"${g === 'purim' ? ' open' : ''}><summary>${esc(App.groupName(g))}<span class="muted small num">${tot ? App.fmt(tot) : ''}</span></summary>${lines(cs.map(c => c.id))}</details>`; }).join(''));
    },
    save() {
      const st = App.S.settings.storage, t = E.planTotals(App.S);
      const opt = (v, title, text) => `<button type="button" class="option" data-act="pick-storage" data-v="${v}" aria-pressed="${st === v}"><span><b>${title}</b><span class="muted small">${text}</span></span></button>`;
      return stepFrame(8, L('איפה לשמור?', 'Где хранить?'), L('האפליקציה תמיד עובדת גם בלי אינטרנט. הבחירה קובעת לאן נשמר העותק.', 'Приложение всегда работает без интернета. Выбор определяет, куда идёт копия.'),
        `<div class="list" style="gap:10px">${opt('device', L('רק במכשיר', 'Только на устройстве'), L('שום דבר לא יוצא מהטלפון. גיבוי יומי אוטומטי בתוך המכשיר.', 'Ничего не покидает телефон. Ежедневная копия внутри устройства.'))}
         ${opt('drive', L('גוגל דרייב', 'Google Drive'), window.IO.Drive.ready() ? L('עותק נשמר בדרייב שלכם בלחיצה.', 'Копия сохраняется в вашем Drive.') : L('שומרים קובץ לדרייב דרך תפריט השיתוף של הטלפון, עם תזכורת שבועית.', 'Файл сохраняется в Drive через меню «Поделиться», с напоминанием раз в неделю.'))}
         ${opt('email', L('במייל', 'По почте'), L('שולחים לעצמכם קובץ גיבוי במייל, עם תזכורת שבועית.', 'Отправляете себе копию по почте, с напоминанием раз в неделю.'))}</div>
         ${st === 'email' ? `<label class="f" for="st-email">${L('כתובת המייל שלכם', 'Ваш адрес почты')}</label><input class="t" id="st-email" type="email" dir="ltr" value="${esc(App.S.settings.email || '')}" autocomplete="email">` : ''}
         <div class="card" style="margin-top:12px"><h2>${L('הסיכום שלכם', 'Ваш итог')}</h2>
          <div class="between"><span>${L('הכנסות בחודש', 'Доходы в месяц')}</span><b class="num">${App.fmt(t.incM)}</b></div>
          <div class="between"><span>${L('הוצאות בחודש', 'Расходы в месяц')}</span><b class="num">${App.fmt(t.expM)}</b></div>
          <div class="between"><span>${L('החזרי חובות', 'Возврат долгов')}</span><b class="num">${App.fmt(t.debtM)}</b></div>
          <div class="between"><span>${L('הפרשה חודשית לקופה השנתית', 'Ежемесячно в годовой фонд')}</span><b class="num">${App.fmt(Math.round((t.expY - t.incY) / 12))}</b></div>
          <div class="between" style="border-top:1px solid var(--line);padding-top:8px;margin-top:6px"><span><b>${t.weighted < 0 ? L('חסר בכל חודש', 'Не хватает в месяц') : L('נשאר בכל חודש', 'Остаётся в месяц')}</b></span><b class="num big ${t.weighted < 0 ? 'bad' : 'good'}">${App.fmt(t.weighted)}</b></div>
          ${t.weighted < 0 ? `<p class="bad small" style="margin:8px 0 0">${L('התכנון בגירעון. אפשר לסיים ולתקן את הסעיפים במסך התכנון.', 'План в дефиците. Можно завершить и поправить статьи в «План».')}</p>` : ''}</div>`,
        L('סיום', 'Готово'));
    }
  };
  function kidRow(k, i) {
    return `<details class="grp kid-row" data-id="${esc(k.id)}"><summary><span>${L('ילד', 'Ребёнок')} ${i + 1}<span class="muted small kid-sum">${k.name ? ' · ' + esc(k.name) : ''}${k.born ? ' · ' + esc(k.born) : ''}</span></span><span class="muted small">${L('פרטים', 'Детали')}</span></summary><div class="row" style="margin:6px 0 10px"><div style="flex:2"><label class="f" for="kn-${i}">${L('שם', 'Имя')}</label><input class="t" id="kn-${i}" name="kn" value="${esc(k.name || '')}" autocomplete="off"></div><div style="flex:1"><label class="f" for="kb-${i}">${L('שנת לידה', 'Год рождения')}</label><input class="t" id="kb-${i}" name="kb" inputmode="numeric" maxlength="4" value="${esc(k.born || '')}"></div></div></details>`;
  }
  function newDebt() { return { id: App.uid(), name: '', type: 'gemach', original: 0, balance: 0, monthly: 0, left: 0, urgency: 3, note: '' }; }
  App.newDebt = newDebt;
  const DEBT_TYPES = () => [['gemach', L('גמ״ח', 'Гмах')], ['bank', L('הלוואת בנק', 'Банковский заём')], ['card', L('תשלומים באשראי', 'Рассрочка по карте')], ['checks', L('צ׳קים דחויים', 'Отложенные чеки')], ['arrears', L('פיגור בתשלום', 'Задолженность по счёту')], ['shop', L('הקפה בחנות', 'В долг в магазине')], ['other', L('אחר', 'Другое')]];
  App.DEBT_TYPES = DEBT_TYPES;
  function debtRow(d) {
    const id = d.id;
    return `<div class="card debt-row" data-id="${esc(id)}" style="padding:12px;margin-bottom:10px">
      <div class="row"><div style="flex:2"><label class="f" for="dn-${id}">${L('שם (למשל גמ״ח של הקהילה)', 'Название')}</label><input class="t" id="dn-${id}" name="dname" value="${esc(d.name)}"></div>
      <div style="flex:1"><label class="f" for="dt-${id}">${L('סוג', 'Тип')}</label><select class="t" id="dt-${id}" name="dtype">${DEBT_TYPES().map(([v, t]) => `<option value="${v}"${d.type === v ? ' selected' : ''}>${t}</option>`).join('')}</select></div></div>
      ${App.amountField('dm:' + id, d.monthly, { label: L('החזר בכל חודש', 'Платёж в месяц'), compact: true, max: 3000 })}
      <div class="row"><div style="flex:1"><label class="f" for="dl-${id}">${L('תשלומים שנשארו', 'Осталось платежей')}</label><input class="t" id="dl-${id}" name="dleft" inputmode="numeric" value="${d.left || ''}"></div>
      <div style="flex:1">${App.amountField('db:' + id, d.balance, { label: L('יתרת החוב', 'Остаток долга'), compact: true, slider: false })}</div></div></div>`;
  }
  App.debtRow = debtRow;

  App.renderSetup = function () {
    const host = document.getElementById('setup');
    if (App.S.setupDone) { host.hidden = true; host.innerHTML = ''; return; }
    host.hidden = false;
    const step = STEPS[App.S.setupStep] || 'welcome';
    host.innerHTML = S_[step]();
    const h = host.querySelector('#setup-t'); if (h) h.focus({ preventScroll: true });
    host.scrollTop = 0;
  };
  // Read the current step's fields into the state. Returns false if something must be fixed.
  function collect() {
    const host = document.getElementById('setup'), step = STEPS[App.S.setupStep];
    let bad = false;
    host.querySelectorAll('[data-amt]').forEach(box => {
      const name = box.dataset.amt, p = App.readAmount(host, name);
      if (!p.ok || p.negative) { bad = true; amtSync(box, false); return; }
      if (name.startsWith('p:')) { const [, cat, mem] = name.split(':'); App.setPlan(cat, mem || null, p.agorot); }
      if (name === 'weekly-food') App.setPlan('groceries', null, Math.round(p.agorot * 4.3));
    });
    if (step === 'family') {
      const pn = parseInt(host.querySelector('#par-n').dataset.n, 10) === 1 ? 1 : 2;
      const pv = ['p1', 'p2'].map(n => host.querySelector(`[name=${n}]`).value.trim()).slice(0, pn);
      const parents = App.S.members.filter(m => m.role === 'parent');
      const newParents = pv.map((v, i) => parents[i] ? Object.assign(parents[i], { name: v }) : { id: App.uid(), name: v, role: 'parent', born: null });
      App.S.members = App.S.members.filter(m => m.role !== 'parent').concat(newParents);
      const rows = [...host.querySelectorAll('.kid-row')], kids = [];
      rows.forEach(r => { const id = r.dataset.id, name = r.querySelector('[name=kn]').value.trim(), born = parseInt(r.querySelector('[name=kb]').value, 10) || null; kids.push({ id, name, role: 'child', born }); });
      const keepIds = new Set(kids.map(k => k.id));
      App.S.members = App.S.members.filter(m => m.role !== 'child').concat(kids);
      App.S.plan = App.S.plan.filter(p => !p.member || App.S.members.some(m => m.id === p.member));
      void keepIds;
    }
    if (step === 'debts' && App.S._hasDebts) {
      const list = [];
      host.querySelectorAll('.debt-row').forEach(r => {
        const id = r.dataset.id, mo = App.readAmount(r, 'dm:' + id), ba = App.readAmount(r, 'db:' + id);
        const d = { id, name: r.querySelector('[name=dname]').value.trim(), type: r.querySelector('[name=dtype]').value, monthly: mo.ok ? mo.agorot : 0, balance: ba.ok ? ba.agorot : 0, left: parseInt(r.querySelector('[name=dleft]').value, 10) || 0, urgency: 3, original: 0, note: '' };
        if (d.name || d.monthly || d.balance) list.push(d);
      });
      App.S.debts = list;
    }
    if (step === 'debts' && App.S._hasDebts === false) App.S.debts = [];
    if (step === 'save') { const em = host.querySelector('#st-email'); if (em) App.S.settings.email = em.value.trim(); }
    return !bad;
  }
  App.ACT['setup-next'] = () => {
    if (!collect()) { const e = document.querySelector('#setup .err:not(:empty)'); if (e) e.scrollIntoView({ block: 'center' }); return; }
    if (App.S.setupStep >= STEPS.length - 1) { App.S.setupDone = true; delete App.S._hasDebts; App.save(true); App.renderSetup(); App.go('home'); App.toast(L('התקציב מוכן', 'Бюджет готов')); return; }
    App.S.setupStep++; App.save(); App.renderSetup();
  };
  App.ACT['setup-skip'] = () => { App.S.setupStep++; App.save(); App.renderSetup(); };
  App.ACT['setup-back'] = () => { collect(); App.S.setupStep = Math.max(0, App.S.setupStep - 1); App.save(); App.renderSetup(); };
  App.ACT['set-lang'] = b => { App.S.lang = b.dataset.l; App.applyLang(); App.renderNav(); App.save(); if (!App.S.setupDone) App.renderSetup(); else App.route(); };
  // Kids: the number is the main input; rows are added or taken off at the end.
  function setKidCount(n) {
    n = Math.max(0, Math.min(20, n | 0));
    const box = document.getElementById('kid-rows'), inp = document.getElementById('kid-n');
    if (!box) return;
    while (box.children.length < n) box.insertAdjacentHTML('beforeend', kidRow({ id: App.uid(), name: '', born: '' }, box.children.length));
    while (box.children.length > n) box.lastElementChild.remove();
    if (inp && String(inp.value) !== String(n)) inp.value = n;
  }
  App.ACT['kid-n'] = b => { const inp = document.getElementById('kid-n'); setKidCount((parseInt(inp.value, 10) || 0) + parseInt(b.dataset.d, 10)); };
  App.ACT['par-n'] = b => { const g = b.parentElement; g.dataset.n = b.dataset.n; g.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c === b)); const p2 = document.getElementById('pf2-box'); if (p2) p2.hidden = b.dataset.n === '1'; };
  App.CHANGE['kid-n'] = el => setKidCount(parseInt(el.value, 10) || 0);
  App.ACT['has-debts'] = b => { collect(); App.S._hasDebts = b.dataset.v === '1'; App.renderSetup(); };
  App.ACT['debt-row-add'] = () => { document.getElementById('debt-rows').insertAdjacentHTML('beforeend', debtRow(newDebt())); };
  App.ACT['toggle-maaser'] = b => { App.S.settings.maaserOn = !App.S.settings.maaserOn; b.setAttribute('aria-pressed', App.S.settings.maaserOn); b.textContent = App.S.settings.maaserOn ? L('פועל', 'Вкл.') : L('כבוי', 'Выкл.'); App.save(); };
  App.ACT['pick-storage'] = b => { collect(); App.S.settings.storage = b.dataset.v; App.save(); App.renderSetup(); };
  App.ACT['open-setup'] = () => { App.S.setupDone = false; App.S.setupStep = +((App._setupAt) || 1); App.renderSetup(); };

  // ---------- boot ----------
  App.boot = async function () {
    const r = await window.Store.load();
    App.S = r.state; App.loadProblem = r.problem;
    App.applyLang(); App.renderNav(); App.renderSetup(); App.route();
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  };
})();
