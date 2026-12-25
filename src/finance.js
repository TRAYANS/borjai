import { financialEngine } from "./financial-engine.js";

export function account(state, id) {
  return (state.accounts || []).find(function(a) { return a.id === id; }) || (state.accounts || [])[0];
}

export function isExcludedAsset(asset) {
  const normalize = function(value) { return String(value || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").trim().toLowerCase(); };
  const group = normalize(asset?.group || asset?.category);
  const metadataGroup = normalize(asset?.metadata?.group);
  const legacyId = normalize(asset?.legacy_id || asset?.legacyId);
  const id = normalize(asset?.id);
  const name = normalize(asset?.name);
  return group === "autocreditos" || metadataGroup === "autocreditos"
    || legacyId.startsWith("autocredito-") || id.startsWith("autocredito-")
    || name.startsWith("autoprestamo");
}

export function group(state, name) {
  return (state.assets || []).filter(function(a) {
    return String(a.group || "").toLowerCase() === String(name || "").toLowerCase();
  }).reduce(function(sum, a) { return sum + Number(a.current_value ?? a.value ?? 0); }, 0);
}

export function liquid(state) {
  return financialEngine.balances(state).liquid;
}

export function debt(state) {
  return (state.liabilities || state.debts || []).reduce(function(sum, a) {
    return sum + Number(a.outstanding_balance ?? a.current_balance ?? a.balance ?? 0);
  }, 0);
}

export function wealth(state) {
  return financialEngine.balances(state).netWorth;
}

function isOpeningBalance(t) {
  const type = String(t.type || "").toLowerCase();
  const text = [t.merchant,t.description,t.notes,t.subcategory,t.category,t.category_name]
    .map(function(v){return String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();})
    .join(" ");
  return ["opening_balance","initial_balance","opening-balance","saldo_inicial"].includes(type)
    || ["saldo inicial","balance inicial","saldo de apertura","balance de apertura","saldo de partida"].some(function(label){return text.includes(label);});
}

export function monthItems(state, key) {
  return (state.transactions || []).filter(function(t) { return t.date && t.date.slice(0, 7) === key; });
}

export function metrics(state, key) {
  const list = monthItems(state, key);
  const income = list.filter(function(t) { return (t.type === "income" || t.type === "dividend") && !isOpeningBalance(t); }).reduce(function(sum, t) { return sum + Number(t.amount || 0); }, 0);
  const expense = list.filter(function(t) { return t.type === "expense" || t.type === "fee"; }).reduce(function(sum, t) { return sum + Math.abs(Number(t.amount || 0)); }, 0);
  const invested = list.filter(function(t) { return t.type === "investment_buy" || t.type === "investment"; }).reduce(function(sum, t) { return sum + Math.abs(Number(t.amount || 0)); }, 0);
  return { income, expense, invested, savings: income - expense, rate: income ? (income - expense) / income : 0 };
}

export function allocations(state) {
  const accounts = (state.accounts || []).filter(function(a) { return a.isActive !== false && a.is_active !== false; });
  const sum = function(items, getter) { return (items || []).reduce(function(total, item) { return total + Math.max(0, Number(getter(item) || 0)); }, 0); };
  const balance = function(a) { return Number(a.current_balance ?? a.balance ?? 0); };
  const isBroker = function(a) { return /broker|brokerage|trading|securities|investment|inversion|portfolio/.test(String(a.kind || a.type || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()); };
  const broker = sum(accounts.filter(isBroker), balance);
  const cash = sum(accounts.filter(function(a) { return a.kind === "cash" || a.type === "cash"; }), balance);
  const bank = sum(accounts.filter(function(a) { return !isBroker(a) && a.kind !== "cash" && a.type !== "cash"; }), balance);
  const assets = (state.assets || []).filter(function(asset) { return !isExcludedAsset(asset); });
  const normalize = function(value) { return String(value || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase(); };
  const value = function(item) { return Number(item.current_value ?? item.value ?? 0); };
  const investments = state.investments || [];
  const investmentGroup = function(item) {
    const group = normalize(item.metadata?.group || item.group || "");
    const type = normalize(item.type || "");
    const ticker = String(item.ticker || "").toUpperCase();
    if (group.includes("cripto") || ["crypto", "cryptocurrency"].includes(type) || ["BTC", "ETH", "SOL"].includes(ticker)) return "Criptomonedas";
    if (group.includes("oro") || group.includes("metal") || ["commodity", "metal", "gold"].includes(type) || ticker === "XAU") return "Oro y Metales";
    if (group.includes("inversion") || ["etf", "stock", "fund", "bond"].includes(type) || ["VWCE", "VUSA"].includes(ticker)) return "Inversiones";
    return "Otros Activos";
  };
  const totals = { "Inversiones": broker, "Criptomonedas": 0, "Oro y Metales": 0, "Otros Activos": 0 };
  assets.forEach(function(asset) {
    const group = normalize(asset.group || "");
    const metadataGroup = normalize(asset.metadata?.group || "");
    const legacyId = normalize(asset.legacy_id || asset.legacyId || "");
    const name = normalize(asset.name || "");
    // Personal autopréstamos are internal savings-replenishment notes, not assets.
    if (group === "autocreditos" || metadataGroup === "autocreditos" || legacyId.startsWith("autocredito-") || name.startsWith("autoprestamo")) return;
    const category = group.includes("cripto") || metadataGroup.includes("cripto") ? "Criptomonedas"
      : group.includes("oro") || group.includes("metal") || metadataGroup.includes("oro") || metadataGroup.includes("metal") ? "Oro y Metales"
      : group.includes("inversion") || metadataGroup.includes("inversion") ? "Inversiones"
      : "Otros Activos";
    totals[category] += Math.max(0, value(asset));
  });
  const mirroredIds = new Set(assets.map(function(asset) { return asset.id; }).filter(Boolean));
  investments.forEach(function(item) {
    if (item.assetLegacyId && mirroredIds.has(item.assetLegacyId)) return;
    totals[investmentGroup(item)] += Math.max(0, value(item));
  });

  // Reconcile any positive gap against the same net-worth source used by the dashboard.
  // This keeps legacy/unclassified database rows visible instead of silently omitting them.
  const categorized = bank + cash + Object.values(totals).reduce(function(total, amount) { return total + amount; }, 0);
  const netWorth = Number(financialEngine.balances(state).netWorth || 0);
  const unallocated = Math.max(0, netWorth - categorized);
  totals["Otros Activos"] += unallocated;

  return [
    { name: "Bancos", value: bank, color: "#f32d3a" },
    { name: "Inversiones", value: totals["Inversiones"], color: "#c51c2a" },
    { name: "Criptomonedas", value: totals["Criptomonedas"], color: "#812431" },
    { name: "Oro y Metales", value: totals["Oro y Metales"], color: "#c76b50" },
    { name: "Efectivo", value: cash, color: "#636a75" },
    { name: "Otros Activos", value: totals["Otros Activos"], color: "#989da5" }
  ].filter(function(item) { return item.value > 0; });
}

export function health(state, key, formatters) {
  // Única fuente de verdad: Inicio ya no calcula una salud distinta.
  // BorjaAI 2.0 y el monitor utilizan exactamente el mismo motor.
  const h = financialEngine.healthScore(state, key);
  const money = formatters.money;
  const percent = formatters.percent;
  const parts = h.parts.map(function(part) {
    let note = "";
    if (part.label === "Ahorro") note = h.metrics.income > 0 ? percent(h.savingsRate) + " de tasa de ahorro" : "Faltan ingresos del mes";
    if (part.label === "Liquidez") note = h.metrics.expense > 0 ? money(h.liquid ?? financialEngine.balances(state).liquid) + " frente a " + money(h.target) + " de reserva" : "Faltan gastos del mes";
    if (part.label === "Inversion") note = h.metrics.income || h.investedRatio ? percent(h.investedRatio) + " del patrimonio en activos de inversión" : "Sin patrimonio registrado";
    if (part.label === "Diversificacion") note = "Distribución de las posiciones registradas";
    if (part.label === "Gastos") note = h.metrics.income > 0 ? percent(h.spendingRatio) + " de los ingresos destinados a gasto" : "Faltan ingresos del mes";
    if (part.label === "Deuda") note = financialEngine.balances(state).debt > 0 ? money(financialEngine.balances(state).debt) + " de deuda registrada" : "No hay deudas registradas";
    if (part.label === "Objetivos") note = "Progreso de los objetivos con importe";
    return { label: part.label, score: part.score, note };
  });
  return {
    ...h,
    parts,
    liquid: financialEngine.balances(state).liquid,
    metrics: metrics(state, key)
  };
}

export function recommendation(state, key, formatters) {
  const money = formatters.money;
  const h = health(state, key, formatters);
  const m = h.metrics;
  const extra = Math.max(0, h.liquid - h.target);
  if (h.score === 0 && h.label === "Sin datos") {
    return { decision: "sin_datos", score: 0, reasons: ["Todavía no hay datos económicos", "Importa movimientos o añade patrimonio para empezar el análisis"], metrics: { savings: 0, savingsRate: 0, liquidity: 0, reserveTarget: 0 }, title: "Aún no hay suficiente información", main: "Esperando datos", detail: "La salud financiera no se puede calcular todavía", text: "Cuando Borjai tenga movimientos, cuentas, patrimonio u objetivos con importes podrá calcular tu salud financiera de forma real." };
  }
  if (m.savings <= 0) {
    return { decision: "no_invertir", score: 20, reasons: ["Ahorro mensual menor o igual a cero", "Antes de invertir conviene proteger el flujo mensual"], metrics: { savings: m.savings, savingsRate: m.rate, liquidity: h.liquid, reserveTarget: h.target }, title: "Hoy priorizaría ajustar gasto", main: "No invertir hoy", detail: "Ahorro actual " + money(m.savings), text: "Los gastos han superado los ingresos. Antes de aumentar la cartera, protegería el flujo mensual y revisaría las categorías discrecionales." };
  }
  if (!h.hasExpenseHistory) {
    return { decision: "datos_insuficientes", score: 25, reasons: ["Todavía no hay un historial mensual de gastos completo", "No se puede estimar una reserva de emergencia fiable"], metrics: { savings: m.savings, savingsRate: m.rate, liquidity: h.liquid, reserveTarget: h.target }, title: "Necesito más historial antes de recomendar invertir", main: "Priorizar liquidez", detail: "Falta una base de gastos históricos", text: "Aún no hay suficientes meses cerrados con gastos para calcular tu colchón de seguridad. Mantendría el dinero disponible y no emitiría una recomendación de aportación hasta disponer de una base fiable." };
  }
  if (h.liquid < h.target) {
    return { decision: "mantener_liquidez", score: 55, reasons: ["La reserva de emergencia no está cubierta", "El ahorro debería reforzar liquidez antes de asumir riesgo"], metrics: { savings: m.savings, savingsRate: m.rate, liquidity: h.liquid, reserveTarget: h.target }, title: "Hoy mantendría liquidez", main: "Mantener efectivo", detail: "Faltan " + money(h.target - h.liquid), text: "Tu reserva aún no cubre " + ((state.profile || {}).emergency || 0) + " meses de gasto. Destinaría el ahorro a reforzarla antes de asumir más riesgo." };
  }
  const amount = Math.min((state.profile || {}).contribution || 0, Math.max(100, Math.round(m.savings * 0.35 / 10) * 10));
  return { decision: "invertir", score: 78, reasons: ["El mes genera ahorro", "La liquidez cubre la reserva objetivo"], metrics: { savings: m.savings, savingsRate: m.rate, liquidity: h.liquid, reserveTarget: h.target, suggestedAmount: amount }, title: "Hoy mantendría una aportación diversificada", main: "Aportar " + money(amount), detail: money(extra) + " por encima de reserva", text: "Tu liquidez cubre la reserva y el mes genera ahorro. Consideraría una aportación gradual a la cartera sin mover el excedente de golpe." };
}
