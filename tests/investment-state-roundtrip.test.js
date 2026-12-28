import test from "node:test";
import assert from "node:assert/strict";
import { fromDatabaseRows, normalizeState, toDatabaseRows } from "../src/repositories/stateMapper.js";

test("database investments are restored and preserved when state is saved again", () => {
  const state = fromDatabaseRows({
    accounts: [{ id: "bank-id", legacy_id: "bank-1", name: "Banco", type: "bank", current_balance: 1000 }],
    assets: [{ id: "asset-id", legacy_id: "loan-1", name: "Autocrédito", current_value: 1309, cost_basis: 1309, metadata: { group: "Autocréditos" } }],
    investments: [
      { id: "inv-1", legacy_id: null, ticker: "VWCE", name: "Vanguard ETF", type: "etf", quantity: 6, current_value: 1030.31, cost_basis: 993.62, metadata: {} },
      { id: "inv-2", legacy_id: null, ticker: "BTC", name: "Bitcoin", type: "crypto", quantity: 0.0002, current_value: 9.26, cost_basis: 25.02, metadata: {} },
      { id: "inv-3", legacy_id: null, ticker: "XAU", name: "Oro", type: "commodity", quantity: 0.0068, current_value: 23.14, cost_basis: 32.57, metadata: {} },
      { id: "mirror-1", legacy_id: "inv-1", ticker: "VWCE", name: "Vanguard ETF", type: "etf", quantity: 6, current_value: 1030.31, cost_basis: 993.62, metadata: {} },
      { id: "mirror-2", legacy_id: "inv-2", ticker: "BTC", name: "Bitcoin", type: "crypto", quantity: 0.0002, current_value: 9.26, cost_basis: 25.02, metadata: {} },
      { id: "mirror-3", legacy_id: "inv-3", ticker: "XAU", name: "Oro", type: "commodity", quantity: 0.0068, current_value: 23.14, cost_basis: 32.57, metadata: {} }
    ],
    wealth_snapshots: []
  }, () => ({ profile: {} }));
  assert.equal(state.investments.length, 3);
  assert.equal(state.assets.length, 1);
  const rows = toDatabaseRows(normalizeState(state, () => ({ profile: {} })), "user-1");
  assert.equal(rows.investments.length, 3);
  assert.equal(rows.assets.length, 1);
  assert.equal(rows.investments.reduce((sum, item) => sum + item.current_value, 0), 1062.71);
});
