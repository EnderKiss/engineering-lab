const bundled = {
  updated: "2026-12-26",
  dates: [
    "2026-01-01",
    "2026-01-02",
    "2026-02-16",
    "2026-02-17",
    "2026-02-18",
    "2026-02-19",
    "2026-02-20",
    "2026-04-26",
    "2026-04-27",
    "2026-04-30",
    "2026-05-01",
    "2026-08-31",
    "2026-09-01",
    "2026-09-02",
    "2026-11-24",
    "2027-01-01",
    "2027-02-04",
    "2027-02-05",
    "2027-02-06",
    "2027-02-07",
    "2027-02-08",
    "2027-02-09",
    "2027-02-10",
    "2027-04-16",
    "2027-04-30",
    "2027-05-01",
    "2027-05-03",
    "2027-09-02",
    "2027-09-03",
    "2027-11-24",
    "2028-01-01",
    "2028-01-03",
    "2028-01-24",
    "2028-01-25",
    "2028-01-26",
    "2028-01-27",
    "2028-01-28",
    "2028-01-29",
    "2028-04-04",
    "2028-04-30",
    "2028-05-01",
    "2028-05-02",
    "2028-09-01",
    "2028-09-02",
    "2028-09-04",
    "2028-11-24",
    "2029-01-01",
    "2029-02-12",
    "2029-02-13",
    "2029-02-14",
    "2029-02-15",
    "2029-02-16",
    "2029-04-23",
    "2029-04-30",
    "2029-05-01",
    "2029-09-02",
    "2029-09-03",
    "2029-09-04",
    "2029-11-24",
    "2029-11-26",
    "2030-01-01",
    "2030-01-31",
    "2030-02-01",
    "2030-02-02",
    "2030-02-03",
    "2030-02-04",
    "2030-02-05",
    "2030-02-06",
    "2030-04-12",
    "2030-04-30",
    "2030-05-01",
    "2030-09-02",
    "2030-09-03",
    "2030-11-24",
    "2030-11-25",
    "2031-01-01",
    "2031-01-21",
    "2031-01-22",
    "2031-01-23",
    "2031-01-24",
    "2031-01-25",
    "2031-01-26",
    "2031-01-27",
    "2031-04-01",
    "2031-04-30",
    "2031-05-01",
    "2031-09-01",
    "2031-09-02",
    "2031-11-24",
  ],
};
const source =
  "https://raw.githubusercontent.com/EnderKiss/engineering-lab/main/calendar/vn.json";
export function isFeed(doc: typeof bundled) {
  return (
    typeof doc?.updated === "string" &&
    /^20\d\d-\d\d-\d\d$/.test(doc.updated) &&
    Array.isArray(doc.dates) &&
    doc.dates.length >= 48 &&
    doc.dates.length <= 210 &&
    doc.dates.every(
      (d) =>
        typeof d === "string" &&
        /^20\d\d-\d\d-\d\d$/.test(d) &&
        Number.isFinite(Date.parse(d)) &&
        new Date(d).toISOString().startsWith(d),
    )
  );
}
let memory: { doc: typeof bundled; checked: number } | undefined;
export async function holidays(bucket?: R2Bucket) {
  if (!bucket) return bundled;
  const now = Date.now(),
    key = "calendar/vn.json";
  if (memory && memory.checked + 3600000 > now) return memory.doc;
  let doc = bundled;
  try {
    const cached = await (
      await bucket.get(key)
    )?.json<{ doc: typeof bundled; checked: number }>();
    if (cached && isFeed(cached.doc) && cached.doc.updated >= doc.updated) {
      doc = cached.doc;
      if (cached.checked + 86400000 > now) {
        memory = cached;
        return doc;
      }
    }
    const res = await fetch(source, { signal: AbortSignal.timeout(3500) });
    if (res.ok) {
      const fresh = (await res.json()) as typeof bundled;
      if (isFeed(fresh) && fresh.updated >= doc.updated) {
        doc = fresh;
        await bucket.put(key, JSON.stringify({ doc, checked: now }));
      }
    }
  } catch {
    /* Network outages must not block tickets. */
  }
  memory = { doc, checked: now };
  return doc;
}
