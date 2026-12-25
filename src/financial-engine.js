const num = value => Number.isFinite(Number(value)) ? Number(value) : 0;
const ym = value => String(value || "").slice(0, 7);
const monthKey = (date = new Date()) => date.toISOString().slice(0, 7);
const abs = value => Math.abs(num(value));
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const normalizeName = value => String(value || "").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").trim().toLowerCase().replace(/\\s+/g, " ");
const dateValue = value => new Date(`${String(value || "").slice(0, 10)}T12:00:00`).getTime();

function accountType(account) {
  return normalizeName(account?.kind || account?.type || "bank");
}
function isBrokerAccount(account) {
  return /broker|brokerage|trading|securities|investment|inversion|portfolio/.test(accountType(account));
}
function isActiveAccount(account) {
  return account?.is_active !== false && account?.isActive !== false;
}
function accountBalance(account) {
  return num(account?.current_balance ?? account?.balance ?? 0);
}
function isExcludedAsset(asset) {
  const group = normalizeName(asset?.group || asset?.category);
  const metadataGroup = normalizeName(asset?.metadata?.group);
  const legacyId = normalizeName(asset?.legacy_id || asset?.legacyId);
  const name = normalizeName(asset?.name);
  const id = normalizeName(asset?.id);
  return group === "autocreditos" || metadataGroup === "autocreditos"
    || legacyId.startsWith("autocredito-") || id.startsWith("autocredito-")
    || name.startsWith("autoprestamo");
}

function isOpeningBalance(transaction) {
  const type = String(transaction?.type || "").toLowerCase();
  const text = [transaction?.merchant,transaction?.description,transaction?.notes,transaction?.subcategory,transaction?.category,transaction?.category_name]
    .map(value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase())
    .join(" ");
  return ["opening_balance","initial_balance","opening-balance","saldo_inicial"].includes(type)
    || ["saldo inicial","balance inicial","saldo de apertura","balance de apertura","saldo de partida"].some(label => text.includes(label));
}

export function classifyTransactions(transactions = []) {
  return {
    expenses: transactions.filter(transaction => ["expense", "fee"].includes(transaction.type)),
    income: transactions.filter(transaction => ["income", "dividend"].includes(transaction.type) && !isOpeningBalance(transaction)),
    transfers: transactions.filter(transaction => ["transfer", "internal_transfer"].includes(transaction.type))
  };
}

export function monthlyTotals(transactions = [], month = monthKey()) {
  const groups = classifyTransactions(transactions);
  const expenses = groups.expenses.filter(transaction => ym(transaction.date) === month).reduce((sum, transaction) => sum + abs(transaction.amount), 0);
  const income = groups.income.filter(transaction => ym(transaction.date) === month).reduce((sum, transaction) => sum + abs(transaction.amount), 0);
  return { expenses, income, net: income - expenses };
}

export function balances(data = {}) {
  const accounts = (data.accounts || []).filter(isActiveAccount);
  const assets = data.assets || [];
  const liabilities = data.liabilities || data.debts || [];
  const liquid = accounts.filter(account => !isBrokerAccount(account)).reduce((sum, account) => sum + accountBalance(account), 0);
  const brokerBalances = accounts.filter(isBrokerAccount).reduce((sum, account) => sum + accountBalance(account), 0);
  const registeredAssets = assets.filter(asset => !isExcludedAsset(asset)).reduce((sum, asset) => sum + num(asset.current_value ?? asset.value), 0);
  const portfolioValue = (data.investments || []).reduce((sum, investment) => sum + num(investment.current_value), 0);
  const investedAssets = registeredAssets + brokerBalances + portfolioValue;
  const debt = liabilities.reduce((sum, liability) => sum + num(liability.outstanding_balance ?? liability.current_balance ?? liability.balance), 0);
  return { liquid, investedAssets, brokerBalances, registeredAssets, portfolioValue, debt, netWorth: liquid + investedAssets - debt };
}

export function historicalMonthlyExpenses(transactions = [], months = 3, referenceMonth = monthKey()) {
  const output = [];
  const [referenceYear, referenceMonthNumber] = String(referenceMonth).slice(0, 7).split("-").map(Number);
  const date = Number.isFinite(referenceYear) && Number.isFinite(referenceMonthNumber) && referenceMonthNumber >= 1 && referenceMonthNumber <= 12
    ? new Date(Date.UTC(referenceYear, referenceMonthNumber - 1, 1))
    : new Date();
  date.setDate(1);
  for (let index = 0; index < months; index += 1) {
    const key = monthKey(date);
    output.push({ month: key, ...monthlyTotals(transactions, key) });
    date.setMonth(date.getMonth() - 1);
  }
  return output;
}

export function averageCompletedMonthlyExpenses(transactions = [], months = 3, referenceMonth = monthKey()) {
  const completed = historicalMonthlyExpenses(transactions, months + 1, referenceMonth).slice(1);
  if (!completed.length) return { average: 0, months: 0, hasHistory: false, values: [] };
  const values = completed.map(item => item.expenses).filter(value => value > 0);
  return { average: values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0, months: values.length, hasHistory: values.length > 0, values };
}

