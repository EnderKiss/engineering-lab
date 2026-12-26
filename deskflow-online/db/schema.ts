import {
  sqliteTable,
  text,
  integer,
  primaryKey,
  index,
} from "drizzle-orm/sqlite-core";
export const teams = sqliteTable("teams", {
  id: text().primaryKey(),
  name: text().notNull(),
  high: integer().notNull().default(4),
  normal: integer().notNull().default(24),
  calendar: text(),
  low: integer().notNull().default(72),
});
export const members = sqliteTable(
  "members",
  {
    team: text()
      .notNull()
      .references(() => teams.id),
    uid: text().notNull(),
    email: text().notNull(),
    role: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.team, t.uid] }), index("by_user").on(t.uid)],
);
export const tickets = sqliteTable(
  "tickets",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    team: text()
      .notNull()
      .references(() => teams.id),
    author: text().notNull(),
    subject: text().notNull(),
    details: text().notNull(),
    priority: text().notNull(),
    state: text().notNull().default("open"),
    agent: text(),
    note: text().notNull().default(""),
    version: integer().notNull().default(1),
    created: integer().notNull(),
    updated: integer().notNull(),
    due: integer(),
    mutation: text(),
  },
  (t) => [
    index("queue").on(t.team, t.updated),
    index("mine").on(t.team, t.author),
  ],
);
export const history = sqliteTable(
  "history",
  {
    id: integer().primaryKey({ autoIncrement: true }),
    team: text().notNull(),
    ticket: integer(),
    actor: text().notNull(),
    event: text().notNull(),
    note: text().notNull().default(""),
    at: integer().notNull(),
  },
  (t) => [index("history_by_ticket").on(t.team, t.ticket, t.id)],
);
export const files = sqliteTable(
  "files",
  {
    key: text().primaryKey(),
    team: text().notNull(),
    ticket: integer().notNull(),
    name: text().notNull(),
    scan: text().notNull().default("pending"),
    size: integer().notNull(),
    at: integer().notNull(),
  },
  (t) => [index("files_by_ticket").on(t.team, t.ticket)],
);
export const snapshots = sqliteTable(
  "snapshots",
  {
    key: text().primaryKey(),
    team: text().notNull(),
    at: integer().notNull(),
    kind: text().notNull().default("manual"),
    total: integer().notNull(),
  },
  (t) => [index("backup_by_team").on(t.team, t.at)],
);
