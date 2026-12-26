"use client";
import { fileBytes, fileMiB, warningWindow } from "./limits";
import { useState, useEffect } from "react";
import { api } from "./api-client";
type EventRow = {
  id: number;
  at: number;
  actor: string;
  ticket: number | null;
  event: string;
  note: string;
};
type Snapshot = { kind: string; key: string; at: number; total: number };
type Settings = {
  feed: { dates: string[]; updated: string };
  events: EventRow[];
  lastProbe: number | null;
  automatic: boolean;
  backups: Snapshot[];
  calendar: Record<string, string>;
  policy: Record<string, number>;
};
type Detail = {
  events: EventRow[];
  files: { scan: string; name: string; key: string; size: number }[];
};
const date = (n: number) =>
  new Date(n).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
function History({ rows }: { rows: EventRow[] }) {
  return (
    <div>
      <h2>Lịch sử thao tác</h2>
      <small>Tối đa 100 hoạt động gần nhất</small>
      {!rows.length && <p>Chưa ghi nhận thao tác.</p>}
      {rows.map((e) => (
        <div key={e.id} className="item">
          <b>
            {e.ticket ? "#" + e.ticket + " · " : ""}
            {e.event}
          </b>
          <small>
            {date(e.at)} · {e.actor}
          </small>
          {e.note && <p className="copy">{e.note}</p>}
        </div>
      ))}
    </div>
  );
}
export function Due({
  t,
}: {
  t: { due: number; state: string; updated: number };
}) {
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const closed = t.state === "done",
    late = (closed ? t.updated : now) > t.due,
    soon = !closed && !late && t.due - now <= warningWindow;
  return (
    <small className={late ? "high" : soon ? "nearDue" : ""}>
      {closed ? (late ? "Xong trễ" : "Đúng hạn") : late ? "Quá hạn" : soon ? "Còn " + Math.ceil((t.due-now)/60000) + " phút" : "Hạn SLA"}{" "}
      · {date(t.due)}
    </small>
  );
}
function download(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
function usePanel<T>(team: string, action: string, id?: number) {
  const [data, set] = useState<T>(),
    [error, fail] = useState(""),
    [busy, lock] = useState(false),
    [info, report] = useState("");
  async function refresh() {
    set(await api<T>(action, { team, id }));
  }
  useEffect(() => {
    refresh().catch((e) => fail(e.message));
  }, [team, id]);
  async function run(task: () => Promise<unknown>, message = "") {
    if (busy) return;
    lock(true);
    fail("");
    report("");
    try {
      await task();
      await refresh();
      report(message);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  const status = (
    <div aria-live="polite">
      {error ? (
        <p role="alert">{error}</p>
      ) : busy ? (
        <p>Đang xử lý…</p>
      ) : info ? (
        <p>{info}</p>
      ) : null}
    </div>
  );
  return { data, run, status, busy };
}
export function Operations({ team }: { team: string }) {
  const { data, run, status, busy } = usePanel<Settings>(team, "admin");
  if (!data) return status;
  return (
    <>
      <div className="columns">
        <section className="panel">
          <h2>Thời hạn xử lý SLA</h2>
          <p>
            Tính theo giờ làm việc từ thứ Hai đến thứ Sáu (UTC+7), trừ nghỉ trưa
            và lễ. Thay đổi chỉ áp dụng cho phiếu mới.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const values = Object.fromEntries(new FormData(e.currentTarget));
              run(
                () => api("sla", { team, ...values }),
                "Đã lưu thời hạn mới.",
              );
            }}
          >
            {Object.entries({ high: "Cao", normal: "Thường", low: "Thấp" }).map(
              ([k, label]) => (
                <label key={k}>
                  {label} (giờ)
                  <input
                    required
                    type="number"
                    name={k}
                    min={1}
                    max={8760}
                    defaultValue={data.policy[k]}
                  />
                </label>
              ),
            )}
            <div className="workhours">
              {Object.entries({
                start: "Bắt đầu",
                pause: "Nghỉ trưa",
                resume: "Làm lại",
                end: "Kết thúc",
              }).map(([key, title]) => (
                <label key={key}>
                  {title}
                  <input
                    required
                    type="time"
                    name={key}
                    defaultValue={data.calendar[key]}
                  />
                </label>
              ))}
            </div>
            <small>
              Tự đồng bộ lịch Việt Nam · bản {data.feed.updated}. Ngày làm bù
              được ưu tiên.
            </small>
            <details>
              <summary>Xem lịch tự động</summary>
              {[...new Set(data.feed.dates.map((d) => d.slice(0, 4)))].map(
                (y) => (
                  <p key={y}>
                    <b>{y}</b> ·{" "}
                    {data.feed.dates
                      .filter((d) => d.startsWith(y))
                      .map((d) => d.slice(5).split("-").reverse().join("/"))
                      .join(", ")}
                  </p>
                ),
              )}
            </details>
            <label>
              Ngày nghỉ bổ sung (YYYY-MM-DD)
              <textarea
                name="holidays"
                rows={5}
                defaultValue={data.calendar.holidays}
              />
            </label>
            <label>
              Ngày làm bù, ưu tiên trên ngày nghỉ
              <textarea name="extra" defaultValue={data.calendar.extra} />
            </label>
            <small>Phân cách ngày bằng khoảng trắng hoặc dấu phẩy.</small>
            <button disabled={busy}>Lưu SLA</button>
          </form>
          <hr />
          <h2>Kiểm tra ClamAV tự động</h2>
          <p>{data.lastProbe ? "Lần kiểm tra hàng đợi gần nhất: " + date(data.lastProbe) : "Chưa ghi nhận lượt kiểm tra tự động."}</p>
          {data.lastProbe && Date.now() - data.lastProbe > 90 * 60000 &&
            <p className="high">Hơn 90 phút chưa có lượt kiểm tra. Hãy kiểm tra GitHub Actions.</p>}
          <p><a href="https://github.com/EnderKiss/engineering-lab/actions/workflows/deskflow-scan.yml?query=event%3Aschedule"
            target="_blank" rel="noreferrer">Xem các lượt chạy tự động trên GitHub ↗</a></p>
          <h2>Thông báo email</h2>
          {data.automatic ? <button disabled={busy}
            onClick={() => run(() => api("testMail", {team}), "Resend đã tiếp nhận. Kiểm tra hộp thư của tài khoản đăng nhập.")}>
            Gửi thử tới email của tôi
          </button> : <p>Thiếu RESEND_API_KEY hoặc DESKFLOW_FROM trong cài đặt Sites.</p>}
          <small>Khi bật Resend, mỗi lượt kiểm tra tự động nhắc tối đa 5 phiếu còn từ 0 đến 60 phút. Người phụ trách nhận email, hoặc quản trị viên nếu chưa có người phụ trách.</small>
          <p>
            {data.automatic
              ? "Resend đã cấu hình cho cập nhật phiếu và nhắc hạn SLA."
              : "Chế độ bản nháp. Sau khi cập nhật, mở email và tự gửi cho người tạo phiếu."}
          </p>
        </section>
        <section className="panel">
          <h2>Sao lưu nhóm</h2>
          <p>
            Tự sao lưu sau mỗi thay đổi nghiệp vụ, giữ phiên bản tự động cuối
            ngày theo giờ Việt Nam. Giới hạn tổng tệp 128 MiB. JSON tải về bỏ
            nội dung tệp chưa quét đạt. Bản JSON có dữ liệu riêng tư, hãy lưu ở
            nơi an toàn.
          </p>
          <button
            disabled={busy}
            className="primary"
            onClick={() =>
              run(() => api("backup", { team }), "Đã tạo bản sao lưu.")
            }
          >
            Sao lưu ngay
          </button>
          <p>
            Khôi phục toàn nhóm thay thế phiếu, lịch sử, thành viên, quyền và
            lịch làm việc. Hệ thống sao lưu trước khi thay thế. Tệp khôi phục
            phải quét lại. Hiển thị 25 bản gần nhất.
          </p>
          <ImportFile team={team} />
          {data.backups.map((b) => (
            <div className="item" key={b.key}>
              <p>
                {b.kind === "auto"
                  ? "Tự động"
                  : b.kind === "safety"
                    ? "Trước khôi phục"
                    : "Thủ công"}{" "}
                · {date(b.at)} · {b.total} phiếu
              </p>
              <button
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    const res = await fetch("/api/desk", {
                      method: "POST",
                      headers: {
                        "Content-Type": "application/json",
                        "X-Deskflow": "1",
                      },
                      body: JSON.stringify({
                        team,
                        action: "export",
                        key: b.key,
                      }),
                    });
                    if (!res.ok) throw Error("Không tải được bản sao.");
                    download(await res.blob(), "deskflow-" + b.at + ".json");
                  })
                }
              >
                Tải JSON
              </button>{" "}
              <button
                className="high"
                disabled={busy}
                onClick={() => {
                  if (
                    prompt(
                      "Khôi phục toàn nhóm về " +
                        date(b.at) +
                        "? Các thay đổi sau thời điểm này sẽ được thay thế, kể cả phân quyền. Nhập KHOI PHUC để tiếp tục.",
                    ) === "KHOI PHUC"
                  )
                    run(async () => {
                      await api("recover", { team, key: b.key, confirm: team });
                      location.reload();
                    });
                }}
              >
                Khôi phục toàn nhóm
              </button>
            </div>
          ))}
        </section>
      </div>
      {status}
      <section className="panel">
        <History rows={data.events} />
      </section>
    </>
  );
}
export function TicketTools({
  team,
  id,
  version,
  admin,
  restored,
}: {
  team: string;
  id: number;
  version: number;
  admin: boolean;
  restored: () => void;
}) {
  const { data, run, busy, status } = usePanel<Detail>(team, "detail", id);
  const [snapshots, set] = useState<Snapshot[]>([]);
  useEffect(() => {
    if (admin)
      api<Settings>("admin", { team })
        .then((r) => set(r.backups))
        .catch(() => set([]));
  }, [team, admin]);
  return (
    <div>
      <hr />
      <h2>Tệp đính kèm</h2>
      <small>
        PNG, JPG, PDF, TXT · {fileMiB} MiB mỗi tệp · tối đa 5 tệp. Tệp được cách ly đến
        khi ClamAV quét đạt trên máy chạy tạm thời của GitHub Actions. Lịch quét
        tự động mỗi 30 phút, có thể trễ khi hàng đợi đông. Tải lại phiếu để xem
        kết quả.
      </small>
      <input
        aria-label="Đính kèm tệp"
        type="file"
        disabled={busy || !data || data.files.length >= 5}
        accept=".png,.jpg,.jpeg,.pdf,.txt"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file)
            run(async () => {
              if (!file.size || file.size > fileBytes)
                throw Error("Chọn tệp có dung lượng từ 1 byte đến " + fileMiB + " MiB.");
              const bytes = new Uint8Array(await file.arrayBuffer());
              let raw = "";
              for (let i = 0; i < bytes.length; i += 8192)
                raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
              await api("attach", {
                team,
                id,
                name: file.name,
                data: btoa(raw),
              });
            }, "Đã tải lên, đang cách ly chờ quét.");
        }}
      />
      {data?.files.map((file) => (
        <div key={file.key} className="line item">
          <b>{file.name}</b>
          <small>{Math.ceil(file.size / 1024)} KiB</small>
          <button
            disabled={busy || file.scan !== "clean"}
            onClick={() =>
              run(async () => {
                const result = await api<{ data: string }>("download", {
                  team,
                  id,
                  key: file.key,
                });
                download(
                  new Blob(
                    [
                      Uint8Array.from(atob(result.data), (c) =>
                        c.charCodeAt(0),
                      ),
                    ],
                    { type: "application/octet-stream" },
                  ),
                  file.name,
                );
              })
            }
          >
            {file.scan === "clean"
              ? "Tải tệp"
              : file.scan === "infected"
                ? "Đã cách ly"
                : "Chờ quét"}
          </button>
        </div>
      ))}
      {status}
      {admin && snapshots.length > 0 && (
        <details>
          <summary>Khôi phục phiên bản đã sao lưu</summary>
          <p>
            Khôi phục trạng thái, người phụ trách, phản hồi, hạn SLA và nội dung
            tệp đã lưu. Giữ lịch sử, quyền truy cập và tệp mới.
          </p>
          {snapshots.map((b) => (
            <button
              key={b.key}
              disabled={busy}
              onClick={() => {
                if (
                  confirm("Khôi phục phiếu #" + id + " về " + date(b.at) + "?")
                )
                  run(async () => {
                    await api("restore", { team, id, version, key: b.key });
                    restored();
                  });
              }}
            >
              Khôi phục · {date(b.at)}
            </button>
          ))}
        </details>
      )}
      {data && <History rows={data.events} />}
    </div>
  );
}
function ImportFile({ team }: { team: string }) {
  const [info, show] = useState(""),
    [busy, lock] = useState(false);
  async function upload(file: File) {
    lock(true);
    show("Đang kiểm tra…");
    try {
      if (file.size > 192 * 1024 * 1024) throw Error("Tệp JSON vượt 192 MiB.");
      const snapshot = JSON.parse(await file.text());
      if (
        !snapshot ||
        snapshot.team !== team ||
        ![1, 2, 3].includes(snapshot.format) ||
        !["events", "tickets", "members", "files"].every((k) =>
          Array.isArray(snapshot[k]),
        )
      )
        throw Error("JSON sai nhóm hoặc thiếu dữ liệu.");
      if (snapshot.files.some((f: { data: string }) => !f.data))
        throw Error(
          "Tệp bị ẩn do chưa quét đạt. Hãy dùng bản sao trên máy chủ hoặc xuất lại sau khi quét.",
        );
      if (
        snapshot.files.reduce(
          (n: number, f: { size: number }) => n + f.size,
          0,
        ) > 134217728
      )
        throw Error("Tổng tệp vượt 128 MiB.");
      if (
        prompt(
          "Thay thế toàn bộ nhóm bằng " +
            snapshot.tickets.length +
            " phiếu, " +
            snapshot.members.length +
            " thành viên và " +
            snapshot.files.length +
            " tệp ngày " +
            date(snapshot.at) +
            "? Quyền cũ sẽ được khôi phục. Chỉ dùng bản tin cậy. Nhập KHOI PHUC để tiếp tục.",
        ) !== "KHOI PHUC"
      ) {
        show("Đã hủy.");
        return;
      }
      for (const [i, f] of snapshot.files.entries()) {
        show("Đang tải tệp " + (i + 1) + "/" + snapshot.files.length);
        const result = await api<{ key: string }>("stage", {
          team,
          data: f.data,
          size: f.size,
        });
        f.key = result.key;
        delete f.data;
      }
      if (new Blob([JSON.stringify(snapshot)]).size > 8388608)
        throw Error("Phần dữ liệu ngoài tệp vượt 8 MiB.");
      show("Đang tạo bản an toàn và khôi phục…");
      await api("import", { team, confirm: team, snapshot });
      location.reload();
    } catch (e) {
      show(
        e instanceof SyntaxError
          ? "JSON không đọc được."
          : (e as Error).message,
      );
    } finally {
      lock(false);
    }
  }
  return (
    <div className="importer">
      <label>
        Khôi phục từ JSON
        <input
          type="file"
          accept=".json,application/json"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) upload(file);
          }}
        />
      </label>
      <small>
        Chỉ dùng bản xuất đầy đủ của nhóm này. JSON tối đa 192 MiB, dữ liệu
        ngoài tệp tối đa 8 MiB.
      </small>
      <p role="status">{info}</p>
    </div>
  );
}
