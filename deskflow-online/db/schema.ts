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
  },
  (t) => [
    index("queue").on(t.team, t.updated),
    index("mine").on(t.team, t.author),
  ],
);