export function recurringPayments(transactions = []) {
  const groups = new Map();
  for (const transaction of classifyTransactions(transactions).expenses) {
    const name = normalizeName(transaction.merchant || transaction.description || "Movimiento");
    const amount = abs(transaction.amount);
    if (!name || !amount || !transaction.date) continue;
    const list = groups.get(name) || [];
    list.push({ date: String(transaction.date).slice(0, 10), amount, original: transaction });
    groups.set(name, list);
  }
  return [...groups.values()].map(list => {
    list.sort((a, b) => dateValue(a.date) - dateValue(b.date));
    if (list.length < 2) return null;
    const gaps = [];
    for (let index = 1; index < list.length; index += 1) {
      const gap = (dateValue(list[index].date) - dateValue(list[index - 1].date)) / 86400000;
      if (gap > 0) gaps.push(gap);
    }
    if (!gaps.length) return null;
    const averageGap = gaps.reduce((sum, value) => sum + value, 0) / gaps.length;
    if (averageGap < 20 || averageGap > 40) return null;
    const averageAmount = list.reduce((sum, item) => sum + item.amount, 0) / list.length;
    const last = list.at(-1);
    const next = new Date(dateValue(last.date) + averageGap * 86400000);
    return { merchant: last.original.merchant || last.original.description || "Movimiento", category: last.original.category_name || last.original.category || "Otros", amount: averageAmount, avgGap: averageGap, next, occurrences: list.length };
  }).filter(Boolean).sort((a, b) => b.amount - a.amount);
}

export function anomalies(transactions = [], month = monthKey()) {
  const groups = new Map();
  for (const transaction of classifyTransactions(transactions).expenses) {
    const key = normalizeName(transaction.category_name || transaction.category || "Otros");
    const list = groups.get(key) || [];
    list.push({ date: transaction.date, amount: abs(transaction.amount), merchant: transaction.merchant || transaction.description || "Movimiento", category: transaction.category_name || transaction.category || "Otros" });
    groups.set(key, list);
  }
  const output = [];
  groups.forEach(list => {
    const history = list.filter(item => ym(item.date) !== month).map(item => item.amount);
    if (history.length < 3) return;
    const average = history.reduce((sum, value) => sum + value, 0) / history.length;
    list.filter(item => ym(item.date) === month && item.amount > Math.max(average * 2.2, average + 50)).forEach(item => output.push({ ...item, average }));
  });
  return output.sort((a, b) => b.amount - a.amount).slice(0, 10);
}

export function duplicates(transactions = []) {
  const seen = new Map();
  const output = [];
  for (const transaction of transactions) {
    const account = String(transaction.account_id ?? transaction.account_legacy_id ?? transaction.accountId ?? "");
    const key = [String(transaction.date || "").slice(0, 10), account, String(transaction.currency || "EUR").toUpperCase(), String(transaction.type || ""), Math.round(num(transaction.amount) * 100), normalizeName(transaction.merchant || transaction.description)].join("|");
    if (seen.has(key)) {
      const first = seen.get(key);
      if (!(first.id && transaction.id && first.id === transaction.id)) output.push({ first, duplicate: transaction });
    } else seen.set(key, transaction);
  }
  return output;
}

