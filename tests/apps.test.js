import test from "node:test";
import assert from "node:assert/strict";
import { search } from "../docs/routelab/search.js";
import { openStore } from "../deskflow/store.js";
import { server } from "../server.js";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const ticket = { title: " Fix printer ", owner: "Mai", priority: "High" };
test("SQLite persists tickets after reopening", () => {
  const dir = mkdtempSync(join(tmpdir(), "deskflow-")),
    file = join(dir, "test.sqlite");
  let db = openStore(file);
  try {
    db.create(ticket);
    db.close();
    db = openStore(file);
    assert.equal(db.list()[0].title, "Fix printer");
  } finally {
    db.close();
    rmSync(dir, { recursive: true });
  }
});
async function client(t) {
  const db = openStore(),
    app = server(db);
  await new Promise((resolve) => app.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    app.close();
    db.close();
  });
  return (method, data, id = "") =>
    fetch("http://127.0.0.1:" + app.address().port + "/api/tickets" + id, {
      method,
      headers: { "Content-Type": "application/json" },
      body: typeof data === "string" ? data : JSON.stringify(data),
    });
}
test("concurrent edits return one success and one conflict", async (t) => {
  const call = await client(t);
  const res = await call("POST", ticket);
  assert.equal(res.status, 201);
  const { id, version } = await res.json();
  const edits = await Promise.all(
    ["Working", "Resolved"].map((status) =>
      call("PATCH", { version, status }, "/" + id),
    ),
  );
  assert.deepEqual(edits.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await (await call("GET")).json())[0].version, 2);
});
test("reject bad payloads and unknown tickets", async (t) => {
  const call = await client(t);
  for (const data of [
    "{",
    null,
    { ...ticket, title: " " },
    { ...ticket, priority: "Critical" },
    { ...ticket, owner: "a".repeat(33) },
  ])
    assert.equal((await call("POST", data)).status, 400);
  assert.equal((await call("POST", "a".repeat(5000))).status, 413);
  assert.equal(
    (await call("PATCH", { status: "Working", version: 1 }, "/4")).status,
    404,
  );
  assert.equal(
    (await call("PATCH", { status: "Invalid", version: 1 }, "/4")).status,
    400,
  );
});
test("prefer cheaper detour, never wrap rows, support zero distance", () => {
  for (const mode of [true, false]) {
    assert.deepEqual(
      search([1, 5, 1, 1, 1, 1], 3, 0, 2, mode).path,
      [0, 3, 4, 5, 2],
    );
    assert.equal(search([0, 1, 1, 0], 2, 1, 2, mode).cost, Infinity);
    assert.equal(search([1], 1, 0, 0, mode).cost, 0);
  }
});
test("both solvers agree with independent relaxation on 300 seeded maps", () => {
  let seed = 123;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }
  for (let k = 0; k < 300; k++) {
    const grid = Array.from(
      { length: 36 },
      () => [0, 1, 1, 5][Math.floor(random() * 4)],
    );
    grid[0] = grid[35] = 1;
    const d = Array(36).fill(Infinity);
    d[0] = 0;
    const adjacent = (i, j) =>
      Math.abs((i % 6) - (j % 6)) +
        Math.abs(Math.floor(i / 6) - Math.floor(j / 6)) ===
      1;
    for (let pass = 0; pass < 35; pass++) {
      let changed = false;
      for (let i = 0; i < 36; i++)
        for (let j = 0; j < 36; j++) {
          if (grid[j] && adjacent(i, j) && d[j] > d[i] + grid[j]) {
            d[j] = d[i] + grid[j];
            changed = true;
          }
        }
      if (!changed) break;
    }
    for (const mode of [true, false]) {
      const { cost, path } = search(grid, 6, 0, 35, mode);
      assert.equal(cost, d[35]);
      if (!isFinite(cost)) {
        assert.deepEqual(path, []);
        continue;
      }
      assert.equal(path[0], 0);
      assert.equal(path.at(-1), 35);
      assert.equal(
        path.slice(1).reduce((total, id, i) => {
          assert.ok(grid[id] && adjacent(path[i], id));
          return total + grid[id];
        }, 0),
        cost,
      );
    }
  }
});
