import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { execute } from "../app/service.ts";
// Exercise the production statements with the same migration in SQLite.
function fixture(t) {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(
    readFileSync(
      new URL("../drizzle/0000_cool_quicksilver.sql", import.meta.url),
      "utf8",
    ),
  );
  t.after(() => sqlite.close());
  const db = {
    prepare(sql) {
      const query = sqlite.prepare(sql);
      return {
        bind: (...args) => ({
          first: (key) => query.get(...args)?.[key],
          all: () => ({ results: query.all(...args) }),
          run: () => ({ meta: query.run(...args) }),
        }),
      };
    },
    batch: (queries) => queries.map((q) => q.run()),
  };
  return (id, action, data = {}) =>
    execute(db, id ? { userId: id, email: id + "@example.test" } : null, {
      action,
      ...data,
    });
}
const sample = { subject: "VPN", details: "Connection lost", priority: "high" };
test("anonymous, pending and blocked identities cannot read the queue", async (t) => {
  const call = fixture(t);
  await assert.rejects(call(null, "teams"), { status: 401 });
  const { id: team } = await call("a", "createTeam", { name: "IT" });
  await call("b", "join", { team, role: "admin" });
  await assert.rejects(call("b", "queue", { team }), { status: 403 });
  await call("a", "role", { team, uid: "b", role: "blocked" });
  await assert.rejects(call("b", "join", { team }), { status: 409 });
  await assert.rejects(call("b", "new", { team, ...sample }), { status: 403 });
  await assert.rejects(call("a", "role", { team, uid: "a", role: "blocked" }), {
    status: 403,
  });
});
test("requester isolation, cross-team access, role changes and concurrent updates", async (t) => {
  const call = fixture(t);
  const { id: team } = await call("a", "createTeam", { name: "IT" });
  const { id: other } = await call("b", "createTeam", { name: "Other" });
  for (const uid of ["b", "c", "d"]) {
    await call(uid, "join", { team });
    await call("a", "role", {
      team,
      uid,
      role: uid === "d" ? "agent" : "requester",
    });
  }
  await call("b", "new", { team, ...sample, author: "c" });
  await call("c", "new", { team, ...sample });
  const view = await call("b", "queue", { team });
  assert.equal(view.tickets.length, 1);
  assert.equal(view.tickets[0].author, "b@example.test");
  assert.equal(view.counts[0].n, 1);
  assert.equal(view.members.length, 0);
  assert.equal((await call("d", "queue", { team })).tickets.length, 2);
  const edit = {
    team,
    id: view.tickets[0].id,
    version: 1,
    state: "done",
    note: "Fixed",
  };
  await assert.rejects(call("b", "update", edit), { status: 403 });
  await assert.rejects(call("d", "role", { team, uid: "c", role: "agent" }), {
    status: 403,
  });
  await assert.rejects(call("b", "update", { ...edit, team: other }), {
    status: 409,
  });
  await assert.rejects(call("d", "update", { ...edit, note: "" }), {
    status: 400,
  });
  await call("d", "update", edit);
  await assert.rejects(call("a", "update", edit), { status: 409 });
  assert.equal((await call("b", "queue", { team })).tickets[0].note, "Fixed");
  await call("a", "role", { team, uid: "d", role: "requester" });
  await assert.rejects(call("d", "update", { ...edit, version: 2 }), {
    status: 403,
  });
});
test("pagination, search and input limits", async (t) => {
  const call = fixture(t);
  const { id: team } = await call("a", "createTeam", { name: "IT" });
  await assert.rejects(call("a", "new", { team, ...sample, subject: " " }), {
    status: 400,
  });
  for (let i = 0; i < 21; i++)
    await call("a", "new", { team, ...sample, subject: "Issue " + i });
  assert.equal((await call("a", "queue", { team })).more, true);
  assert.equal((await call("a", "queue", { team, page: 1 })).tickets.length, 1);
  assert.equal(
    (await call("a", "queue", { team, q: "issue 20" })).tickets.length,
    1,
  );
});
