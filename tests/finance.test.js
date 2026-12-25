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
