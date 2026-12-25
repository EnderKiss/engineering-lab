import { DatabaseSync } from "node:sqlite";
export const states = ["Open", "Working", "Resolved"];
export const levels = ["High", "Medium", "Low"];
export function openStore(path = ":memory:") {
  const db = new DatabaseSync(path);
  db.exec(`CREATE TABLE IF NOT EXISTS tickets(
 id INTEGER PRIMARY KEY, title TEXT NOT NULL, owner TEXT NOT NULL,
 priority TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'Open',
 version INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL)`);
  const insert = db.prepare(
    "INSERT INTO tickets(title,owner,priority,created) VALUES(?,?,?,?)",
  );
  const lookup = db.prepare("SELECT * FROM tickets WHERE id=?");
  function requireValid(valid) {
    if (!valid)
      throw Object.assign(new Error("Invalid ticket data"), { status: 400 });
  }
  return {
    close: () => db.close(),
    list: () => db.prepare("SELECT * FROM tickets ORDER BY id DESC").all(),
    create({ title, owner, priority } = {}) {
      for (const [v, max] of [
        [title, 100],
        [owner, 32],
      ])
        requireValid(
          typeof v === "string" && v.trim().length && v.trim().length <= max,
        );
      requireValid(levels.includes(priority));
      return lookup.get(
        insert.run(title.trim(), owner.trim(), priority, Date.now())
          .lastInsertRowid,
      );
    },
    move(id, { status, version }) {
      requireValid(
        states.includes(status) &&
          Number.isSafeInteger(version) &&
          Number.isSafeInteger(id),
      );
      const row = db
        .prepare(
          "UPDATE tickets SET status=?,version=version+1 WHERE id=? AND version=? RETURNING *",
        )
        .get(status, id, version);
      if (!row) {
        if (!lookup.get(id))
          throw Object.assign(new Error("Ticket not found"), { status: 404 });
        throw Object.assign(
          new Error("Another tab updated this ticket. Refresh and retry."),
          { status: 409 },
        );
      }
      return row;
    },
  };
}
