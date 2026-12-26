import { deadline } from "./mail.ts";
import { warningWindow } from "./limits.ts";
import { DeskError } from "./recovery.ts";

type Notice = { key: string; id: number; subject: string; event: string; at: number };

export async function inbox(
  db: D1Database, bucket: R2Bucket, team: string, uid: string, mark: unknown,
) {
  const now = Date.now();
  const scope = `JOIN members m ON m.team=t.team AND m.uid=?
    WHERE t.team=? AND (m.role IN ('admin','agent') OR (m.role='requester' AND t.author=m.uid))`;
  const { results } = await db.prepare(`
    SELECT 'h:'||h.id||':'||h.at AS key,t.id,t.subject,h.event,h.at
    FROM history h JOIN tickets t ON t.id=h.ticket AND t.team=h.team
    ${scope} AND h.actor!='Deskflow SLA'
    UNION ALL
    SELECT 'd:'||t.id||':'||${deadline}||':'||(${deadline}<?),t.id,t.subject,
      CASE WHEN ${deadline}<? THEN 'Quá hạn SLA' ELSE 'Sắp đến hạn SLA' END,
      CASE WHEN ${deadline}<? THEN ${deadline} ELSE ${deadline}-? END
    FROM tickets t ${scope}
    AND t.state!='done' AND ${deadline}<=?
    ORDER BY at DESC,key DESC LIMIT 50
  `).bind(uid,team,now,now,now,warningWindow,uid,team,now+warningWindow).all<Notice>();
  const path = "inbox/" + encodeURIComponent(team) + "/" + encodeURIComponent(uid);
  if (mark !== undefined && (!Array.isArray(mark) || mark.length > 50 ||
    mark.some(key => typeof key !== "string" || key.length > 100)))
    throw new DeskError(400, "Danh sách thông báo không hợp lệ.");
  for (let i = 0; i < 3; i++) {
    const object = await bucket.get(path);
    const seen = new Set<string>(object ? await object.json<string[]>() : []);
    const items = results.map(row => ({
      ...row, read: seen.has(row.key) || (Array.isArray(mark) && mark.includes(row.key)),
    }));
    if (Array.isArray(mark) && items.some(row => row.read && !seen.has(row.key))) {
      const read = items.filter(row => row.read).map(row => row.key);
      const saved = await bucket.put(path, JSON.stringify(read), {
        onlyIf: object ? { etagMatches: object.etag } : { etagDoesNotMatch: "*" },
      });
      if (!saved) continue;
    }
    return { items };
  }
  throw new DeskError(409, "Thông báo vừa thay đổi. Hãy thử lại.");
}
