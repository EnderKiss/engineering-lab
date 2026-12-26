import { remind } from "../app/mail.ts";
import { dueAt, standard } from "../app/calendar.ts";
import { scanQueue } from "../app/scan.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { execute } from "../app/service.ts";
// Exercise the production statements with the same migration in SQLite.
function fixture(t, config = {}) {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(
    readFileSync(
      new URL("../drizzle/0000_cool_quicksilver.sql", import.meta.url),
      "utf8",
    ),
  );
  sqlite.exec(
    readFileSync(
      new URL("../drizzle/0001_keen_sphinx.sql", import.meta.url),
      "utf8",
    ),
  );
  sqlite.exec(
    readFileSync(
      new URL("../drizzle/0002_brown_vision.sql", import.meta.url),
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
          run: () =>
            sql.trim().startsWith("SELECT")
              ? { results: query.all(...args) }
              : { meta: query.run(...args) },
        }),
      };
    },
    batch: (queries) => queries.map((q) => q.run()),
  };
  const call = (id, action, data = {}) =>
    execute(
      db,
      id ? { userId: id, email: id + "@example.test" } : null,
      {
        action,
        ...data,
      },
      config,
    );
  call.remind = () => remind(db, config);
  call.scan = (request) => scanQueue(db, config.BUCKET, request);
  return call;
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
test("SLA is fixed at creation, access checks protect files, restore preserves history", async (t) => {
  const objects = new Map();
  const BUCKET = {
    put: (key, data) => objects.set(key, data),
    get: (key) =>
      objects.has(key)
        ? {
            body: objects.get(key),
            text: () => objects.get(key),
            json: () => JSON.parse(objects.get(key)),
          }
        : null,
    delete: (key) => objects.delete(key),
  };
  const call = fixture(t, { BUCKET });
  const { id: team } = await call("a", "createTeam", { name: "IT" });
  await call("b", "join", { team });
  await call("a", "role", { team, uid: "b", role: "requester" });
  for (const action of ["backup", "export", "admin", "restore", "sla"])
    await assert.rejects(call("b", action, { team }), { status: 403 });
  await assert.rejects(
    call("a", "sla", { team, high: 5, normal: 1, low: 10 }),
    { status: 400 },
  );
  await call("a", "sla", { team, high: 2, normal: 8, low: 10 });
  await call("a", "new", { team, ...sample });
  const ticket = (await call("a", "queue", { team })).tickets[0],
    id = ticket.id;
  assert.equal(ticket.due, dueAt(ticket.created, 2));
  const file = { team, id, name: "test.txt", data: btoa("hello") };
  await assert.rejects(call("b", "attach", file), { status: 403 });
  await assert.rejects(call("a", "attach", { ...file, name: "test.png" }), {
    status: 400,
  });
  await call("a", "attach", file);
  const { files } = await call("a", "detail", { team, id });
  await assert.rejects(call("b", "download", { team, id, key: files[0].key }), {
    status: 403,
  });
  await assert.rejects(call("a", "download", { team, id, key: files[0].key }), {
    status: 423,
  });
  const pending = await call.scan({});
  assert.equal(pending.data, file.data);
  await call.scan({ key: pending.key, verdict: "clean" });
  await call("a", "backup", { team });
  const { backups } = await call("a", "admin", { team });
  const key = backups.find((b) => b.kind === "manual").key;
  assert.ok(backups.some((b) => b.kind === "auto"));
  const copy = await (await call("a", "export", { team, key })).json();
  assert.equal(copy.files[0].data, file.data);
  const { draft } = await call("a", "update", {
    team,
    id,
    state: "done",
    note: "ok",
    version: 1,
  });
  assert.match(draft, /^mailto:/);
  objects.delete(files[0].key);
  await call("a", "restore", { team, key, id, version: 2 });
  await call.scan({ key: files[0].key, verdict: "clean" });
  assert.equal(
    (await call("a", "download", { team, id, key: files[0].key })).data,
    file.data,
  );
  assert.equal((await call("a", "queue", { team })).tickets[0].state, "open");
  assert.equal((await call("a", "detail", { team, id })).events.length, 6);
  await call("a", "new", { team, ...sample });
  await call("a", "role", { team, uid: "b", role: "blocked" });
  await assert.rejects(call("a", "recover", { team, key }), { status: 400 });
  await call("a", "recover", { team, key, confirm: team });
  assert.equal((await call("a", "queue", { team })).tickets.length, 1);
  assert.equal((await call("b", "queue", { team })).role, "requester");
  const restored = await call.scan({});
  assert.equal(restored.data, file.data);
  await call.scan({ key: restored.key, verdict: "infected" });
  await assert.rejects(call("a", "download", { team, id, key: restored.key }), {
    status: 423,
  });
  assert.ok(
    (await call("a", "admin", { team })).backups.some(
      (b) => b.kind === "safety",
    ),
  );
  await assert.rejects(call("a", "restore", { team, key, id, version: 2 }), {
    status: 409,
  });
});
test("Resend uses the requester address and falls back to a draft on failure", async (t) => {
  const call = fixture(t, {
    RESEND_API_KEY: "mock",
    DESKFLOW_FROM: "desk@example.test",
  });
  const { id: team } = await call("a", "createTeam", { name: "IT" });
  await call("b", "join", { team });
  await call("a", "role", { team, uid: "b", role: "requester" });
  await call("b", "new", { team, ...sample });
  const id = (await call("a", "queue", { team })).tickets[0].id;
  const edit = {
    team,
    id,
    state: "working",
    note: "private detail",
    recipient: "wrong@example.test",
  };
  let sent;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    sent = JSON.parse(init.body);
    return { ok: true };
  });
  assert.ok((await call("a", "update", { ...edit, version: 1 })).sent);
  assert.deepEqual(sent.to, ["b@example.test"]);
  assert.ok(!sent.text.includes(edit.note));
  globalThis.fetch.mock.mockImplementation(async () => {
    throw Error("offline");
  });
  assert.ok((await call("a", "update", { ...edit, version: 2 })).failed);
});
test("SLA boundaries, policy changes and resolved tickets", async (t) => {
  const call = fixture(t),
    start = Date.parse("2027-03-01T08:00:00+07:00");
  const clock = t.mock.method(Date, "now", () => start);
  const { id: team } = await call("a", "createTeam", { name: "IT" });
  await call("a", "new", { team, ...sample });
  await call("a", "sla", { team, high: 8, normal: 24, low: 48 });
  clock.mock.mockImplementation(() => start + 4 * 3600000);
  assert.equal((await call("a", "queue", { team })).late, 0);
  clock.mock.mockImplementation(() => start + 4 * 3600000 + 1);
  await call("a", "new", { team, ...sample });
  const late = await call("a", "queue", { team, state: "late" });
  assert.equal(late.late, 1);
  assert.equal(late.tickets.length, 1);
  await call("a", "update", {
    team,
    id: late.tickets[0].id,
    version: 1,
    note: "Done",
    state: "done",
  });
  assert.equal((await call("a", "queue", { team })).late, 0);
});
test("Vietnam hours skip lunch, weekends, Tet and configurable closure days", () => {
  const vn = (s) => Date.parse(s + ":00+07:00");
  assert.equal(dueAt(vn("2027-03-05T11:30"), 2), vn("2027-03-05T14:30"));
  assert.equal(dueAt(vn("2027-03-05T16:30"), 2), vn("2027-03-08T09:30"));
  assert.equal(dueAt(vn("2027-02-03T16:00"), 2), vn("2027-02-11T09:00"));
  assert.equal(
    dueAt(vn("2027-03-05T19:00"), 1, { ...standard, holidays: "2027-03-08" }),
    vn("2027-03-09T09:00"),
  );
  assert.equal(
    dueAt(vn("2027-03-05T19:00"), 1, { ...standard, extra: "2027-03-06" }),
    vn("2027-03-06T09:00"),
  );
});
test("Dashboard scopes reports to staff and preserves denominators", async (t) => {
  const call = fixture(t),
    { id: team } = await call("a", "createTeam", { name: "IT" });
  await call("b", "join", { team });
  await call("a", "role", { team, uid: "b", role: "requester" });
  await assert.rejects(call("b", "performance", { team, days: 7 }), {
    status: 403,
  });
  await assert.rejects(call("a", "performance", { team, days: 31 }), {
    status: 400,
  });
  assert.equal((await call("a", "performance", { team, days: 7 })).rate, null);
  await call("b", "new", { team, ...sample });
  const id = (await call("b", "queue", { team })).tickets[0].id;
  await call("a", "update", {
    team,
    id,
    version: 1,
    note: "Fixed",
    state: "done",
  });
  const report = await call("a", "performance", { team, days: 90 });
  assert.equal(report.complete, 1);
  assert.equal(report.open, 0);
  assert.equal(report.rate, 100);
  assert.equal(report.timeline.length, 15);
  assert.equal(report.timeline.at(-1).completed, 1);
  assert.equal(report.agents[0].label, "a@example.test");
});
test("JSON restore validates membership, restores staged files and forces quarantine", async (t) => {
  const objects = new Map();
  const BUCKET = {
    head: (k) => objects.has(k),
    put: (k, v) => objects.set(k, v),
    delete: (k) => objects.delete(k),
    get: (k) =>
      objects.has(k)
        ? {
            text: async () => objects.get(k),
            json: async () => JSON.parse(objects.get(k)),
          }
        : null,
  };
  const call = fixture(t, { BUCKET });
  const { id: team } = await call("a", "createTeam", { name: "IT" });
  await call("a", "new", { team, ...sample });
  const id = (await call("a", "queue", { team })).tickets[0].id;
  const max = 5 * 1024 * 1024;
  const data = btoa("A".repeat(max)), overflow = btoa("A".repeat(max+1));
  await assert.rejects(call("a","attach",{team,id,name:"x.txt",data:overflow}),{status:400});
  await assert.rejects(call("a","stage",{team,size:max+1,data:overflow}),{status:400});
  await call("a", "attach", { team, id, name: "x.txt", data });
  const entry = await call.scan({});
  await call.scan({ key: entry.key, verdict: "clean" });
  await call("a", "backup", { team });
  const key = (await call("a", "admin", { team })).backups.find(
    (b) => b.kind === "manual",
  ).key;
  const json = await (await call("a", "export", { team, key })).json();
  const restore = (snapshot) =>
    call("a", "import", { team, snapshot, confirm: team });
  for (const bad of [
    {},
    { ...json, team: "different" },
    { ...json, files: [], members: [] },
    json,
  ])
    await assert.rejects(restore(bad), { status: 400 });
  const f = json.files[0];
  const staged = await call("a", "stage", { team, data: f.data, size: f.size });
  f.key = staged.key;
  delete f.data;
  await call("a", "new", { team, ...sample });
  await restore(json);
  assert.equal((await call("a", "queue", { team })).tickets.length, 1);
  assert.ok((await call.scan({})).data === data);
});
test("128 MiB attachment budget, streamed export and rejected overflow", async (t) => {
  const { snapshot, exportJson } = await import("../app/recovery.ts");
  const data = btoa("a".repeat(2097152));
  const files = Array.from({ length: 64 }, (_, i) => ({
    key: "key" + i,
    size: 2097152,
  }));
  const db = {
    prepare: (q) => ({ bind: () => ({ q }) }),
    batch: (qs) =>
      qs.map(({ q }) => ({ results: q.includes("FROM files") ? files : [{}] })),
  };
  const bucket = {
    head: () => true,
    put: () => {},
    get: () => ({ text: () => data }),
  };
  const snap = await snapshot(db, bucket, "team", "manual", "admin");
  let count = 0;
  for await (const chunk of exportJson(
    bucket,
    snap,
    new Set(files.map((f) => f.key)),
  ).body) {
    assert.ok(chunk.length < 3000000);
    count += chunk.length;
  }
  assert.ok(count > 128 * 1024 * 1024);
  files.push({ key: "overflow", size: 1 });
  await assert.rejects(snapshot(db, bucket, "team", "manual", "admin"), {
    status: 413,
  });
});
test("feed validation, network fallback and office override", async () => {
  const { isFeed, holidays } = await import("../app/feed.ts");
  const feed = await holidays();
  assert.ok(isFeed(feed));
  assert.ok(!isFeed({ ...feed, dates: ["2027-02-30"] }));
  const offline = await holidays({
    get: async () => {
      throw Error("offline");
    },
  });
  assert.deepEqual(offline, feed);
  const date = Date.parse("2028-01-03T08:00:00+07:00");
  assert.equal(dueAt(date, 1, standard, feed.dates), date + 25 * 3600000);
  assert.equal(
    dueAt(date, 1, { ...standard, extra: "2028-01-03" }, feed.dates),
    date + 3600000,
  );
});
test("scanner only accepts trusted public schedules and approved manual runs", async () => {
  const { allowScanner } = await import("../app/identity.ts");
  const c = {
    repository_owner_id: "231892732",
    repository_id: "1511181311",
    repository_visibility: "public",
    ref: "refs/heads/main",
    event_name: "schedule",
    runner_environment: "github-hosted",
    workflow_ref:
      "EnderKiss/engineering-lab/.github/workflows/deskflow-scan.yml@refs/heads/main",
  };
  assert.ok(allowScanner(c));
  assert.ok(allowScanner({ ...c, event_name: "workflow_dispatch" }));
  for (const patch of [
    { repository_id: "fork" },
    { event_name: "pull_request" },
    { repository_visibility: "private" },
    { workflow_ref: "another" },
    { runner_environment: "self-hosted" },
    { ref: "refs/heads/feature" },
  ])
    assert.ok(!allowScanner({ ...c, ...patch }));
  const privateJob = {
    ...c,
    repository_id: "1512056701",
    repository_visibility: "private",
    workflow_ref:
      "EnderKiss/deskflow-scanner/.github/workflows/scan.yml@refs/heads/main",
  };
  assert.ok(!allowScanner(privateJob));
  assert.ok(allowScanner({ ...privateJob, event_name: "workflow_dispatch" }));
});
test("60 minute SLA alerts respect role, completion, and exact deadline", async (t) => {
  let now = Date.parse("2027-03-01T08:00:00+07:00");
  t.mock.method(Date,"now",()=>now);
  const call = fixture(t);
  const {id:team} = await call("a","createTeam",{name:"IT"});
  await call("b","join",{team});
  await call("a","role",{team,uid:"b",role:"requester"});
  for (const user of ["a","b"]) await call(user,"new",{team,...sample});
  const {due,id} = (await call("a","queue",{team})).tickets[0];
  const soon = (user="a")=>call(user,"queue",{team,state:"soon"});
  now = due - 3600001;
  assert.equal((await soon()).soon,0);
  now++;
  assert.equal((await soon()).tickets.length,2);
  assert.equal((await soon("b")).soon,1);
  await call("a","update",{team,id,version:1,state:"done",note:"ok"});
  now = due;
  assert.equal((await soon()).soon,1);
  now++;
  assert.equal((await soon()).tickets.length,0);
  assert.equal((await soon()).late,1);
});

