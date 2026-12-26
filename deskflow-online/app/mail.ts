import { warningWindow } from "./limits.ts";

export const deadline =
  "coalesce(t.due,t.created+3600000*(case t.priority when 'high' then 4 when 'normal' then 24 else 72 end))";
export const heartbeat = "status/scheduled-scan";
export const home = "https://deskflow-enderkiss.stellarpear256.chatgpt.site/";

export async function sendMail(
  config: Cloudflare.Env, recipient: string, subject: string, text: string, key: string,
) {
  if (!config.RESEND_API_KEY || !config.DESKFLOW_FROM) return false;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + config.RESEND_API_KEY,
        "Content-Type": "application/json",
        "Idempotency-Key": key,
      },
      body: JSON.stringify({ from: config.DESKFLOW_FROM, to: [recipient], subject, text }),
      signal: AbortSignal.timeout(4000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

// Only the verified scanner probe can start this bounded batch.
export async function remind(db: D1Database, config: Cloudflare.Env) {
  if (!config.RESEND_API_KEY || !config.DESKFLOW_FROM) return;
  const now = Date.now();
  const { results } = await db.prepare(`
    SELECT t.team,t.id,${deadline} AS expires,
      coalesce(m.email,(SELECT email FROM members WHERE team=t.team AND role='admin' ORDER BY uid LIMIT 1)) recipient
    FROM tickets t LEFT JOIN members m ON m.team=t.team AND m.uid=t.agent AND m.role IN ('admin','agent')
    WHERE t.state!='done' AND ${deadline} BETWEEN ? AND ?
      AND NOT EXISTS (SELECT 1 FROM history h WHERE h.team=t.team AND h.ticket=t.id
        AND h.actor='Deskflow SLA' AND h.event='Resend đã tiếp nhận' AND h.at>=${deadline}-?)
    ORDER BY expires,t.id LIMIT 5`).bind(now,now+warningWindow,warningWindow)
    .all<{team:string; id:number; expires:number; recipient:string}>();
  for (const row of results) {
    if (!row.recipient || row.expires < Date.now()) continue;
    const date = new Date(row.expires).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
    const ok = await sendMail(config, row.recipient,
      "Deskflow · Sắp đến hạn SLA #" + row.id,
      "Phiếu #" + row.id + " đến hạn lúc " + date + " (giờ Việt Nam). Đăng nhập để xử lý: " + home,
      "sla-" + row.team + "-" + row.id + "-" + row.expires);
    if (ok) await db.prepare(
      "INSERT INTO history(team,ticket,actor,event,note,at) VALUES(?,?,'Deskflow SLA','Resend đã tiếp nhận',?,?)"
    ).bind(row.team,row.id,"Nhắc hạn " + date,Date.now()).run();
  }
}
