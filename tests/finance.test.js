import test from "node:test";
import assert from "node:assert/strict";
import { allocations } from "../src/finance.js";

test("broker balances are included in the investment allocation", () => {
  const rows = allocations({
    accounts: [
      { kind: "bank", balance: 27947 },
      { kind: "cash", balance: 970 },
      { kind: "broker", balance: 1309 }
    ],
    assets: [
      { group: "Inversiones", value: 1030 },
      { group: "Criptomonedas", value: 9 },
      { group: "Oro y Metales", value: 23 }
    ]
  });
  const investments = rows.find(row => row.name === "Inversiones");
  assert.equal(investments.value, 2339);
  assert.equal(rows.reduce((sum, row) => sum + row.value, 0), 31288);
});

test("wealth allocation restores portfolio positions and receivables", () => {
  const rows = allocations({
    accounts: [{ kind: "bank", balance: 27946.76 }, { kind: "cash", balance: 970 }],
    assets: [{ id: "loan", group: "Autocréditos", value: 1309 }],
    investments: [
      { type: "etf", current_value: 1030.31 },
      { type: "crypto", current_value: 9.26 },
      { type: "commodity", current_value: 23.14 }
    ]
  });
  assert.equal(rows.find(row => row.name === "Inversiones").value, 1030.31);
  assert.equal(rows.find(row => row.name === "Criptomonedas").value, 9.26);
  assert.equal(rows.find(row => row.name === "Oro y Metales").value, 23.14);
  assert.equal(rows.find(row => row.name === "Otros Activos").value, 1309);
  assert.ok(Math.abs(rows.reduce((sum, row) => sum + row.value, 0) - 31288.47) < 0.001);
});

test("wealth allocation includes every unclassified asset in other assets without duplicating broker positions", () => {
  const rows = allocations({
    accounts: [
      { kind: "bank", balance: 1000 },
      { kind: "cash", balance: 100 },
      { kind: "broker", balance: 50 }
    ],
    assets: [
      { id: "car", group: "Vehículos", value: 5000 },
      { id: "gold", group: "Oro y Metales", value: 20 }
    ],
    investments: [
      { type: "etf", ticker: "VWCE", current_value: 100 },
      { type: "crypto", ticker: "BTC", current_value: 10 },
      { type: "commodity", ticker: "XAU", current_value: 5 }
    ]
  });
  assert.equal(rows.find(row => row.name === "Inversiones").value, 150);
  assert.equal(rows.find(row => row.name === "Criptomonedas").value, 10);
  assert.equal(rows.find(row => row.name === "Oro y Metales").value, 25);
  assert.equal(rows.find(row => row.name === "Otros Activos").value, 5000);
  assert.equal(rows.reduce((sum, row) => sum + row.value, 0), 6285);
});
