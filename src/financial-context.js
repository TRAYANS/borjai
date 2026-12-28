import { allocations, debt, group, health, metrics, wealth } from "./finance.js";

export function buildFinancialContext(state, key, formatters) {
  const h = health(state, key, formatters);
  const m = metrics(state, key);
  const netWorth = wealth(state);
  const profile = state.profile || {};
  return {
    currency: "EUR",
    period: key,
    perfilPersonal: {
      nombre: profile.name || "",
      edad: profile.age || null,
      situacionLaboral: profile.employment || "",
      ingresosHabituales: Number(profile.income || 0),
      diaCobro: Number(profile.payDay || 0) || null,
      dependientes: Number(profile.dependents || 0)
    },
    preferenciasFinancieras: {
      perfilRiesgo: profile.risk || "Moderado",
      horizonteInversion: profile.horizon || "",
      filosofia: profile.philosophy || "",
      prioridades: Array.isArray(profile.priorities) ? profile.priorities : [],
      mesesEmergencia: Number(profile.emergency || 0),
      liquidezMinima: Number(profile.minimumLiquidity || 0),
      protegerMinimo: profile.protectMinimum !== false,
      aportacionMensual: Number(profile.contribution || 0),
      objetivoAhorroMensual: Number(profile.savingsTarget || 0),
      productosPermitidos: Array.isArray(profile.investmentPreferences) ? profile.investmentPreferences : [],
      activosExcluidos: Array.isArray(profile.excludedAssets) ? profile.excludedAssets : []
    },
    coach: {
      estilo: profile.coachStyle || "Directo",
      nivelIntervencion: profile.coachIntervention || "Asesor",
      puedeContradecir: profile.coachChallenge !== false
    },
    alertas: {
      activas: profile.alertEnabled || {},
      umbralGasto: Number(profile.alertSpend || 0),
      umbralMensual: Number(profile.alertMonthlySpend || 0)
    },
    patrimonio: {
      neto: Number(netWorth),
      liquidez: Number(h.liquid),
      reservaObjetivo: Number(h.target),
      deuda: Number(debt(state)),
      distribucion: allocations(state).map(function(a) {
        return { activo: a.name, valor: Number(a.value), porcentaje: netWorth ? Math.round(a.value / netWorth * 1000) / 10 : 0 };
      })
    },
    ingresos: Number(m.income),
    gastos: Number(m.expense),
    ahorro: Number(m.savings),
    tasaAhorro: Math.round(m.rate * 1000) / 10,
    categoriasGasto: expenseCategories(state, key),
    deudas: (state.debts || []).map(function(d) { return { nombre: d.name, tipo: d.type || "other", saldo: Number(d.balance || 0) }; }),
    inversiones: {
      total: Number(group(state, "Inversiones") + group(state, "Criptomonedas") + group(state, "Oro y Metales")),
      posiciones: (state.assets || []).filter(function(a) { return ["Inversiones", "Criptomonedas", "Oro y Metales"].includes(a.group); }).map(function(a) {
        return { ticker: a.ticker || "", nombre: a.name, tipo: a.type, valor: Number(a.value || 0), coste: Number(a.cost || 0), beneficioPerdida: Number(a.value || 0) - Number(a.cost || 0) };
      })
    },
    objetivos: (state.goals || []).map(function(g) { return { nombre: g.name, actual: Number(g.current || 0), objetivo: Number(g.target || 0), fecha: g.date, prioridad: g.priority }; }),
    saludFinanciera: {
      puntuacion: h.score,
      factores: h.parts.map(function(p) { return { nombre: p.label, puntuacion: Math.round(p.score), explicacion: p.note }; })
    }
  };
}

function expenseCategories(state, key) {
  const map = {};
  (state.transactions || []).filter(function(t) {
    return t.date && t.date.slice(0, 7) === key && (t.type === "expense" || t.type === "fee");
  }).forEach(function(t) {
    map[t.category || "Otros"] = (map[t.category || "Otros"] || 0) + Math.abs(Number(t.amount || 0));
  });
  const total = Object.keys(map).reduce(function(sum, name) { return sum + map[name]; }, 0);
  return Object.keys(map).map(function(name) {
    return { categoria: name, valor: Number(map[name]), porcentaje: total ? Math.round(map[name] / total * 1000) / 10 : 0 };
  }).sort(function(a, b) { return b.valor - a.valor; });
}
