export async function scanQueue(
  db: D1Database,
  bucket: R2Bucket,
  request: { key?: string; verdict?: string; probe?: boolean },
) {
  if (request.key) {
    const { key, verdict } = request;
    if (!["clean", "infected"].includes(verdict || ""))
      throw Error("Invalid result");
    const [r] = await db.batch([
      db
        .prepare(
          "INSERT INTO history(team,ticket,actor,event,note,at) SELECT team,ticket,'ClamAV',?,name,? FROM files WHERE key=? AND scan='pending'",
        )
        .bind(
          verdict === "clean" ? "Quét đạt" : "Cách ly tệp nguy hiểm",
          Date.now(),
          key,
        ),
      db
        .prepare("UPDATE files SET scan=? WHERE key=? AND scan='pending'")
        .bind(verdict, key),
    ]);
    return { accepted: r.meta.changes === 1 };
  }
  const key = await db
    .prepare("SELECT key FROM files WHERE scan='pending' ORDER BY at LIMIT 1")
    .bind()
    .first<string>("key");
  if (request.probe) return { empty: !key };
  if (!key) return { empty: true };
  const item = await bucket.get(key);
  if (!item) throw Error("Missing attachment");
  return { key, data: await item.text() };
}
