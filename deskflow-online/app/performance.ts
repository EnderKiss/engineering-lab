type Ticket = {
  created: number;
  updated: number;
  due: number;
  state: string;
  priority: string;
  agent: string | null;
};
const day = 86400000,
  offset = 7 * 3600000;
export function windowStart(now: number, days: number) {
  return (Math.floor((now + offset) / day) - days + 1) * day - offset;
}
function metrics(rows: Ticket[]) {
  const complete = rows.length;
  const onTime = rows.filter((t) => t.updated <= t.due).length;
  return {
    complete,
    onTime,
    rate: complete ? Math.round((onTime * 1000) / complete) / 10 : null,
    mean: complete
      ? Math.round(
          rows.reduce((n, t) => n + t.updated - t.created, 0) /
            60000 /
            complete,
        )
      : null,
  };
}
export function performanceReport(rows: Ticket[], now: number, days: number) {
  const from = windowStart(now, days);
  const closed = rows.filter(
    (t) => t.state === "done" && t.updated >= from && t.updated <= now,
  );
  const backlog = rows.filter((t) => t.state !== "done");
  const span = days === 90 ? 6 : 1;
  const timeline = Array.from({ length: days / span }, (_, i) => ({
    at: from + i * span * day,
    created: 0,
    completed: 0,
  }));
  for (const t of rows)
    if (t.created >= from && t.created <= now)
      timeline[Math.floor((t.created - from) / day / span)].created++;
  for (const t of closed)
    timeline[Math.floor((t.updated - from) / day / span)].completed++;
  const agents = new Map<string, Ticket[]>();
  for (const t of closed) {
    const label = t.agent || "Chưa phân công";
    if (!agents.has(label)) agents.set(label, []);
    agents.get(label)!.push(t);
  }
  return {
    from,
    now,
    span,
    timeline,
    ...metrics(closed),
    created: timeline.reduce((sum, t) => sum + t.created, 0),
    open: backlog.length,
    late: backlog.filter((t) => now > t.due).length,
    agents: Array.from(agents, ([label, batch]) => ({
      label,
      ...metrics(batch),
    })).sort((a, b) => b.complete - a.complete),
    priorities: ["high", "normal", "low"].map((label) => ({
      label,
      ...metrics(closed.filter((t) => t.priority === label)),
    })),
  };
}