export function healthScore(data = {}, month = monthKey()) {
  const totals = monthlyTotals(data.transactions || [], month);
  const balance = balances(data);
  const profile = data.profile || {};
  const emergencyMonths = Math.max(1, num(profile.emergency ?? profile.emergency_months ?? 3));
  const historical = averageCompletedMonthlyExpenses(data.transactions || [], 3, month);
  const expenseBase = historical.hasHistory ? historical.average : totals.expenses;
  const hasExpenseHistory = historical.months >= 3;
  const reserveTarget = expenseBase > 0 ? expenseBase * emergencyMonths : 0;
  const liquidityMonths = expenseBase > 0 ? balance.liquid / expenseBase : 0;
  const debtRatio = balance.netWorth > 0 ? balance.debt / balance.netWorth : (balance.debt > 0 ? 1 : 0);
  const spendingRatio = totals.income > 0 ? totals.expenses / totals.income : (totals.expenses > 0 ? 1 : 0);
  const assets = (data.assets || []).filter(asset => !isExcludedAsset(asset));
  const assetGroup = asset => normalizeName(asset.group || asset.category || asset.type);
  const assetValue = asset => num(asset.current_value ?? asset.value);
  const groupValue = names => assets.filter(asset => names.some(name => assetGroup(asset).includes(name))).reduce((sum, asset) => sum + assetValue(asset), 0);
  const invested = groupValue(["inversion"]) + groupValue(["cripto", "crypto"]) + groupValue(["oro", "metal"]) + balance.brokerBalances + balance.portfolioValue;
  const investedRatio = balance.netWorth > 0 ? invested / balance.netWorth : 0;
  const allocationValues = [];
  for (const account of data.accounts || []) if (isActiveAccount(account)) allocationValues.push(accountBalance(account));
  for (const asset of assets) allocationValues.push(assetValue(asset));
  for (const investment of data.investments || []) allocationValues.push(num(investment.current_value));
  const maxAllocation = balance.netWorth > 0 ? allocationValues.reduce((maximum, value) => Math.max(maximum, Math.max(0, value) / balance.netWorth), 0) : 0;
  const goals = data.goals || [];
  const validGoals = goals.filter(goal => num(goal.target_amount ?? goal.target) > 0);
  const progress = validGoals.length ? validGoals.reduce((sum, goal) => sum + clamp(num(goal.current_amount ?? goal.current) / num(goal.target_amount ?? goal.target), 0, 1), 0) / validGoals.length : 0;
  const cryptoRatio = balance.netWorth > 0 ? groupValue(["cripto", "crypto"]) / balance.netWorth : 0;
  const linear = (value, bad, good) => value <= bad ? 0 : value >= good ? 100 : (value - bad) / (good - bad) * 100;
  const inverse = (value, good, bad) => value <= good ? 100 : value >= bad ? 0 : (bad - value) / (bad - good) * 100;
  const parts = [
    { label: "Ahorro", score: totals.income > 0 ? linear(totals.net / totals.income, 0, .20) : 0 },
    { label: "Liquidez", score: expenseBase > 0 ? linear(liquidityMonths, 0, emergencyMonths) : 0 },
    { label: "Inversion", score: balance.netWorth > 0 ? linear(investedRatio, .05, .50) : 0 },
    { label: "Diversificacion", score: balance.netWorth > 0 ? inverse(maxAllocation, .30, .70) : 0 },
    { label: "Gastos", score: totals.income > 0 ? inverse(spendingRatio, .70, 1) : 0 },
    { label: "Deuda", score: balance.debt <= 0 ? 100 : (balance.netWorth > 0 ? inverse(debtRatio, .10, .50) : 0) },
    { label: "Objetivos", score: validGoals.length ? progress * 100 : 0 }
  ];
  if (cryptoRatio > .15) parts[3].score = clamp(parts[3].score - clamp((cryptoRatio - .15) / .35 * 25, 0, 25), 0, 100);
  const hasEconomic = Boolean((data.transactions || []).length || balance.liquid || balance.investedAssets || balance.debt || validGoals.length);
  if (!hasEconomic) return { score: 0, savingsRate: 0, monthsLiquidity: 0, liquidityMonths: 0, debtRatio: 0, spendingRatio: 0, investedRatio: 0, target: 0, reserveTarget: 0, confidence: "baja", label: "Sin datos", hasExpenseHistory: false, expenseBaseline: 0, metrics: { income: 0, expense: 0, invested: 0, savings: 0, rate: 0 }, parts };
  const score = Math.round(parts.reduce((sum, part) => sum + part.score, 0) / parts.length);
  const populated = [totals.income > 0, totals.expenses > 0, balance.netWorth !== 0, balance.debt > 0, validGoals.length > 0].filter(Boolean).length;
  return {
    score: clamp(score, 0, 100),
    savingsRate: totals.income > 0 ? totals.net / totals.income : 0,
    monthsLiquidity: liquidityMonths,
    liquidityMonths,
    target: reserveTarget,
    reserveTarget,
    debtRatio,
    spendingRatio,
    investedRatio,
    confidence: populated >= 4 && hasExpenseHistory ? "alta" : populated >= 2 && hasExpenseHistory ? "media" : "baja",
    label: "Calculada con datos reales",
    hasExpenseHistory,
    expenseBaseline: expenseBase,
    expenseHistoryMonths: historical.months,
    metrics: { income: totals.income, expense: totals.expenses, invested, savings: totals.net, rate: totals.income ? totals.net / totals.income : 0 },
    parts
  };
}

export function affordability(data = {}, amount = 0, now = new Date()) {
  const balance = balances(data);
  const purchase = Math.max(0, num(amount));
  const today = dateValue(now.toISOString().slice(0, 10));
  const recurring = recurringPayments(data.transactions || []);
  const expectedNext = recurring.filter(item => dateValue(item.next) >= today).reduce((sum, item) => sum + item.amount, 0);
  const available = balance.liquid;
  const after = available - purchase;
  const historical = averageCompletedMonthlyExpenses(data.transactions || [], 3, monthKey(now));
  const average = historical.hasHistory ? historical.average : monthlyTotals(data.transactions || []).expenses;
  const threshold = Math.max(0, average * 1.5);
  const bufferAfter = after - expectedNext;
  const hasBaseline = historical.hasHistory;
  return { gross: balance.liquid, recurringReserve: expectedNext, available, after, bufferAfter, affordable: hasBaseline && after >= threshold && bufferAfter >= 0, caution: after >= 0 && (bufferAfter < 0 || !hasBaseline || after < threshold), hasBaseline };
}

export const financialEngine = { classifyTransactions, monthlyTotals, balances, historicalMonthlyExpenses, averageCompletedMonthlyExpenses, recurringPayments, anomalies, duplicates, healthScore, affordability };