test("SLA email retries with a stable key, routes to staff and skips duplicates", async(t)=>{
  let now = Date.parse("2027-03-01T08:00:00+07:00");
  t.mock.method(Date,"now",()=>now);
  const config = {};
  const call = fixture(t,config);
  const {id:team} = await call("a","createTeam",{name:"IT"});
  await call("b","join",{team});
  await call("a","role",{team,uid:"b",role:"agent"});
  await call("a","new",{team,...sample});
  const {due,id} = (await call("a","queue",{team})).tickets[0];
  const sent=[];
  t.mock.method(globalThis,"fetch",async(url,opts)=>{
    sent.push({url,key:opts.headers["Idempotency-Key"],...JSON.parse(opts.body)});
    return {ok:sent.length>1};
  });
  now = due - 3500000;
  await call.remind();
  assert.equal(sent.length,0);
  Object.assign(config,{RESEND_API_KEY:"mock",DESKFLOW_FROM:"it@example.test"});
  await call.remind();
  await call.remind();
  await call.remind();
  assert.equal(sent.length,2);
  assert.equal(sent[0].key,sent[1].key);
  assert.deepEqual(sent[0].to,["a@example.test"]);
  assert.equal(sent[0].url,"https://api.resend.com/emails");
  assert.ok(!sent[0].text.includes(sample.details));
  assert.ok((await call("a","detail",{team,id})).events.some(e=>e.actor==="Deskflow SLA"));
  now = Date.parse("2027-03-02T08:00:00+07:00");
  await call("a","new",{team,...sample});
  const next = (await call("a","queue",{team})).tickets[0];
  await call("b","update",{team,id:next.id,version:1,state:"working",note:"ok"});
  now = next.due-1000;
  await call.remind();
  assert.deepEqual(sent.at(-1).to,["b@example.test"]);
});
test("inbox scopes per-user reads, ticket access, SLA transitions and quarantine",async(t)=>{
  let now=Date.parse("2027-03-01T08:00:00+07:00");
  t.mock.method(Date,"now",()=>now);
  const objects=new Map();
  const BUCKET={
    get: k=>objects.has(k) ? {json:async()=>JSON.parse(objects.get(k)),text:async()=>objects.get(k)} : null,
    put: (k,v)=>objects.set(k,v), head:k=>objects.has(k),
    delete:k=>objects.delete(k),
  };
  const call=fixture(t,{BUCKET});
  const {id:team}=await call("a","createTeam",{name:"IT"});
  await call("b","join",{team});
  await assert.rejects(call("b","inbox",{team}),{status:403});
  await call("a","role",{team,uid:"b",role:"requester"});
  await call("a","new",{team,...sample});
  const other=(await call("a","queue",{team})).tickets[0].id;
  assert.equal((await call("b","queue",{team,ticketId:other})).tickets.length,0);
  await call("b","new",{team,...sample});
  const {id,due}=(await call("b","queue",{team})).tickets[0];
  const feed=(who,mark)=>call(who,"inbox",{team,mark}).then(r=>r.items);
  const first=await feed("b");
  assert.equal(first.length,1);
  assert.equal(first[0].id,id);
  assert.equal(first[0].read,false);
  assert.ok((await feed("b",[first[0].key]))[0].read);
  assert.ok((await feed("b"))[0].read);
  assert.ok((await feed("a")).every(row=>!row.read));
  await assert.rejects(feed("b","all"),{status:400});
  now=due-1000;
  assert.ok((await feed("b")).some(row=>row.event==="Sắp đến hạn SLA"));
  now=due+1;
  assert.ok((await feed("b")).some(row=>row.event==="Quá hạn SLA"));
  await call("b","attach",{team,id,name:"a.txt",data:btoa("hello")});
  const file=await call.scan({});
  await call.scan({key:file.key,verdict:"infected"});
  assert.ok((await feed("b")).some(row=>row.event==="Cách ly tệp nguy hiểm"));
  await call("a","update",{team,id,state:"done",note:"closed",version:1});
  const visible=await feed("b");
  assert.ok(!visible.some(row=>row.event.includes("SLA")));
  assert.ok((await feed("b",visible.map(x=>x.key))).every(x=>x.read));
  await call("a","role",{team,uid:"b",role:"blocked"});
  await assert.rejects(feed("b"),{status:403});
});

test("Resend test is admin-only, fixed to signed-in address, and reports provider errors",async(t)=>{
  const config={};
  const call=fixture(t,config);
  const {id:team}=await call("a","createTeam",{name:"IT"});
  await call("b","join",{team});
  await call("a","role",{team,uid:"b",role:"agent"});
  await assert.rejects(call("b","testMail",{team}),{status:403});
  await assert.rejects(call("a","testMail",{team}),{status:503});
  Object.assign(config,{RESEND_API_KEY:"mock",DESKFLOW_FROM:"it@example.test"});
  let ok=false;
  const results=[];
  t.mock.method(globalThis,"fetch",async(url,opts)=>{
    results.push(opts);
    return {ok};
  });
  await assert.rejects(call("a","testMail",{team}),{status:502});
  ok=true;
  assert.ok((await call("a","testMail",{team,to:"someone@example.test"})).sent);
  assert.deepEqual(JSON.parse(results[1].body).to,["a@example.test"]);
  assert.equal(results[0].headers["Idempotency-Key"],results[1].headers["Idempotency-Key"]);
});
