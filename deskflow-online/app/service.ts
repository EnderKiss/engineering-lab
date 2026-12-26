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
export async function execute(
  db: D1Database,
  user: User | null,
  input: Data,
  config: Cloudflare.Env = {},
) {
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
  const now = Date.now(),
    mutation = crypto.randomUUID();
  const log = (event: string, note = "", ticket: number | null = null) =>
    stmt(
      "INSERT INTO history(team,ticket,actor,event,note,at) VALUES(?,?,?,?,?,?)",
      team,
      ticket,
      email,
      event,
      note,
      now,
    );
  const changed = (event: string) =>
    stmt(
      "INSERT INTO history(team,ticket,actor,event,note,at) SELECT team,id,?,?,note,? FROM tickets WHERE team=? AND mutation=?",
      email,
      event,
      now,
      team,
      mutation,
    );
  const policy = (
    await list("SELECT high,normal,low FROM teams WHERE id=?", team)
  )[0] as Record<string, number>;
  const bucket = config.BUCKET;
  const deadline =
    "coalesce(t.due,t.created+3600000*(case t.priority when 'high' then 4 when 'normal' then 24 else 72 end))";
  if (action === "admin") {
    if (role !== "admin") deny();
    return {
      policy,
      automatic: !!(config.RESEND_API_KEY && config.DESKFLOW_FROM),
      events: await list(
        "SELECT * FROM history WHERE team=? ORDER BY id DESC LIMIT 100",
        team,
      ),
      backups: await list(
        "SELECT * FROM snapshots WHERE team=? ORDER BY at DESC LIMIT 25",
        team,
      ),
    };
  }
  if (action === "sla") {
    if (role !== "admin") deny();
    const hours = ["high", "normal", "low"].map((k) => Number(input[k]));
    if (
      hours.some((n) => !Number.isInteger(n) || n < 1 || n > 8760) ||
      hours[0] > hours[1] ||
      hours[1] > hours[2]
    )
      throw new DeskError(400, "Nhập số giờ tăng dần từ 1 đến 8.760.");
    await db.batch([
      stmt("UPDATE teams SET high=?,normal=?,low=? WHERE id=?", ...hours, team),
      log("Thay đổi SLA", hours.join(" / ") + " giờ"),
    ]);
    return { ok: true };
  }
  if (["detail", "attach", "download"].includes(String(action))) {
    const id = Number(input.id);
    if (!Number.isSafeInteger(id)) invalid();
    const ticket = (
      await list(
        "SELECT id FROM tickets WHERE team=? AND id=? AND (author=? OR ? IN ('admin','agent'))",
        team,
        id,
        uid,
        role,
      )
    )[0];
    if (!ticket) deny();
    const files = await list(
      "SELECT key,name,size FROM files WHERE team=? AND ticket=? ORDER BY at",
      team,
      id,
    );
    if (action === "detail")
      return {
        files,
        events: await list(
          "SELECT * FROM history WHERE team=? AND ticket=? ORDER BY id DESC LIMIT 100",
          team,
          id,
        ),
      };
    if (!bucket) throw new DeskError(503, "Kho tệp chưa sẵn sàng.");
    if (action === "download") {
      const file = files.find((f) => f.key === input.key);
      if (!file) deny();
      const obj = await bucket.get(String(file.key));
      if (!obj) throw new DeskError(404, "Không tìm thấy tệp.");
      return { data: await obj.text() };
    }
    const name = field(input.name, 125);
    if (!/^[^\\/\x00-\x1f]+\.(png|jpe?g|pdf|txt)$/i.test(name)) invalid();
    const data = field(input.data, 2796204);
    let bytes = "";
    try {
      bytes = atob(data);
    } catch {
      invalid();
    }
    const ext = name.toLowerCase().split(".").pop();
    if (
      !bytes.length ||
      bytes.length > 2097152 ||
      !(ext === "pdf"
        ? bytes.startsWith("%PDF-")
        : ext === "png"
          ? bytes.startsWith("\x89PNG\r\n\x1a\n")
          : ext === "txt"
            ? !bytes.includes("\0")
            : bytes.startsWith("\xff\xd8\xff"))
    )
      throw new DeskError(400, "Tệp rỗng, quá lớn hoặc không đúng định dạng.");
    const key = "files/" + team + "/" + mutation;
    await bucket.put(key, data);
    try {
      const [r] = await db.batch([
        stmt(
          `INSERT INTO files(key,team,ticket,name,size,at) SELECT ?,?,?,?,?,? WHERE (SELECT count(*) FROM files WHERE team=? AND ticket=?)<5`,
          key,
          team,
          id,
          name,
          bytes.length,
          now,
          team,
          id,
        ),
        stmt(
          "INSERT INTO history(team,ticket,actor,event,note,at) SELECT team,ticket,?,?,name,at FROM files WHERE key=?",
          email,
          "Đính kèm tệp",
          key,
        ),
      ]);
      if (!r.meta.changes) throw new DeskError(409, "Tối đa 5 tệp mỗi phiếu.");
    } catch (e) {
      await bucket.delete(key);
      throw e;
    }
    return { ok: true };
  }
  if (["backup", "export", "restore"].includes(String(action))) {
    if (role !== "admin") deny();
    if (!bucket) throw new DeskError(503, "Kho sao lưu chưa sẵn sàng.");
    if (action === "backup") {
      const key = "backups/" + team + "/" + mutation;
      const [tickets, files, events, members] = await db.batch<
        Record<string, unknown>
      >([
        stmt("SELECT * FROM tickets WHERE team=?", team),
        stmt("SELECT * FROM files WHERE team=?", team),
        stmt("SELECT * FROM history WHERE team=?", team),
        stmt("SELECT * FROM members WHERE team=?", team),
      ]);
      if (
        files.results.reduce((n, f) => n + Number(f.size), 0) >
        12 * 1024 * 1024
      )
        throw new DeskError(413, "Tổng tệp vượt giới hạn sao lưu 12 MB.");
      const copies = [];
      for (const file of files.results) {
        const obj = await bucket.get(String(file.key));
        if (!obj) throw new DeskError(409, "Thiếu tệp gốc. Dừng sao lưu.");
        copies.push({ ...file, data: await obj.text() });
      }
      const snapshot = {
        format: 1,
        team,
        at: now,
        policy,
        tickets: tickets.results,
        files: copies,
        events: events.results,
        members: members.results,
      };
      await bucket.put(key, JSON.stringify(snapshot));
      await db.batch([
        stmt(
          "INSERT INTO snapshots(key,team,at,total) VALUES(?,?,?,?)",
          key,
          team,
          now,
          tickets.results.length,
        ),
        log("Tạo bản sao lưu", tickets.results.length + " phiếu"),
      ]);
      return { ok: true };
    }
    const key = field(input.key, 150);
    if (
      !(
        await list(
          "SELECT key FROM snapshots WHERE team=? AND key=?",
          team,
          key,
        )
      ).length
    )
      deny();
    const object = await bucket.get(key);
    if (!object) throw new DeskError(404, "Không tìm thấy bản sao.");
    if (action === "export") {
      await log("Tải bản sao lưu").run();
      return new Response(object.body, {
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": 'attachment; filename="deskflow.json"',
          "Cache-Control": "no-store",
        },
      });
    }
    const snap = await object.json<{
      team: string;
      at: number;
      tickets: Record<string, unknown>[];
      files: { ticket: number; key: string; data: string }[];
    }>();
    const id = Number(input.id),
      old = snap.tickets.find((t) => t.id === id);
    if (snap.team !== team || !old || !Number.isInteger(input.version))
      throw new DeskError(
        400,
        "Phiếu không có trong bản sao hoặc thiếu phiên bản hiện tại.",
      );
    if (
      !(
        await list(
          "SELECT id FROM tickets WHERE team=? AND id=? AND version=?",
          team,
          id,
          input.version,
        )
      ).length
    )
      throw new DeskError(409, "Phiếu đã thay đổi. Hãy tải lại.");
    for (const file of snap.files.filter((f) => f.ticket === id))
      await bucket.put(file.key, file.data);
    const [row] = await db.batch([
      stmt(
        "UPDATE tickets SET state=?,agent=?,note=?,updated=?,due=?,version=version+1,mutation=? WHERE team=? AND id=? AND version=?",
        old.state,
        old.agent,
        old.note,
        old.updated,
        old.due,
        mutation,
        team,
        id,
        input.version,
      ),
      changed("Khôi phục từ " + new Date(snap.at).toISOString()),
    ]);
    if (!row.meta.changes)
      throw new DeskError(409, "Phiếu đã thay đổi. Hãy tải lại.");
    return { ok: true };
  }
  if (action === "role") {
    if (role !== "admin") deny();
    const next = field(input.role);
    if (!["agent", "requester", "blocked"].includes(next)) invalid();
    const [result] = await db.batch([
      stmt(
        "UPDATE members SET role=? WHERE team=? AND uid=? AND role!='admin'",
        next,
        team,
        field(input.uid, 256),
      ),
      stmt(
        "INSERT INTO history(team,actor,event,note,at) SELECT team,?,?,email||' · '||role,? FROM members WHERE team=? AND uid=? AND role!='admin'",
        email,
        "Đổi quyền thành viên",
        now,
        team,
        input.uid,
      ),
    ]);
    if (!result.meta.changes) deny();
    return { ok: true };
  }
  if (action === "new") {
    const priority = field(input.priority);
    if (!["high", "normal", "low"].includes(priority)) invalid();
    const [r] = await db.batch([
      stmt(
        `INSERT INTO tickets(team,author,subject,details,priority,created,updated,due,mutation)
 SELECT team,uid,?,?,?,?,?,?,? FROM members WHERE team=? AND uid=? AND role IN ${active}`,
        field(input.subject, 120),
        field(input.details, 3000),
        priority,
        now,
        now,
        now + policy[priority] * 3600000,
        mutation,
        team,
        uid,
      ),
      changed("Tạo phiếu"),
    ]);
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
    const [result] = await db.batch([
      stmt(
        `UPDATE tickets SET state=?,agent=?,note=?,updated=?,mutation=?,version=version+1
 WHERE team=? AND id=? AND version=? AND EXISTS(SELECT 1 FROM members WHERE team=? AND uid=? AND role IN ('agent','admin'))`,
        state,
        state === "open" ? null : uid,
        note,
        now,
        mutation,
        team,
        input.id,
        input.version,
        team,
        uid,
      ),
      changed(
        state === "done"
          ? "Đã xong"
          : state === "working"
            ? "Đang xử lý"
            : "Mở lại",
      ),
    ]);
    if (!result.meta.changes)
      throw new DeskError(
        409,
        "Phiếu đã thay đổi hoặc không còn khả dụng. Hãy tải lại.",
      );
    const recipient = (
      await list(
        "SELECT m.email FROM members m JOIN tickets t ON t.author=m.uid AND t.team=m.team WHERE t.team=? AND t.id=? AND m.role IN ('admin','agent','requester')",
        team,
        input.id,
      )
    )[0]?.email;
    if (!recipient) return { ok: true };
    const subject = "Deskflow · Phiếu #" + input.id;
    const text =
      "Phiếu #" +
      input.id +
      " đã được cập nhật. Đăng nhập để xem chi tiết: https://deskflow-enderkiss.stellarpear256.chatgpt.site/";
    const draft =
      "mailto:" +
      encodeURIComponent(String(recipient)) +
      "?subject=" +
      encodeURIComponent(subject) +
      "&body=" +
      encodeURIComponent(text);
    if (!config.RESEND_API_KEY || !config.DESKFLOW_FROM) return { draft };
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + config.RESEND_API_KEY,
          "Content-Type": "application/json",
          "Idempotency-Key": mutation,
        },
        body: JSON.stringify({
          from: config.DESKFLOW_FROM,
          to: [recipient],
          subject,
          text,
        }),
        signal: AbortSignal.timeout(6000),
      });
      if (response.ok) return { sent: true };
    } catch {}
    return { draft, failed: true };
  }
  if (action !== "queue") invalid();
  const page = Number(input.page ?? 0),
    state = field(input.state ?? "", 12, true),
    q = field(input.q ?? "", 100, true);
  if (
    !Number.isSafeInteger(page) ||
    page < 0 ||
    page > 100000 ||
    !["", "open", "working", "done", "late"].includes(state)
  )
    invalid();
  const where = `FROM tickets t JOIN members m ON m.team=t.team AND m.uid=?
 JOIN members a ON a.team=t.team AND a.uid=t.author
 LEFT JOIN members b ON b.team=t.team AND b.uid=t.agent
 WHERE t.team=? AND (m.role IN ('agent','admin') OR (m.role='requester' AND t.author=m.uid))`;
  const tickets = await list(
    `SELECT t.id,${deadline} due,t.subject,t.details,t.state,t.priority,t.version,t.note,t.created,t.updated,a.email author,b.email agent ${where}
 AND (?='' OR t.state=? OR (?='late' AND t.state!='done' AND ${deadline}<?)) AND (?='' OR instr(lower(t.subject||' '||a.email||' #'||t.id),lower(?))>0)
 ORDER BY t.updated DESC,t.id DESC LIMIT 21 OFFSET ?`,
    uid,
    team,
    state,
    state,
    state,
    now,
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
    late: (
      await list(
        "SELECT count(*) n " +
          where +
          " AND t.state!='done' AND " +
          deadline +
          "<?",
        uid,
        team,
        now,
      )
    )[0].n,
    tickets: tickets.slice(0, 20),
    more: tickets.length > 20,
    counts,
    members,
  };
}
