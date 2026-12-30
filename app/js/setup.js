(function () {
  const C = () => window.SETUP_ESTIMATES;

  function peopleOf(answers) {
    if (answers && answers.kids != null && answers.kids !== '') return kidsOf(answers) + 2;
    if (answers && answers.family && C().people[answers.family]) return C().people[answers.family];
    return 4;
  }

  function kidsOf(answers) {
    if (answers.kids == null || answers.kids === '') return Math.max(0, peopleOf(answers) - 2);
    return C().kids[answers.kids] || 0;
  }

  function incomeAmount(answers, who) {
    const exact = answers.exact && answers.exact[who];
    if (exact > 0) return Math.round(Number(exact));
    const band = answers.income && answers.income[who];
    return C().incomeMid[band] || 0;
  }

  function housingAmount(answers) {
    if (answers.housing === 'own' || answers.housing === 'parents') return 0;
    if (answers.housingExact > 0) return Math.round(Number(answers.housingExact));
    return C().housingMid[answers.housingBand] || 0;
  }

  function earners(answers) {
    const who = answers.earners || 'husband';
    if (who === 'both') return ['husband', 'wife'];
    if (who === 'wife') return ['wife'];
    if (who === 'kollel') return ['kollel'];
    if (who === 'stipend') return ['stipend'];
    return ['husband'];
  }

  function expenseAmount(key, answers) {
    const people = peopleOf(answers);
    const kids = kidsOf(answers);
    const item = C().items[key];
    if (!item) return 0;
    if (key === 'tuition') return kids ? item.perKid * kids : 0;
    if (key === 'gan') return kids ? item.amount : 0;
    if (key === 'cellular') return item.perAdult * Math.min(2, people);
    if (key === 'health') return item.perPerson * people;
    if (key === 'arnona' || key === 'electricity' || key === 'water') return item.base + item.perPerson * people;
    if (key === 'food') return Math.round(people * C().foodPerPersonWeek * 4.3);
    if (key === 'maaser') {
      const income = earners(answers).reduce((sum, who) => sum + incomeAmount(answers, who), 0);
      return Math.round(income * 0.1);
    }
    return item.amount || 0;
  }

  const EXPENSE_KEYS = ['tuition', 'gan', 'arnona', 'electricity', 'water', 'gas', 'cellular', 'health', 'transport', 'maaser', 'gemach', 'food'];

  function defaultToggles(answers) {
    const kids = kidsOf(answers);
    const on = {};
    EXPENSE_KEYS.forEach((key) => {
      if (key === 'tuition' || key === 'gan') on[key] = kids > 0;
      else if (key === 'gemach') on[key] = answers && answers.debts === 'yes';
      else on[key] = true;
    });
    return on;
  }

  function yearlyAmount(key, answers) {
    const row = C().yearly[key];
    if (!row) return 0;
    return Math.round(row.base + row.perPerson * peopleOf(answers));
  }

  function accuracy(setup) {
    const answers = (setup && setup.answers) || {};
    const confirmed = (setup && setup.confirmed) || {};
    const checks = ['family', 'kids', 'housing', 'earners'];
    earners(answers).forEach((who) => checks.push('income:' + who));
    if (answers.housing === 'rent' || answers.housing === 'mortgage') checks.push('housingAmount');
    EXPENSE_KEYS.forEach((key) => checks.push('exp:' + key));
    Object.keys(C().yearly).forEach((key) => checks.push('year:' + key));
    checks.push('debts');
    let score = 0;
    checks.forEach((key) => {
      if (confirmed[key]) score += 1;
      else if (key === 'family' && answers.family) score += 0.7;
      else if (key === 'kids' && answers.kids != null && answers.kids !== '') score += 0.7;
      else if (key === 'housing' && answers.housing) score += 0.7;
      else if (key === 'earners' && answers.earners) score += 0.7;
      else if (key.indexOf('income:') === 0 && answers.income && answers.income[key.slice(7)]) score += 0.65;
      else if (key === 'housingAmount' && (answers.housingBand || answers.housingExact)) score += 0.65;
      else if (key.indexOf('exp:') === 0 && answers.toggles) score += 0.55;
      else if (key.indexOf('year:') === 0 && answers.yearly && answers.yearly[key.slice(5)] != null) score += 0.55;
      else if (key === 'debts' && answers.debts) score += 0.7;
    });
    return Math.max(0, Math.min(100, Math.round((score / checks.length) * 100)));
  }

  function nextQuestion(setup, today) {
    if (!setup || !setup.generated) return null;
    if (setup.lastQuestionOn === today && setup.questionDoneOn === today) return null;
    const confirmed = setup.confirmed || {};
    const order = [];
    const housingKnown = !!(setup.answers.housingBand || setup.answers.housingExact);
    if ((setup.answers.housing === 'rent' || setup.answers.housing === 'mortgage') && !confirmed.housingAmount && !housingKnown) order.push('housingAmount');
    earners(setup.answers || {}).forEach((who) => {
      if (!confirmed['income:' + who]) order.push('income:' + who);
    });
    EXPENSE_KEYS.forEach((key) => {
      if (setup.answers.toggles && setup.answers.toggles[key] === false) return;
      if (!confirmed['exp:' + key]) order.push('exp:' + key);
    });
    return order[0] || null;
  }

  function buildBudget(answers, today) {
    const now = new Date().toISOString();
    const toggles = answers.toggles || defaultToggles(answers);
    const plans = {};
    const recurring = [];
    const holidays = [];
    const sources = [];
    earners(answers).forEach((who) => {
      const amount = incomeAmount(answers, who);
      if (!amount) return;
      const categoryId = C().incomeCategories[who] || C().incomeCategories.husband;
      plans[categoryId] = { amount, frequency: 'monthly', estimate: !(answers.exact && answers.exact[who]), updatedAt: now };
      sources.push({ key: 'income:' + who, amount, source: 'Income uses the midpoint of the chosen range, unless an exact amount was entered.' });
    });
    const housing = housingAmount(answers);
    if (housing > 0) {
      const categoryId = C().items.housing.categoryId;
      plans[categoryId] = { amount: housing, frequency: 'monthly', estimate: !(answers.housingExact > 0), updatedAt: now };
      recurring.push({ id: 'setup-rec-housing', categoryId, amount: housing, day: 1, note: '', updatedAt: now });
      sources.push({ key: 'housingAmount', amount: housing, source: C().items.housing.source });
    }
    EXPENSE_KEYS.forEach((key) => {
      if (toggles[key] === false) return;
      const amount = expenseAmount(key, answers);
      if (!amount) return;
      const categoryId = C().items[key].categoryId;
      plans[categoryId] = { amount, frequency: 'monthly', estimate: true, updatedAt: now };
      if (key !== 'food') recurring.push({ id: 'setup-rec-' + key, categoryId, amount, day: 2, note: '', updatedAt: now });
      sources.push({ key: 'exp:' + key, amount, source: key === 'food' ? C().foodSource : C().items[key].source });
    });
    const yearlyOn = answers.yearly || {};
    Object.keys(C().yearly).forEach((key) => {
      if (yearlyOn[key] === false) return;
      if (answers.yearlyChosen && !yearlyOn[key]) return;
      const row = C().yearly[key];
      const amount = yearlyAmount(key, answers);
      if (!amount) return;
      plans[row.categoryId] = { amount, frequency: 'yearly', estimate: true, updatedAt: now };
      if (row.holidayId) holidays.push({ id: row.holidayId, categoryId: row.categoryId, planned: amount, updatedAt: now });
      sources.push({ key: 'year:' + key, amount, source: row.source });
    });
    return { entries: [], plans, recurring, holidays, sources, toggles, today };
  }

  window.BudgetSetup = {
    peopleOf,
    kidsOf,
    incomeAmount,
    housingAmount,
    earners,
    expenseAmount,
    defaultToggles,
    yearlyAmount,
    accuracy,
    nextQuestion,
    buildBudget,
    EXPENSE_KEYS,
  };
})();
