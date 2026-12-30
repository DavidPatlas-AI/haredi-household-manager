(function () {
  function live(rows) {
    return (rows || []).filter((row) => row && !row.deleted);
  }

  function planAmount(state, freq) {
    return Object.keys(state.plans || {}).reduce((sum, id) => {
      const plan = state.plans[id];
      if (!plan || plan.deleted || !plan.amount) return sum;
      const cat = window.catById && window.catById(id);
      if (cat && cat.type === 'income') return sum;
      const planFreq = plan.frequency === 'yearly' ? 'yearly' : 'monthly';
      if (freq && planFreq !== freq) return sum;
      return sum + Number(plan.amount || 0);
    }, 0);
  }

  function monthSpend(state, ym) {
    return window.BudgetStore.entriesForMonth(state, ym)
      .filter((e) => e.type === 'expense' && !(window.isTransferCategory && window.isTransferCategory(e.categoryId)))
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
  }

  function unpaidFixed(state, ym) {
    const entries = window.BudgetStore.entriesForMonth(state, ym).filter((e) => e.type === 'expense');
    const claimed = new Set();
    return live(state.recurring).reduce((sum, row) => {
      let paid = 0;
      entries.forEach((entry) => {
        if (claimed.has(entry.id)) return;
        const linked = entry.recurringId && entry.recurringId === row.id;
        const sameCategory = !entry.recurringId && entry.categoryId === row.categoryId;
        if (!linked && !sameCategory) return;
        claimed.add(entry.id);
        paid += Number(entry.amount || 0);
      });
      return sum + Math.max(0, Number(row.amount || 0) - paid);
    }, 0);
  }

  function monthIncome(state, ym) {
    return window.BudgetStore.entriesForMonth(state, ym)
      .filter((e) => e.type === 'income')
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
  }

  function plannedIncome(state) {
    return Object.keys(state.plans || {}).reduce((sum, id) => {
      const plan = state.plans[id];
      if (!plan || plan.deleted || !plan.amount) return sum;
      const cat = window.catById && window.catById(id);
      if (!cat || cat.type !== 'income') return sum;
      return sum + Number(plan.amount || 0);
    }, 0);
  }

  function daysLeft(today) {
    const d = today ? new Date(today + 'T12:00:00') : new Date();
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    return Math.max(1, last - d.getDate() + 1);
  }

  function safeToSpend(state, ym, today) {
    const planned = planAmount(state, 'monthly');
    const spent = monthSpend(state, ym);
    const recordedIncome = monthIncome(state, ym);
    const incomeCap = Math.max(plannedIncome(state), recordedIncome);
    const spendCap = incomeCap > 0 ? Math.min(planned || incomeCap, incomeCap) : planned;
    const reserve = Number((state.funds && state.funds.yearlyMonthly) || 0) || Math.round(planAmount(state, 'yearly') / 12);
    const unpaid = unpaidFixed(state, ym);
    const left = spendCap - spent;
    const free = left - unpaid - reserve;
    const days = daysLeft(today);
    const over = free < 0;
    const todayAmount = over ? 0 : Math.round(free / days);
    return { planned, spent, left, unpaid, reserve, incomeCap, days, today: todayAmount, free, over };
  }

  function yearlyFund(state, year) {
    const planned = planAmount(state, 'yearly') + (state.holidays || []).reduce((sum, row) => {
      if (String(row.year) !== String(year) && String(row.year) !== String(Number(year) + 3760)) return sum;
      return sum;
    }, 0);
    const holidayPlanned = (window.HOLIDAY_PRESETS || []).reduce((sum, preset) => {
      const row = (state.holidays || []).find((h) => h.id === preset.id);
      return sum + Number((row && row.planned) || 0);
    }, 0);
    const yearlyPlanned = Math.max(planned, holidayPlanned);
    const spent = window.BudgetStore.entriesForYear(state, year)
      .filter((e) => e.type === 'expense' && window.catById && window.catById(e.categoryId) && window.catById(e.categoryId).frequency === 'yearly')
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const setAside = Number((state.funds && state.funds.yearlySetAside) || 0);
    return {
      planned: yearlyPlanned,
      spent,
      setAside,
      balance: setAside - spent,
      suggested: Math.round(yearlyPlanned / 12),
    };
  }

  function nextOccurrence(isoDate, today) {
    const monthDay = String(isoDate || '').slice(5);
    if (!/^\d{2}-\d{2}$/.test(monthDay)) return '';
    let year = Number(String(today || '').slice(0, 4));
    let candidate = year + '-' + monthDay;
    if (candidate < today) {
      year += 1;
      candidate = year + '-' + monthDay;
    }
    if (monthDay === '02-29') {
      const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
      if (!leap) candidate = year + '-02-28';
    }
    return candidate;
  }

  const HEBREW_YEARLY = { kislev: true, tubishvat: true, pesach: true, lagbaomer: true, sukkot: true };
  const HEBREW_MONTHS = ['Tishri', 'Heshvan', 'Kislev', 'Tevet', 'Shevat', 'Adar', 'Adar I', 'Adar II', 'Nisan', 'Iyar', 'Sivan', 'Tamuz', 'Av', 'Elul'];
  let hebrewFormatter = null;
  const hebrewPartMemo = {};
  const hebrewNextMemo = {};

  function hebrewParts(iso) {
    const key = String(iso || '');
    if (hebrewPartMemo[key]) return hebrewPartMemo[key];
    try {
      if (!hebrewFormatter) {
        hebrewFormatter = new Intl.DateTimeFormat('en-u-ca-hebrew', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
          timeZone: 'UTC',
        });
      }
      const parts = hebrewFormatter.formatToParts(new Date(key + 'T12:00:00Z'));
      const pick = (type) => {
        const hit = parts.find((part) => part.type === type);
        return hit ? hit.value : '';
      };
      const month = pick('month');
      const parsed = {
        day: Number(pick('day')),
        month,
        year: Number(pick('year')),
        monthIndex: HEBREW_MONTHS.indexOf(month),
      };
      hebrewPartMemo[key] = parsed;
      return parsed;
    } catch (err) {
      return null;
    }
  }

  function shiftIso(iso, days) {
    const date = new Date(String(iso) + 'T12:00:00Z');
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }

  function hebrewMonthDay(parts) {
    if (!parts || parts.monthIndex < 0) return -1;
    return parts.monthIndex * 40 + parts.day;
  }

  function windowMayHold(startParts, endParts, target) {
    const targetDay = hebrewMonthDay(target);
    const startDay = hebrewMonthDay(startParts);
    const endDay = hebrewMonthDay(endParts);
    if (targetDay < 0 || startDay < 0 || endDay < 0) return true;
    if (startParts.year === endParts.year) return targetDay >= startDay && targetDay <= endDay;
    return targetDay >= startDay || targetDay <= endDay;
  }

  function scanHebrewDate(fromIso, toIso, target) {
    let iso = fromIso;
    while (iso <= toIso) {
      const parts = hebrewParts(iso);
      if (parts && parts.month === target.month && parts.day === target.day) return iso;
      iso = shiftIso(iso, 1);
    }
    return '';
  }

  function nextHebrewOccurrence(seedIso, today) {
    const memoKey = String(seedIso || '') + '|' + String(today || '');
    if (hebrewNextMemo[memoKey]) return hebrewNextMemo[memoKey];
    const target = hebrewParts(seedIso);
    if (!target || !target.month || !target.day) {
      const missing = nextOccurrence(seedIso, today);
      hebrewNextMemo[memoKey] = missing;
      return missing;
    }
    const todayParts = hebrewParts(today);
    if (todayParts && todayParts.month === target.month && todayParts.day === target.day) {
      hebrewNextMemo[memoKey] = today;
      return today;
    }
    let windowStart = today;
    for (let step = 0; step < 16; step += 1) {
      const windowEnd = shiftIso(windowStart, 32);
      if (windowMayHold(hebrewParts(windowStart), hebrewParts(windowEnd), target) || step === 15) {
        const found = scanHebrewDate(windowStart, windowEnd, target);
        if (found && found >= today) {
          hebrewNextMemo[memoKey] = found;
          return found;
        }
      }
      windowStart = shiftIso(windowEnd, 1);
    }
    const yearGuess = shiftIso(today, 354);
    const foundYear = scanHebrewDate(yearGuess, shiftIso(yearGuess, 40), target);
    const fallback = foundYear || nextOccurrence(seedIso, today);
    hebrewNextMemo[memoKey] = fallback;
    return fallback;
  }

  function nextYearlyDate(row, today) {
    if (row && HEBREW_YEARLY[row.key]) return nextHebrewOccurrence(row.date, today);
    return nextOccurrence(row && row.date, today);
  }

  function holidayRow(state, holidayId) {
    if (!holidayId) return null;
    const rows = (state.holidays || []).filter((row) => row && row.id === holidayId);
    if (!rows.length) return null;
    return rows.slice().sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0];
  }

  function yearlyChoice(state, key) {
    const yearly = window.SETUP_ESTIMATES.yearly[key];
    if (!yearly) return { on: true, amount: 0 };
    const answers = (state.setup && state.setup.answers) || {};
    if (answers.yearly && answers.yearly[key] === false) return { on: false, amount: 0 };
    const plan = state.plans && state.plans[yearly.categoryId];
    const holiday = holidayRow(state, yearly.holidayId);
    const planStamp = String((plan && plan.updatedAt) || '');
    const holidayStamp = String((holiday && holiday.updatedAt) || '');
    if (holiday && holidayStamp && holidayStamp >= planStamp) {
      const amount = Number(holiday.planned) || 0;
      if (amount > 0) return { on: true, amount };
      if (plan && plan.deleted) return { on: false, amount: 0 };
    }
    if (plan && (plan.deleted || !(Number(plan.amount) > 0))) return { on: false, amount: 0 };
    if (plan && Number(plan.amount) > 0) return { on: true, amount: Number(plan.amount) };
    if (holiday && Number(holiday.planned) > 0) return { on: true, amount: Number(holiday.planned) };
    if (answers.yearlyChosen && answers.yearly && answers.yearly[key] !== true) return { on: false, amount: 0 };
    const amount = window.BudgetSetup ? window.BudgetSetup.yearlyAmount(key, answers) : 0;
    return { on: amount > 0, amount };
  }

  function upcoming(state, today, answers) {
    const now = today || new Date().toISOString().slice(0, 10);
    const fund = yearlyFund(state, now.slice(0, 4));
    return (window.SETUP_ESTIMATES.calendar || [])
      .map((row) => Object.assign({}, row, { date: nextYearlyDate(row, now) }))
      .filter((row) => row.date >= now && yearlyChoice(state, row.key).on)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 3)
      .map((row) => {
        const amount = yearlyChoice(state, row.key).amount;
        const days = Math.round((new Date(row.date + 'T12:00:00') - new Date(now + 'T12:00:00')) / 86400000);
        return { key: row.key, date: row.date, he: row.he, ru: row.ru, amount, days, covered: fund.balance >= amount && amount > 0 };
      });
  }

  function snapshot(state, ym, year) {
    const m = window.BudgetStore.mesilaBalances(state, ym, year);
    const yearlyIncomeMonth = m.yearlyIncome / 12;
    const yearlyExpenseMonth = m.yearlyExpense / 12;
    const income = m.monthlyIncome + yearlyIncomeMonth;
    const expenses = m.monthlyExpenseAll + yearlyExpenseMonth;
    const findings = [];
    if (m.monthlyBalanceNoDebt < 0) findings.push('gap');
    if (m.debtTotal > 0 && m.monthlyIncome && m.debtMonthly / m.monthlyIncome > 0.2) findings.push('debtShare');
    if (m.netWorth < 0) findings.push('net');
    if (!findings.length) findings.push('steady');
    return {
      income,
      expenses,
      diffNoDebt: income - (m.monthlyExpenseNoDebt + yearlyExpenseMonth),
      diffDebt: income - expenses,
      debtMonthly: m.debtMonthly || m.monthlyDebt,
      debtTotal: m.debtTotal,
      netWorth: m.netWorth,
      findings: findings.slice(0, 3),
    };
  }

  function debtPlan(state, today) {
    const rows = live(state.debts).slice().sort((a, b) => Number(a.urgency) - Number(b.urgency) || Number(b.balance) - Number(a.balance));
    const start = today ? new Date(today + 'T12:00:00') : new Date();
    let last = null;
    const items = rows.map((debt) => {
      const months = debt.remainingPayments > 0
        ? debt.remainingPayments
        : (debt.monthly > 0 ? Math.ceil(debt.balance / debt.monthly) : 0);
      const when = new Date(start.getFullYear(), start.getMonth() + months, 1);
      const stamp = months ? `${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, '0')}` : '';
      if (stamp && (!last || stamp > last)) last = stamp;
      return { id: debt.id, name: debt.name, urgency: debt.urgency, months, payoff: stamp, balance: debt.balance };
    });
    return { items, debtFree: last };
  }

  function foodPerPerson(state, ym) {
    const people = window.BudgetSetup.peopleOf((state.setup && state.setup.answers) || {});
    const foodIds = new Set(['m-exp-e523f341', 'exp-food', 'exp-groceries']);
    const spent = window.BudgetStore.entriesForMonth(state, ym)
      .filter((e) => e.type === 'expense' && (foodIds.has(e.categoryId) || (window.catById && window.catById(e.categoryId) && /מזון|מכולת/.test(window.catById(e.categoryId).he || ''))))
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const weekly = people ? spent / people / 4.3 : 0;
    return { people, spent, weekly: Math.round(weekly) };
  }

  function paySplit(state, ym) {
    const out = { cash: 0, bank: 0, credit: 0, unset: 0 };
    window.BudgetStore.entriesForMonth(state, ym).forEach((e) => {
      if (e.type !== 'expense') return;
      const key = e.payMethod === 'cash' || e.payMethod === 'bank' || e.payMethod === 'credit' ? e.payMethod : 'unset';
      out[key] += Number(e.amount || 0);
    });
    return out;
  }

  function actualSplit(state, ym) {
    const groups = { food: 0, housing: 0, education: 0, other: 0 };
    let total = 0;
    window.BudgetStore.entriesForMonth(state, ym).forEach((e) => {
      if (e.type !== 'expense') return;
      const cat = window.catById && window.catById(e.categoryId);
      const he = (cat && cat.he) || '';
      let key = 'other';
      if (/מזון|מכולת|אוכל/.test(he) || e.categoryId === 'm-exp-e523f341') key = 'food';
      else if (/דיור|שכירות|משכנתא|ארנונה/.test(he) || e.categoryId === 'm-exp-44cb11f3') key = 'housing';
      else if (/לימוד|גן|חינוך|חדר/.test(he)) key = 'education';
      groups[key] += Number(e.amount || 0);
      total += Number(e.amount || 0);
    });
    const shares = {};
    Object.keys(groups).forEach((key) => {
      shares[key] = total ? Math.round((groups[key] / total) * 100) : 0;
    });
    return { groups, shares, total };
  }

  window.BudgetGuide = { safeToSpend, yearlyFund, upcoming, snapshot, debtPlan, foodPerPerson, paySplit, actualSplit, planAmount, yearlyChoice, nextYearlyDate };
})();
