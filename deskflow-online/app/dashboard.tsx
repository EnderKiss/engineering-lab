"use client";
import { useState, useEffect } from "react";
import { api } from "./api-client";
import type { performanceReport } from "./performance";
type Report = ReturnType<typeof performanceReport>;
const date = (n: number) =>
  new Date(n).toLocaleDateString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
  });
const duration = (m: number | null) =>
  m === null
    ? "—"
    : m < 60
      ? m + " phút"
      : Math.floor(m / 60) + " giờ " + (m % 60) + " phút";
const percent = (n: number | null) =>
  n === null ? "—" : n.toLocaleString("vi-VN") + "%";
export function Dashboard({ team, name }: { team: string; name: string }) {
  const [saving, busy] = useState(""),
    [warning, warn] = useState("");
  const [days, period] = useState(30),
    [data, set] = useState<Report>(),
    [error, fail] = useState(""),
    [index, inspect] = useState(0);
  useEffect(() => {
    let active = true;
    fail("");
    set(undefined);
    api<Report>("performance", { team, days })
      .then((r) => {
        if (active) {
          set(r);
          inspect(r.timeline.length - 1);
        }
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [days, team]);
  if (!data) return <p role="status">{error || "Đang tổng hợp…"}</p>;
  const report = data;
  async function save(format: "excel" | "pdf") {
    if (saving) return;
    busy(format);
    warn("");
    try {
      const generator = await import("./reports");
      await generator[format](report, name);
    } catch {
      warn("Không thể xuất báo cáo. Hãy kiểm tra kết nối rồi thử lại.");
    } finally {
      busy("");
    }
  }
  const peak = Math.max(
    1,
    ...data.timeline.flatMap((t) => [t.created, t.completed]),
  );
  const caption = (t: Report["timeline"][number]) =>
    date(t.at) +
    (data.span === 1 ? "" : " – " + date(t.at + (data.span - 1) * 86400000)) +
    " · " +
    t.created +
    " tiếp nhận · " +
    t.completed +
    " hoàn tất";
  return (
    <div className="metrics">
      <div className="line spread">
        <h2>Hiệu suất xử lý</h2>
        <div className="line">
          {[7, 30, 90].map((n) => (
            <button
              key={n}
              className={days === n ? "primary" : ""}
              onClick={() => period(n)}
            >
              {n} ngày
            </button>
          ))}
        </div>
      </div>
      <p>
        {date(data.from)} – {date(data.now)} · Giờ Việt Nam · Tồn hiện tại:{" "}
        {data.open} phiếu, <b className="high">{data.late} quá hạn</b>
      </p>
      <div className="line exports">
        <button disabled={!!saving} onClick={() => save("excel")}>
          {saving === "excel" ? "Đang tạo…" : "Xuất Excel"}
        </button>
        <button
          className="primary"
          disabled={!!saving}
          onClick={() => save("pdf")}
        >
          {saving === "pdf" ? "Đang tạo…" : "Xuất PDF"}
        </button>
        {warning && <span role="alert">{warning}</span>}
      </div>
      <div className="scores">
        {[
          ["Tiếp nhận", data.created],
          ["Hoàn tất", data.complete],
          ["Đúng SLA", percent(data.rate)],
          ["Thời gian trung bình", duration(data.mean)],
        ].map(([title, n]) => (
          <section key={title} className="panel">
            <small>{title}</small>
            <strong>{n}</strong>
          </section>
        ))}
      </div>
      <section className="panel">
        <div className="line spread">
          <h2>Lượng phiếu</h2>
          <span>
            <b style={{ color: "#5146df" }}>■ Tiếp nhận</b>
            {"  "}
            <b style={{ color: "#08755c", marginLeft: 12 }}>■ Hoàn tất</b>
          </span>
        </div>
        <div className="bars">
          {data.timeline.map((t, i) => (
            <button
              key={t.at}
              aria-label={caption(t)}
              title={caption(t)}
              aria-pressed={i === index}
              onClick={() => inspect(i)}
              onFocus={() => inspect(i)}
              onMouseEnter={() => inspect(i)}
            >
              <i style={{ height: (t.created / peak) * 100 + "%" }} />
              <i style={{ height: (t.completed / peak) * 100 + "%" }} />
            </button>
          ))}
        </div>
        <div className="line spread">
          <small>{date(data.from)}</small>
          <small>{date(data.now)}</small>
        </div>
        <p aria-live="polite">{caption(data.timeline[index])}</p>
      </section>
      {["Theo nhân viên", "Theo ưu tiên"].map((title, i) => (
        <section key={title} className="panel">
          <h2>{title}</h2>
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>{i ? "Ưu tiên" : "Người xử lý"}</th>
                  <th>Hoàn tất</th>
                  <th>Đúng hạn</th>
                  <th>Tỷ lệ</th>
                  <th>Trung bình</th>
                </tr>
              </thead>
              <tbody>
                {(i ? data.priorities : data.agents).map((row) => (
                  <tr key={row.label}>
                    <td>
                      {i
                        ? (
                            {
                              high: "Cao",
                              normal: "Thường",
                              low: "Thấp",
                            } as Record<string, string>
                          )[row.label]
                        : row.label}
                    </td>
                    <td>{row.complete}</td>
                    <td>{row.onTime}</td>
                    <td>{percent(row.rate)}</td>
                    <td>{duration(row.mean)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!data.complete && <p>Chưa có phiếu hoàn tất trong kỳ.</p>}
        </section>
      ))}
      <small>
        Chỉ tính phiếu hiện đã đóng, theo lần hoàn tất cuối trong kỳ. Trung bình
        tính từ lúc tạo đến lúc hoàn tất, gồm cả ngoài giờ. Tỷ lệ đúng SLA dựa
        trên hạn đã cấp cho từng phiếu.
      </small>
    </div>
  );
}
