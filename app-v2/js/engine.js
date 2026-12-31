/* All the sums, following Mesila's forms:
   - monthly budget and yearly budget are kept apart;
   - a yearly item is only the extra above a normal month, divided by 12 into a monthly set-aside;
   - balance is shown with and without debt repayments;
   - a deficit is a deficit: it is never shown as "fine". */
(function () {
  const C = () => window.Catalog;
  const sum = (a, f) => a.reduce((s, x) => s + (f ? f(x) : x), 0);
  const ym = d => String(d).slice(0, 7);
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

  function catOf(id) { return C().byId[id] || null; }
  function planTotals(s) {
    const t = { incM: 0, incY: 0, expM: 0, expY: 0, byGroup: {}, byMember: {} };
    s.plan.forEach(p => {
      const c = catOf(p.cat); if (!c || !(p.amount > 0)) return;
      if (c.type === 'inc') { if (c.freq === 'm') t.incM += p.amount; else t.incY += p.amount; }
      else {
        if (c.freq === 'm') t.expM += p.amount; else t.expY += p.amount;
        t.byGroup[c.group] = (t.byGroup[c.group] || 0) + (c.freq === 'm' ? p.amount : Math.round(p.amount / 12)); // monthly share, so yearly items don't look like monthly costs
        if (p.member) t.byMember[p.member] = (t.byMember[p.member] || 0) + (c.freq === 'm' ? p.amount : Math.round(p.amount / 12));
      }
    });
    if (!s.settings.maaserOn) { /* maaser counted only if the family planned it; nothing added */ }
    t.debtM = sum(s.debts, d => d.monthly > 0 && d.left !== 0 ? d.monthly : 0);
    t.fundM = Math.round(t.expY / 12);           // monthly set-aside for yearly costs
    t.yearIncM = Math.round(t.incY / 12);        // yearly income spread over the year
    t.balNoDebt = t.incM - t.expM;               // Mesila: monthly balance, without yearly, without debts
    t.balMonth = t.balNoDebt - t.debtM;          // with debt repayments
    t.weighted = t.balMonth + Math.round((t.incY - t.expY) / 12); // Mesila weighted monthly balance, with debts
    t.weightedNoDebt = t.balNoDebt + Math.round((t.incY - t.expY) / 12);
    t.yearTotal = t.balMonth * 12 + (t.incY - t.expY);
    t.hasPlan = s.plan.some(p => p.amount > 0) || s.debts.some(d => d.monthly > 0);
    return t;
  }

  function monthActual(s, month) {
    const r = { inc: 0, exp: 0, byCat: {}, byGroup: {}, byMember: {}, byPay: {}, byCls: {}, count: 0 };
    s.tx.forEach(t => {
      if (ym(t.date) !== month) return;
      r.count++;
      const sign = t.kind === 'refund' ? -1 : 1;
      if (t.kind === 'inc') { r.inc += t.amount; return; }
      const a = sign * t.amount, c = catOf(t.cat);
      r.exp += a;
      r.byCat[t.cat] = (r.byCat[t.cat] || 0) + a;
      if (c) r.byGroup[c.group] = (r.byGroup[c.group] || 0) + a;
      const m = t.member || '_home'; r.byMember[m] = (r.byMember[m] || 0) + a;
      if (t.pay) r.byPay[t.pay] = (r.byPay[t.pay] || 0) + a;
      if (t.cls) r.byCls[t.cls] = (r.byCls[t.cls] || 0) + a;
    });
    return r;
  }

  function fundBalance(s) { return sum(s.fund, f => f.amount); }

  // Status for the home screen. Never "fine" when the plan or the month is short.
  function status(s, month) {
    const p = planTotals(s), a = monthActual(s, month || ym(today()));
    const d = new Date(), last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(), daysLeft = last - d.getDate() + 1;
    let level = 'empty';
    if (p.hasPlan || a.count) {
      const plannedShort = p.hasPlan && p.weighted < 0;
      const actualShort = a.count > 0 && a.inc > 0 && a.exp > a.inc;
      level = plannedShort || actualShort ? 'deficit' : (p.hasPlan && p.weighted < p.incM * 0.03 ? 'tight' : 'ok');
    }
    const plannedLeft = p.incM - p.expM - p.debtM - p.fundM + p.yearIncM - a.exp + 0; // what the plan still allows this month
    const leftThisMonth = (p.hasPlan ? p.expM : a.inc) - a.exp; // what is left of this month's planned spending
    return { p, a, level, daysLeft, leftThisMonth, plannedLeft, perDay: leftThisMonth > 0 ? Math.floor(leftThisMonth / daysLeft) : 0 };
  }

  // Next yearly costs by Hebrew date, offline, through Intl's Hebrew calendar.
  function hebParts(date) {
    try {
      const f = new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric' });
      const o = {}; f.formatToParts(date).forEach(p => { o[p.type] = p.value; }); return o;
    } catch (e) { return null; }
  }
  function hebMonthLabel(date, lang) {
    try { return new Intl.DateTimeFormat(lang === 'ru' ? 'ru-u-ca-hebrew' : 'he-u-ca-hebrew', { month: 'long', year: 'numeric' }).format(date); }
    catch (e) { return ''; }
  }
  function nextHolidays(s, n) {
    const out = [], start = new Date(); start.setHours(12, 0, 0, 0);
    const want = C().HOLIDAYS.slice();
    for (let i = 0; i < 400 && want.length; i++) {
      const d = new Date(start.getTime() + i * 864e5), hp = hebParts(d); if (!hp) break;
      const month = hp.month.replace(/ II$/, '');
      for (let j = want.length - 1; j >= 0; j--) {
        const h = want[j];
        if (+hp.day === h.day && (month === h.month || (h.month === 'Adar' && hp.month === 'Adar II') || (h.month === 'Tamuz' && month === 'Tammuz'))) {
          if (h.month === 'Adar' && hp.month === 'Adar I') continue;
          const planned = sum(s.plan.filter(p => (catOf(p.cat) || {}).group === h.group), p => p.amount || 0);
          out.push({ group: h.group, date: d, days: i, planned });
          want.splice(j, 1);
        }
      }
    }
    out.sort((a, b) => a.days - b.days);
    // Fund covers costs in date order.
    let left = fundBalance(s);
    out.forEach(h => { h.covered = Math.max(0, Math.min(h.planned, left)); left -= h.covered; });
    return out.filter(h => h.planned > 0).slice(0, n || 3);
  }

  function lastMonths(n) {
    const out = [], d = new Date(); d.setDate(1);
    for (let i = n - 1; i >= 0; i--) { const x = new Date(d.getFullYear(), d.getMonth() - i, 1); out.push(x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0')); }
    return out;
  }

  // Twelve-month forecast of the yearly fund: monthly set-aside in, holidays out.
  function forecast(s) {
    const p = planTotals(s), hol = nextHolidays(s, 9), pts = [];
    let bal = fundBalance(s); const d = new Date();
    for (let i = 0; i < 12; i++) {
      bal += p.fundM;
      hol.forEach(h => { const m = (h.date.getFullYear() - d.getFullYear()) * 12 + h.date.getMonth() - d.getMonth(); if (m === i) bal -= h.planned; });
      pts.push(bal);
    }
    return pts;
  }

  function debtTotals(s) {
    return { balance: sum(s.debts, d => d.balance || 0), monthly: sum(s.debts, d => d.monthly || 0) };
  }
  function netWorth(s) {
    const a = sum(s.assets, x => x.value || 0) + sum(s.owed, x => x.amount || 0);
    return { assets: a, debts: debtTotals(s).balance, net: a - debtTotals(s).balance };
  }
  function foodPerPerson(s) {
    const people = Math.max(1, s.members.length);
    const food = sum(s.plan.filter(p => ['groceries', 'makolet', 'produce', 'meat-fish', 'shabbat'].includes(p.cat)), p => p.amount || 0);
    return { people, monthly: food, weekly: Math.round(food / 4.3), perPersonWeek: Math.round(food / 4.3 / people) };
  }

  window.Engine = { planTotals, monthActual, status, fundBalance, nextHolidays, lastMonths, forecast, debtTotals, netWorth, foodPerPerson, hebMonthLabel, today, ym, catOf, sum };
})();
