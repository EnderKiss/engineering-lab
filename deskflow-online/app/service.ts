type User = { userId: string; email: string };
type Data = Record<string, unknown>;
export class DeskError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
function deny(): never {
  throw new DeskError(403, "Bạn không có quyền thực hiện thao tác này.");
}
function invalid(): never {
  throw new DeskError(400, "Dữ liệu không hợp lệ. Kiểm tra lại các trường.");
}
function field(v: unknown, max = 100, empty = false) {
  if (typeof v !== "string" || (!empty && !v.trim()) || v.length > max)
    invalid();
  return v.trim();
}
const active = "('admin','agent','requester')";
export async function execute(db: D1Database, user: User | null, input: Data) {
  if (!user) throw new DeskError(401, "Vui lòng đăng nhập lại.");
  const { userId: uid, email } = user;
  const stmt = (sql: string, ...args: unknown[]) =>
    db.prepare(sql).bind(...args);
  const list = async (sql: string, ...args: unknown[]) =>
    (await stmt(sql, ...args).all()).results;
  const { action } = input;
  if (action === "teams")
    return {
      teams: await list(
        "SELECT id,name,role FROM teams JOIN members ON team=id WHERE uid=? AND role!='blocked' ORDER BY name",
        uid,
      ),
    };
  if (action === "createTeam") {
    const id = crypto.randomUUID();
    await db.batch([
      stmt("INSERT INTO teams(id,name) VALUES(?,?)", id, field(input.name, 60)),
      stmt(
        "INSERT INTO members(team,uid,email,role) VALUES(?,?,?,'admin')",
        id,
        uid,
        email,
      ),
    ]);
    return { id };
  }
  const team = field(input.team, 64);
  if (action === "join") {
    const result = await stmt(
      "INSERT OR IGNORE INTO members(team,uid,email,role) SELECT id,?,?,'pending' FROM teams WHERE id=?",
      uid,
      email,
      team,
    ).run();
    if (!result.meta.changes)
      throw new DeskError(
        409,
        "Mã không tồn tại hoặc bạn đã yêu cầu tham gia.",
      );
    return { id: team };
  }
  const role = await stmt(
    "SELECT role FROM members WHERE team=? AND uid=?",
    team,
    uid,
  ).first<string>("role");
  if (!role || !["admin", "agent", "requester"].includes(role)) deny();
  if (action === "role") {
    if (role !== "admin") deny();
    const next = field(input.role);
    if (!["agent", "requester", "blocked"].includes(next)) invalid();
    const result = await stmt(
      "UPDATE members SET role=? WHERE team=? AND uid=? AND role!='admin'",
      next,
      team,
      field(input.uid, 256),
    ).run();
    if (!result.meta.changes) deny();
    return { ok: true };
  }
  if (action === "new") {
    const priority = field(input.priority);
    if (!["high", "normal", "low"].includes(priority)) invalid();
    const now = Date.now();
    const r = await stmt(
      `INSERT INTO tickets(team,author,subject,details,priority,created,updated)
 SELECT team,uid,?,?,?,?,? FROM members WHERE team=? AND uid=? AND role IN ${active}`,
      field(input.subject, 120),
      field(input.details, 3000),
      priority,
      now,
      now,
      team,
      uid,
    ).run();
    if (!r.meta.changes) deny();
    return { ok: true };
  }
  if (action === "update") {
    if (role === "requester") deny();
    const state = field(input.state),
      note = field(input.note, 2000, state !== "done");
    if (
      !["open", "working", "done"].includes(state) ||
      !Number.isSafeInteger(input.id) ||
      !Number.isSafeInteger(input.version)
    )
      invalid();
    const result = await stmt(
      `UPDATE tickets SET state=?,agent=?,note=?,updated=?,version=version+1
 WHERE team=? AND id=? AND version=? AND EXISTS(SELECT 1 FROM members WHERE team=? AND uid=? AND role IN ('agent','admin'))`,
      state,
      state === "open" ? null : uid,
      note,
      Date.now(),
      team,
      input.id,
      input.version,
      team,
      uid,
    ).run();
    if (!result.meta.changes)
      throw new DeskError(
        409,
        "Phiếu đã thay đổi hoặc không còn khả dụng. Hãy tải lại.",
      );
    return { ok: true };
  }
  if (action !== "queue") invalid();
  const page = Number(input.page ?? 0),
    state = field(input.state ?? "", 12, true),
    q = field(input.q ?? "", 100, true);
  if (
    !Number.isSafeInteger(page) ||
    page < 0 ||
    page > 100000 ||
    !["", "open", "working", "done"].includes(state)
  )
    invalid();
  const where = `FROM tickets t JOIN members m ON m.team=t.team AND m.uid=?
 JOIN members a ON a.team=t.team AND a.uid=t.author
 LEFT JOIN members b ON b.team=t.team AND b.uid=t.agent
 WHERE t.team=? AND (m.role IN ('agent','admin') OR (m.role='requester' AND t.author=m.uid))`;
  const tickets = await list(
    `SELECT t.id,t.subject,t.details,t.state,t.priority,t.version,t.note,t.created,t.updated,a.email author,b.email agent ${where}
 AND (?='' OR t.state=?) AND (?='' OR instr(lower(t.subject||' '||a.email||' #'||t.id),lower(?))>0)
 ORDER BY t.updated DESC,t.id DESC LIMIT 21 OFFSET ?`,
    uid,
    team,
    state,
    state,
    q,
    q,
    page * 20,
  );
  const counts = await list(
    "SELECT state,count(*) n " + where + " GROUP BY state",
    uid,
    team,
  );
  const members =
    role === "admin"
      ? await list(
          "SELECT uid,email,role FROM members WHERE team=? ORDER BY email",
          team,
        )
      : [];
  return {
    role,
    tickets: tickets.slice(0, 20),
    more: tickets.length > 20,
    counts,
    members,
  };
}
