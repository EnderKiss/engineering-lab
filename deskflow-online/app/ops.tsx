"use client";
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
type Snapshot = { key: string; at: number; total: number };
type Settings = {
  events: EventRow[];
  automatic: boolean;
  backups: Snapshot[];
  policy: Record<string, number>;
};
type Detail = {
  events: EventRow[];
  files: { name: string; key: string; size: number }[];
};
const date = (n: number) => new Date(n).toLocaleString("vi-VN");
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
    late = (closed ? t.updated : now) > t.due;
  return (
    <small className={late ? "high" : ""}>
      {closed ? (late ? "Xong trễ" : "Đúng hạn") : late ? "Quá hạn" : "Hạn SLA"}{" "}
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
            Tính theo giờ liên tục từ lúc tạo phiếu. Thay đổi chỉ áp dụng cho
            phiếu mới.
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
            <button disabled={busy}>Lưu SLA</button>
          </form>
          <hr />
          <h2>Thông báo email</h2>
          <p>
            {data.automatic
              ? "Resend đang bật cho các cập nhật phiếu."
              : "Chế độ bản nháp. Sau khi cập nhật, mở email và tự gửi cho người tạo phiếu."}
          </p>
        </section>
        <section className="panel">
          <h2>Sao lưu nhóm</h2>
          <p>
            Lưu phiếu, lịch sử, thành viên, SLA và tệp (tổng tối đa 12 MiB). Bản
            JSON có dữ liệu riêng tư, hãy lưu ở nơi an toàn.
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
            Khôi phục từng phiếu trong trang chi tiết. Hiển thị 25 bản gần nhất.
          </p>
          {data.backups.map((b) => (
            <div className="item" key={b.key}>
              <p>
                {date(b.at)} · {b.total} phiếu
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
        PNG, JPG, PDF, TXT · 2 MiB mỗi tệp · tối đa 5 tệp. Chỉ mở tệp từ nguồn
        tin cậy.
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
              if (!file.size || file.size > 2097152)
                throw Error("Chọn tệp có dung lượng từ 1 byte đến 2 MiB.");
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
            }, "Đã đính kèm tệp.");
        }}
      />
      {data?.files.map((file) => (
        <div key={file.key} className="line item">
          <b>{file.name}</b>
          <small>{Math.ceil(file.size / 1024)} KiB</small>
          <button
            disabled={busy}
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
            Tải tệp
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
