// Vietnam (UTC+7) has no seasonal clock changes. Work in shifted UTC.
const hour = 3600000,
  day = 24 * hour,
  offset = 7 * hour;
export const standard = {
  start: "08:00",
  pause: "12:00",
  resume: "13:00",
  end: "17:00",
  holidays:
    "2026-02-16 2026-02-17 2026-02-18 2026-02-19 2026-02-20 2026-04-27 2026-08-31 2026-09-01 2027-02-04 2027-02-05 2027-02-08 2027-02-09 2027-02-10 2027-04-16 2027-05-03 2027-09-03",
  extra: "2026-08-22",
};
type Calendar = typeof standard;
const fields = ["start", "pause", "resume", "end"] as const;
const dates = (str: string) => str.split(/[\s,;]+/).filter(Boolean);
function minutes(time: string) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}
export function valid(c: Calendar) {
  if (
    fields.some(
      (k, i) =>
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(c[k]) ||
        (i > 0 && c[k] <= c[fields[i - 1]]),
    )
  )
    return false;
  if (
    minutes(c.pause) - minutes(c.start) + minutes(c.end) - minutes(c.resume) <
    60
  )
    return false;
  return [c.holidays, c.extra].every(
    (list) =>
      typeof list === "string" &&
      list.length <= 4000 &&
      dates(list).every(
        (d) =>
          /^20\d\d-\d\d-\d\d$/.test(d) &&
          Number.isFinite(Date.parse(d)) &&
          new Date(d).toISOString().startsWith(d),
      ),
  );
}
export function dueAt(
  time: number,
  hours: number,
  c = standard,
  automatic: string[] = [],
) {
  if (!valid(c) || !Number.isInteger(hours) || hours < 1 || hours > 8760)
    throw Error("Invalid SLA");
  const holidays = new Set([...dates(c.holidays), ...automatic]),
    extra = new Set(dates(c.extra));
  const [a, b, d, e] = fields.map((k) => minutes(c[k]) * 60000);
  let left = hours * hour;
  const start = time + offset;
  for (let midnight = Math.floor(start / day) * day; ; midnight += day) {
    const date = new Date(midnight),
      key = date.toISOString().slice(0, 10);
    if (
      !extra.has(key) &&
      (date.getUTCDay() === 0 ||
        date.getUTCDay() === 6 ||
        holidays.has(key) ||
        ["01-01", "04-30", "05-01", "09-02", "11-24"].includes(key.slice(5)))
    )
      continue;
    for (const [open, close] of [
      [a, b],
      [d, e],
    ]) {
      const from = Math.max(start, midnight + open),
        available = Math.max(0, midnight + close - from);
      if (left <= available) return from + left - offset;
      left -= available;
    }
  }
}
