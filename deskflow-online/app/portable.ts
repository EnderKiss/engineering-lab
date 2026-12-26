import { fileBytes, encodedLimit } from "./limits.ts";
import { DeskError, type Snapshot } from "./recovery.ts";
import { valid } from "./calendar.ts";
function check(ok: unknown): asserts ok {
  if (!ok)
    throw new DeskError(
      400,
      "JSON không hợp lệ, sai nhóm hoặc thiếu dữ liệu. Chưa thay đổi nhóm.",
    );
}
const text = (v: unknown, n: number) => typeof v === "string" && v.length <= n;
const num = (v: unknown) =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v < 1e14;
function unique(list: Record<string, unknown>[], key: string) {
  return (
    Array.isArray(list) && new Set(list.map((x) => x[key])).size === list.length
  );
}
// Imported file keys are never accepted as R2 object paths.
export function validateImport(raw: unknown, team: string, uid: string) {
  try {
    const s = raw as Snapshot;
    check(
      [1, 2, 3].includes(s.format) &&
        s.team === team &&
        num(s.at) &&
        (!s.name || text(s.name, 60)),
    );
    const p = s.policy;
    check(
      [p.high, p.normal, p.low].every(
        (n) => num(n) && Number(n) > 0 && Number(n) <= 8760,
      ) &&
        Number(p.high) <= Number(p.normal) &&
        Number(p.normal) <= Number(p.low),
    );
    if (p.calendar != null)
      check(text(p.calendar, 20000) && valid(JSON.parse(String(p.calendar))));
    check(
      unique(s.members, "uid") &&
        unique(s.tickets, "id") &&
        unique(s.events, "id") &&
        unique(s.files, "key"),
    );
    const users = new Set(s.members.map((m) => m.uid)),
      ids = new Set(s.tickets.map((t) => t.id));
    check(s.members.some((m) => m.uid === uid && m.role === "admin"));
    for (const m of s.members)
      check(
        m.team === team &&
          text(m.uid, 256) &&
          m.uid &&
          text(m.email, 320) &&
          /^[^\s@,;<>]+@[^\s@,;<>]+$/.test(String(m.email)) &&
          ["admin", "agent", "requester", "pending", "blocked"].includes(
            String(m.role),
          ) &&
          (m.role === "admin") === (m.uid === uid),
      );
    for (const t of s.tickets)
      check(
        t.team === team &&
          num(t.id) &&
          t.id &&
          num(t.version) &&
          num(t.created) &&
          num(t.updated) &&
          Number(t.updated) >= Number(t.created) &&
          (t.due === null || num(t.due)) &&
          users.has(t.author) &&
          (t.agent === null || users.has(t.agent)) &&
          text(t.subject, 120) &&
          text(t.details, 3000) &&
          text(t.note, 2000) &&
          ["open", "working", "done"].includes(String(t.state)) &&
          ["high", "normal", "low"].includes(String(t.priority)),
      );
    for (const e of s.events)
      check(
        e.team === team &&
          num(e.id) &&
          e.id &&
          num(e.at) &&
          text(e.actor, 320) &&
          text(e.event, 256) &&
          text(e.note, 3000) &&
          (e.ticket === null || ids.has(e.ticket)),
      );
    const counts = new Map<number, number>();
    let total = 0;
    for (const f of s.files) {
      check(
        f.team === team &&
          ids.has(f.ticket) &&
          num(f.size) &&
          Number(f.size) > 0 &&
          Number(f.size) <= fileBytes &&
          num(f.at) &&
          text(f.name, 125) &&
          /^[^\\/\x00-\x1f]+\.(png|jpe?g|pdf|txt)$/i.test(String(f.name)) &&
          typeof f.key === "string" &&
          f.key.startsWith("stage/" + team + "/") &&
          /^[a-f0-9-]{36}$/.test(f.key.slice(("stage/" + team + "/").length)) &&
          !f.data,
      );
      total += Number(f.size);
      counts.set(f.ticket, (counts.get(f.ticket) || 0) + 1);
      check(total <= 128 * 1024 * 1024 && counts.get(f.ticket)! <= 5);
    }
    return s;
  } catch {
    check(false);
  }
}
export async function stage(
  bucket: R2Bucket,
  team: string,
  input: Record<string, unknown>,
) {
  check(typeof input.data === "string" && input.data.length <= encodedLimit);
  let raw = "";
  try {
    raw = atob(input.data);
  } catch {
    check(false);
  }
  check(raw.length > 0 && raw.length === input.size && raw.length <= fileBytes);
  const key = "stage/" + team + "/" + crypto.randomUUID();
  await bucket.put("archive/" + key, input.data);
  return { key };
}
