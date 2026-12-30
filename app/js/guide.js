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
    const recorded = new Set();
    window.BudgetStore.entriesForMonth(state, ym).forEach((e) => {
      if (e.recurringId) recorded.add(e.recurringId);
      recorded.add(e.categoryId);
    });
    return live(state.recurring).reduce((sum, row) => {
      if (recorded.has(row.id) || recorded.has(row.categoryId)) return sum;
      return sum + Number(row.amount || 0);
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
    const left = planned - spent;
    const unpaid = unpaidFixed(state, ym);
    const days = daysLeft(today);
    const todayAmount = Math.round((left - unpaid) / days);
    return { planned, spent, left, unpaid, days, today: todayAmount };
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

  function upcoming(state, today, answers) {
    const now = today || new Date().toISOString().slice(0, 10);
    const fund = yearlyFund(state, now.slice(0, 4));
    return (window.SETUP_ESTIMATES.calendar || [])
      .filter((row) => row.date >= now)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 3)
      .map((row) => {
        const yearly = window.SETUP_ESTIMATES.yearly[row.key];
        const holiday = row.holidayId && (state.holidays || []).find((h) => h.id === row.holidayId);
        const plan = yearly && state.plans && state.plans[yearly.categoryId];
        const amount = Number((holiday && holiday.planned) || (plan && plan.amount) || (yearly ? window.BudgetSetup.yearlyAmount(row.key, answers || {}) : 0));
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

  window.BudgetGuide = { safeToSpend, yearlyFund, upcoming, snapshot, debtPlan, foodPerPerson, paySplit, actualSplit, planAmount };
})();
