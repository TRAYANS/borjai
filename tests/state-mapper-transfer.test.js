import test from "node:test";
import assert from "node:assert/strict";
import { toDatabaseRows } from "../src/repositories/stateMapper.js";

test("internal transfers debit source and credit destination account", () => {
  const rows = toDatabaseRows({
    version: 1,
    profile: {},
    accounts: [
      { id: "bank-a", name: "Cuenta A", kind: "bank", initialBalance: 1000 },
      { id: "bank-b", name: "Cuenta B", kind: "bank", initialBalance: 0 }
    ],
    assets: [],
    debts: [],
    goals: [],
    imports: [],
    snapshots: [],
    transactions: [
      { id: "transfer-1", date: "2026-12-01", type: "transfer", amount: -250, accountId: "bank-a", destinationAccountId: "bank-b", description: "Traspaso" }
    ]
  }, "user-1");
  assert.equal(rows.accounts.find(row => row.legacy_id === "bank-a").current_balance, 750);
  assert.equal(rows.accounts.find(row => row.legacy_id === "bank-b").current_balance, 250);
});
