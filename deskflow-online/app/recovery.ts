import { standard } from "./calendar.ts";
type Row = Record<string, unknown>;
type Snapshot = {
  team: string;
  at: number;
  format: number;
  policy: Row;
  members: Row[];
  events: Row[];
  files: (Row & { key: string; data?: string; ticket: number })[];
  tickets: Row[];
  name?: string;
};
export class DeskError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export async function snapshot(
  db: D1Database,
  bucket: R2Bucket,
  team: string,
  kind: "manual" | "auto" | "safety",
  email: string,
) {
  const key = "backups/" + team + "/" + crypto.randomUUID();
  const at = Date.now();
  const [ts, fs, hs, ms, settings] = await db.batch<Row>(
    ["tickets", "files", "history", "members", "teams"].map((table) =>
      db
        .prepare(
          "SELECT * FROM " +
            table +
            " WHERE " +
            (table === "teams" ? "id" : "team") +
            "=?",
        )
        .bind(team),
    ),
  );
  const { name, high, normal, low, calendar } = settings.results[0];
  if (fs.results.reduce((n, f) => n + Number(f.size), 0) > 128 * 1024 * 1024)
    throw new DeskError(413, "Tổng tệp vượt giới hạn sao lưu 128 MiB.");
  const files = [];
  for (const file of fs.results) {
    const archive = "archive/" + file.key;
    if (bucket.head && (await bucket.head(archive))) {
      files.push(file);
      continue;
    }
    const obj = await bucket.get(String(file.key));
    if (!obj) throw new DeskError(409, "Thiếu tệp gốc. Dừng sao lưu.");
    await bucket.put(archive, await obj.text());
    files.push(file);
  }
  const copy = {
    format: 3,
    team,
    at,
    name,
    policy: { high, normal, low, calendar },
    tickets: ts.results,
    files,
    events: hs.results,
    members: ms.results,
  };
  await bucket.put(key, JSON.stringify(copy));
  const commands = [
    db
      .prepare(
        "INSERT INTO snapshots(key,team,at,total,kind) VALUES(?,?,?,?,?)",
      )
      .bind(key, team, at, ts.results.length, kind),
  ];
  if (kind !== "auto")
    commands.push(
      db
        .prepare(
          "INSERT INTO history(team,actor,event,note,at) VALUES(?,?,?,?,?)",
        )
        .bind(
          team,
          email,
          kind === "manual" ? "Tạo bản sao lưu" : "Sao lưu trước khôi phục",
          ts.results.length + " phiếu",
          at,
        ),
    );
  await db.batch(commands);
  // Keep manual and safety copies. Compact same-day automatic copies only.
  if (kind === "auto") {
    const day = Math.floor((at + 25200000) / 86400000) * 86400000 - 25200000;
    const old = await db
      .prepare(
        "SELECT key FROM snapshots WHERE team=? AND kind='auto' AND at>=? AND at<?",
      )
      .bind(team, day, at)
      .all<{ key: string }>();
    for (const item of old.results) {
      await db
        .prepare("DELETE FROM snapshots WHERE team=? AND key=? AND kind='auto'")
        .bind(team, item.key)
        .run();
      await bucket.delete(item.key);
    }
  }
  return copy;
}
export async function recover(
  db: D1Database,
  bucket: R2Bucket,
  team: string,
  uid: string,
  email: string,
  snap: Snapshot,
) {
  if (
    ![1, 2, 3].includes(snap.format) ||
    snap.team !== team ||
    !snap.members.some((m) => m.uid === uid && m.role === "admin")
  )
    throw new DeskError(
      409,
      "Bản sao không thuộc nhóm hoặc quản trị viên hiện tại.",
    );
  const before = await snapshot(db, bucket, team, "safety", email);
  const sql = (q: string, ...args: unknown[]) => db.prepare(q).bind(...args);
  const commands: D1PreparedStatement[] = [];
  // Abort the whole batch if ticket, membership or history changes raced the safety copy.
  const max = Math.max(0, ...before.events.map((e) => Number(e.id)));
  commands.push(
    sql(
      "SELECT CASE WHEN (SELECT count(*) FROM history WHERE team=? AND id>?)=1 AND (SELECT count(*) FROM members WHERE team=?)=? THEN 1 ELSE json('conflict') END",
      team,
      max,
      team,
      before.members.length,
    ),
  );
  const versions = new Map(
    before.tickets.map((t) => [t.id, Number(t.version)]),
  );
  const fresh = snap.tickets.map((t) => ({
    ...t,
    version: Math.max(Number(t.version), versions.get(t.id) || 0) + 1,
    mutation: null,
  }));
  const files = [];
  for (const f of snap.files) {
    const { data, ...row } = f;
    const key = "files/" + team + "/" + crypto.randomUUID();
    await bucket.put(key, await readPayload(bucket, f));
    files.push({ ...row, key, scan: "pending" });
  }
  // Each JSON parameter stays below D1's per-value limit. No input supplies SQL identifiers.
  function replace(table: string, columns: string, rows: Row[]) {
    commands.push(sql("DELETE FROM " + table + " WHERE team=?", team));
    const keys = columns.split(",");
    const query =
      "INSERT INTO " +
      table +
      " (" +
      columns +
      ") SELECT " +
      keys.map((k) => "json_extract(value,'$." + k + "')").join(",") +
      " FROM json_each(?)";
    let chunk: Row[] = [],
      size = 0;
    for (const row of rows) {
      if (row.team !== team)
        throw new DeskError(409, "Dữ liệu nhóm không hợp lệ.");
      const bytes = new TextEncoder().encode(JSON.stringify(row)).length;
      if (size + bytes > 180000 && chunk.length) {
        commands.push(sql(query, JSON.stringify(chunk)));
        chunk = [];
        size = 0;
      }
      chunk.push(row);
      size += bytes;
    }
    if (chunk.length) commands.push(sql(query, JSON.stringify(chunk)));
  }
  replace("members", "team,uid,email,role", snap.members);
  replace(
    "tickets",
    "id,team,author,subject,details,priority,state,agent,note,version,created,updated,due,mutation",
    fresh,
  );
  replace("files", "key,team,ticket,name,size,at,scan", files);
  replace("history", "id,team,ticket,actor,event,note,at", snap.events);
  const p = snap.policy;
  commands.push(
    sql(
      "UPDATE teams SET name=?,high=?,normal=?,low=?,calendar=? WHERE id=?",
      snap.name || before.name,
      p.high,
      p.normal,
      p.low,
      p.calendar ?? JSON.stringify(standard),
      team,
    ),
  );
  commands.push(
    sql(
      "INSERT INTO history(team,actor,event,note,at) VALUES(?,?,?,?,?)",
      team,
      email,
      "Khôi phục toàn nhóm",
      new Date(snap.at).toISOString(),
      Date.now(),
    ),
  );
  try {
    await db.batch(commands);
  } catch {
    throw new DeskError(
      409,
      "Không thể khôi phục đồng bộ. Tải lại để kiểm tra dữ liệu mới.",
    );
  }
}
export type { Snapshot };
export async function readPayload(
  bucket: R2Bucket,
  file: Snapshot["files"][number],
) {
  if (file.data) return file.data;
  const blob = await bucket.get("archive/" + file.key);
  if (!blob)
    throw new DeskError(
      409,
      "Thiếu nội dung tệp. Không thay thế dữ liệu hiện có.",
    );
  const encoded = await blob.text();
  if (file.key.startsWith("stage/")) {
    const bytes = atob(encoded);
    const ext = String(file.name).toLowerCase().split(".").pop();
    if (
      bytes.length !== file.size ||
      !(ext === "pdf"
        ? bytes.startsWith("%PDF-")
        : ext === "png"
          ? bytes.startsWith("\x89PNG\r\n\x1a\n")
          : ext === "txt"
            ? !bytes.includes("\0")
            : bytes.startsWith("\xff\xd8\xff"))
    )
      throw new DeskError(
        400,
        "Kích thước hoặc định dạng tệp trong bản sao không khớp.",
      );
  }
  return encoded;
}
export function exportJson(
  bucket: R2Bucket,
  snap: Snapshot,
  clean: Set<unknown>,
) {
  // Backpressure keeps at most one encoded attachment in the response buffer.
  const encoder = new TextEncoder();
  const { files, ...head } = snap;
  let index = -1;
  return new Response(
    new ReadableStream<Uint8Array>({
      async pull(out) {
        if (index === -1) {
          out.enqueue(
            encoder.encode(JSON.stringify(head).slice(0, -1) + ',"files":['),
          );
          index++;
          return;
        }
        if (index === files.length) {
          out.enqueue(encoder.encode("]}"));
          out.close();
          return;
        }
        const f = files[index];
        const data = clean.has(f.key) ? await readPayload(bucket, f) : "";
        out.enqueue(
          encoder.encode((index ? "," : "") + JSON.stringify({ ...f, data })),
        );
        index++;
      },
    }),
    {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": 'attachment; filename="deskflow.json"',
        "Cache-Control": "no-store",
      },
    },
  );
}
