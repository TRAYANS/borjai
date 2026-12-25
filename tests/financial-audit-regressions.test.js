import test from "node:test";
import assert from "node:assert/strict";
import { financialEngine as e } from "../src/financial-engine.js";

test("broker balances are excluded from emergency liquidity but included in net worth", () => {
  const result = e.balances({ accounts: [{ kind: "bank", balance: 1200 }, { kind: "cash", balance: 100 }, { kind: "broker", balance: 800 }], assets: [{ value: 500 }], liabilities: [{ balance: 200 }] });
  assert.equal(result.liquid, 1300);
  assert.equal(result.brokerBalances, 800);
  assert.equal(result.investedAssets, 1300);
  assert.equal(result.netWorth, 2400);
});

test("inactive accounts are excluded from balances", () => {
  assert.equal(e.balances({ accounts: [{ kind: "bank", balance: 1000, is_active: false }] }).liquid, 0);
});

test("liquidity reserve uses completed-month average, not only current-month spend", () => {
  const transactions = [
    { date: "2026-09-10", type: "expense", amount: -1250 },
    { date: "2026-10-10", type: "expense", amount: -1000 },
    { date: "2026-11-10", type: "expense", amount: -1500 },
    { date: "2026-12-10", type: "expense", amount: -300 }
  ];
  const result = e.healthScore({ accounts: [{ kind: "bank", balance: 5000 }], transactions, profile: { emergency: 3 } }, "2026-12");
  assert.equal(result.expenseBaseline, 1250);
  assert.equal(result.reserveTarget, 3750);
  assert.equal(result.hasExpenseHistory, true);
});

test("no expense history is explicitly marked as low confidence", () => {
  const result = e.healthScore({ accounts: [{ kind: "bank", balance: 5000 }], transactions: [] }, "2026-12");
  assert.equal(result.hasExpenseHistory, false);
  assert.equal(result.confidence, "baja");
});

test("duplicates recognizes legacy accountId field", () => {
  const rows = [
    { id: "a", date: "2026-12-01", accountId: "bank-1", type: "expense", amount: -10, merchant: "Cafe" },
    { id: "b", date: "2026-12-01", accountId: "bank-1", type: "expense", amount: -10, merchant: "Cafe" }
  ];
  assert.equal(e.duplicates(rows).length, 1);
});

test("transfers do not enter monthly income or expense totals", () => {
  assert.deepEqual(e.monthlyTotals([{ date: "2026-12-01", type: "transfer", amount: -250 }], "2026-12"), { expenses: 0, income: 0, net: 0 });
});

test("affordability refuses a positive decision without an expense baseline", () => {
  const result = e.affordability({ accounts: [{ kind: "bank", balance: 5000 }], transactions: [] }, 100);
  assert.equal(result.affordable, false);
  assert.equal(result.hasBaseline, false);
});
