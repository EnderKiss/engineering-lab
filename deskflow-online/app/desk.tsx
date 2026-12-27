"use client";
import { Bell, ChartColumn, Database, Users, Plus, Search, RotateCw, UserPlus, KeyRound } from "lucide-react";
import { Dashboard } from "./dashboard";
import { api } from "./api-client";
import { TicketTools, Operations, Due } from "./ops";
import { useEffect, useState, useRef, FormEvent } from "react";
const roles = {
  admin: "Quản trị viên",
  agent: "Nhân viên IT",
  requester: "Người gửi",
  pending: "Chờ duyệt",
  blocked: "Đã khóa",
};
const labels = { open: "Mới", working: "Đang xử lý", done: "Đã xong" };
const priorities = { high: "Cao", normal: "Thường", low: "Thấp" };
type Role = keyof typeof roles;
type Team = { id: string; name: string; role: Role };
type Ticket = {
  due: number;
  id: number;
  version: number;
  author: string;
  agent: string | null;
  state: keyof typeof labels;
  priority: keyof typeof priorities;
  subject: string;
  details: string;
  note: string;
  created: number;
  updated: number;
};
type Notice = { key: string; id: number; event: string; subject: string; at: number; read: boolean };
type Queue = {
  soon: number;
  late: number;
  role: Role;
  members: { uid: string; email: string; role: Role }[];
  tickets: Ticket[];
  counts: { state: string; n: number }[];
  more: boolean;
};
function values(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget));
}
const time = (n: number) => new Date(n).toLocaleString("vi-VN");
export default function Desk() {
  const [teams, setTeams] = useState<Team[]>([]),
    [team, setTeam] = useState(""),
    [queue, setQueue] = useState<Queue | null>(null);
  const [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [ready, setReady] = useState(false);
  const [page, setPage] = useState(0),
    [state, filter] = useState(""),
    [q, search] = useState(""),
    [draft, write] = useState("");
  const [tab, view] = useState("list"),
    [ticket, select] = useState<Ticket | null>(null);
  const [mail, setMail] = useState<{
    draft?: string;
    failed?: boolean;
    sent?: boolean;
  }>({});
  const [items, setItems] = useState<Notice[]>([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [inboxError, setInboxError] = useState("");
  const inboxRequest = useRef(0);
  const request = useRef(0);
  function change(id: string) {
    request.current++;
    setMail({});
    inboxRequest.current++;
    setItems([]);
    setInboxError("");
    setUnreadOnly(false);
    setTeam(id);
    setQueue(null);
    setPage(0);
    search("");
    write("");
    filter("");
    view("list");
    select(null);
    fail("");
  }
  async function load(id: string) {
    const result = await api<{ teams: Team[] }>("teams");
    setTeams(result.teams);
    change(id || result.teams[0]?.id || "");
    setReady(true);
  }
  useEffect(() => {
    load("").catch((e) => fail(e.message));
  }, []);
  const selected = teams.find((t) => t.id === team);
  const [revision, reload] = useState(0);
  useEffect(() => {
    if (!team || selected?.role === "pending") return;
    const n = ++request.current;
    setQueue(null);
    api<Queue>("queue", { team, page, state, q })
      .then((data) => {
        if (n === request.current) setQueue(data);
      })
      .catch((e) => {
        if (n === request.current) fail(e.message);
      });
    return () => {
      request.current++;
    };
  }, [team, page, state, q, revision, selected?.role]);
  useEffect(() => {
    if (!team || tab !== "list" || ticket || selected?.role === "pending") return;
    let active = true;
    const refresh = () => {
      if (document.hidden) return;
      const n = request.current;
      api<Queue>("queue", { team, page, state, q })
        .then((data) => { if (active && n === request.current) setQueue(data); })
        .catch((error) => { if (active && n === request.current) fail(error.message); });
    };
    const timer = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [team, tab, ticket, selected?.role, page, state, q, revision]);
  const unread = items.filter(item => !item.read);
  async function syncInbox(mark?: string[], ticketId?: number) {
    const n = ++inboxRequest.current;
    try {
      const result = await api<{items: Notice[]}>("inbox", {team, mark});
      if (n !== inboxRequest.current) return;
      setItems(result.items);
      setInboxError("");
      if (ticketId !== undefined) {
        const response = await api<Queue>("queue", {team, ticketId});
        if (n !== inboxRequest.current) return;
        if (!response.tickets.length) throw Error("Phiếu không còn khả dụng.");
        setQueue(current => current && {...current, role: response.role});
        select(response.tickets[0]);
        view("list");
      }
    } catch (e) {
      if (n === inboxRequest.current) {
        setItems([]);
        setInboxError((e as Error).message);
      }
    }
  }
  useEffect(() => {
    if (!team || !queue?.role || tab === "teams") return;
    const poll = () => { if (!document.hidden) void syncInbox(); };
    poll();
    const timer = setInterval(poll, 60000);
    return () => { clearInterval(timer); inboxRequest.current++; };
  }, [team, queue?.role, tab, revision]);
  async function save(action: string, data: object) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      const result = await api(action, { team, ...data });
      setMail(result);
      if (result.id) await load(result.id);
      else {
        if (action !== "role") {
          setPage(0);
          filter("");
          search("");
          write("");
          view("list");
          select(null);
        }
        reload((n) => n + 1);
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const back = () => {
    view("list");
    select(null);
    fail("");
  };
  const onboarding = (
    <div className="columns">
      <form className="panel" onSubmit={(e) => save("createTeam", values(e))}>
        <h2><UserPlus/> Tạo nhóm mới</h2>
        <p>
          Bạn sẽ quản trị nhóm và duyệt thành viên. Email đăng nhập được dùng để
          nhận diện bạn trong nhóm.
        </p>
        <label>
          Tên nhóm
          <input required name="name" maxLength={60} placeholder="IT nội bộ" />
        </label>
        <button className="primary" disabled={busy}>
          Tạo nhóm
        </button>
      </form>
      <form className="panel" onSubmit={(e) => save("join", values(e))}>
        <h2><KeyRound/> Tham gia nhóm</h2>
        <p>
          Xin mã từ quản trị viên. Họ sẽ thấy email của bạn và xét duyệt yêu
          cầu.
        </p>
        <label>
          Mã nhóm
          <input required name="team" maxLength={64} autoComplete="off" />
        </label>
        <button disabled={busy}>Gửi yêu cầu</button>
      </form>
    </div>
  );
  return (
    <main aria-busy={busy}>
      <div className="line spread">
        <h1>
          {selected && tab !== "teams"
            ? "Yêu cầu hỗ trợ"
            : "Không gian làm việc"}
        </h1>
        {!!teams.length && (
          <div className="line">
            <select
              disabled={busy}
              aria-label="Nhóm"
              value={team}
              onChange={(e) => change(e.target.value)}
            >
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <button
              disabled={busy}
              onClick={() => {
                fail("");
                view(tab === "teams" ? "list" : "teams");
              }}
            >
              {tab === "teams" ? "Quay lại" : "Thêm nhóm"}
            </button>
          </div>
        )}
      </div>
      {error && (
        <div role="alert">
          {error}{" "}
          <button onClick={() => location.reload()}>Tải lại trang</button>
        </div>
      )}
      {!ready ? (
        !error && <p>Đang tải…</p>
      ) : !selected || tab === "teams" ? (
        onboarding
      ) : selected.role === "pending" ? (
        <section className="panel">
          <h2>Đang chờ duyệt</h2>
          <p>Quản trị viên của {selected.name} cần cấp quyền cho bạn.</p>
          <button onClick={() => load(team).catch((e) => fail(e.message))}>
            Kiểm tra lại
          </button>
        </section>
      ) : queue ? (
        <>
          {(mail.draft || mail.sent) && (
            <section className="panel line" role="status">
              {mail.sent ? (
                "Resend đã tiếp nhận email."
              ) : (
                <>
                  {mail.failed
                    ? "Gửi tự động thất bại."
                    : "Đã lưu phiếu. Email chưa gửi."}
                  <a href={mail.draft}>Mở bản nháp email</a>
                </>
              )}
              <button onClick={() => setMail({})}>Đóng</button>
            </section>
          )}
          <div className="line spread toolbar">
            <span className="badge">{roles[queue.role]}</span>
            <div className="line">
              {tab !== "list" || ticket ? (
                <button disabled={busy} onClick={back}>
                  Quay lại
                </button>
              ) : (
                <>
                  <button className="inboxButton" onClick={() => view("inbox")}>
                    <Bell/> Thông báo {unread.length > 0 && <b>{unread.length}</b>}
                  </button>
                  {queue.role !== "requester" && (
                    <button onClick={() => view("dashboard")}><ChartColumn/> Thống kê</button>
                  )}{" "}
                  {queue.role === "admin" && (
                    <>
                      <button onClick={() => view("ops")}><Database/> SLA & sao lưu</button>
                      <button onClick={() => view("members")}>
                        <Users/> Thành viên ({queue.members.length})
                      </button>
                    </>
                  )}
                  <button className="primary" onClick={() => view("new")}>
                    <Plus/> Tạo phiếu
                  </button>
                </>
              )}
            </div>
          </div>
          {tab === "inbox" ? (
            <section className="panel inbox">
              <div className="line spread">
                <h2>Thông báo</h2>
                <button disabled={!unread.length}
                  onClick={() => syncInbox(unread.map(item => item.key))}>
                  Đánh dấu tất cả đã đọc
                </button>
              </div>
              <p>50 thông báo gần nhất của {selected.name} · {unread.length} chưa đọc</p>
              <div className="line">
                <button aria-pressed={!unreadOnly} onClick={() => setUnreadOnly(false)}>Tất cả</button>
                <button aria-pressed={unreadOnly} onClick={() => setUnreadOnly(true)}>Chưa đọc</button>
                <button onClick={() => syncInbox()}>Làm mới</button>
              </div>
              {inboxError ? <p role="alert">{inboxError}</p> :
                !(unreadOnly ? unread : items).length && <p role="status">
                  {unreadOnly ? "Bạn đã đọc hết thông báo." : "Chưa có thông báo."}
                </p>}
              {(unreadOnly ? unread : items).map(item => (
                <div key={item.key} className={"notice" + (item.read ? "" : " fresh")}>
                  <button className="noticeLink" onClick={() => syncInbox([item.key], item.id)}>
                    <strong>{item.event}</strong> · #{item.id} {item.subject}
                    <small>{time(item.at)} · {item.read ? "Đã đọc" : "Chưa đọc"}</small>
                  </button>
                  {!item.read && <button onClick={() => syncInbox([item.key])}>Đánh dấu đã đọc</button>}
                </div>
              ))}
            </section>
          ) : tab === "dashboard" && queue.role !== "requester" ? (
            <Dashboard key={team} team={team} name={selected.name} />
          ) : tab === "ops" && queue.role === "admin" ? (
            <Operations key={team} team={team} />
          ) : tab === "members" && queue.role === "admin" ? (
            <section className="panel">
              <h2>Quản lý thành viên</h2>
              <p>
                Gửi mã này riêng cho đồng đội. Xác nhận đúng email trước khi cấp
                quyền.
              </p>
              <label>
                Mã nhóm
                <input
                  readOnly
                  value={team}
                  onFocus={(e) => e.target.select()}
                />
              </label>
              {queue.members.map((m) => (
                <div className="line spread item" key={m.uid}>
                  <b>{m.email}</b>
                  {m.role === "admin" ? (
                    roles.admin
                  ) : (
                    <select
                      aria-label={"Quyền của " + m.email}
                      value={m.role}
                      disabled={busy}
                      onChange={(e) => {
                        if (
                          confirm(
                            "Đổi quyền của " +
                              m.email +
                              " thành " +
                              roles[e.target.value as Role] +
                              "?",
                          )
                        )
                          save("role", { uid: m.uid, role: e.target.value });
                      }}
                    >
                      {m.role === "pending" && (
                        <option disabled value="pending">
                          Chờ duyệt
                        </option>
                      )}
                      {(["requester", "agent", "blocked"] as const).map((r) => (
                        <option key={r} value={r}>
                          {roles[r]}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              ))}
            </section>
          ) : tab === "new" ? (
            <form className="panel" onSubmit={(e) => save("new", values(e))}>
              <h2>Tạo phiếu hỗ trợ</h2>
              <label>
                Tiêu đề
                <input name="subject" required maxLength={120} />
              </label>
              <label>
                Mô tả sự cố
                <textarea
                  name="details"
                  required
                  maxLength={3000}
                  rows={6}
                  placeholder="Thiết bị, thời điểm, thông báo lỗi… Không gửi mật khẩu hoặc mã OTP."
                />
              </label>
              <label>
                Ưu tiên
                <select name="priority">
                  {(["normal", "high", "low"] as const).map((k) => (
                    <option key={k} value={k}>
                      {priorities[k]}
                    </option>
                  ))}
                </select>
              </label>
              <button className="primary" disabled={busy}>
                Gửi phiếu
              </button>
            </form>
          ) : ticket ? (
            <section className="panel">
              <em className={ticket.state}>{labels[ticket.state]}</em>
              <h2>
                #{ticket.id} · {ticket.subject}
              </h2>
              <small>
                {ticket.author} · {time(ticket.created)} · Ưu tiên{" "}
                {priorities[ticket.priority]}
              </small>
              <Due t={ticket} />
              <p className="copy">{ticket.details}</p>
              <hr />
              <p>
                Phụ trách: {ticket.agent || "Chưa nhận"} · Cập nhật{" "}
                {time(ticket.updated)}
              </p>
              {queue.role === "requester" ? (
                <p className="copy">{ticket.note || "Chưa có phản hồi."}</p>
              ) : (
                <form
                  onSubmit={(e) =>
                    save("update", {
                      ...values(e),
                      id: ticket.id,
                      version: ticket.version,
                    })
                  }
                >
                  <label>
                    Trạng thái
                    <select
                      name="state"
                      defaultValue={
                        ticket.state === "open" ? "working" : ticket.state
                      }
                    >
                      {Object.entries(labels).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Phản hồi cho người gửi (bắt buộc khi hoàn tất)
                    <textarea
                      name="note"
                      maxLength={2000}
                      rows={4}
                      defaultValue={ticket.note}
                    />
                  </label>
                  <p>
                    Bạn sẽ phụ trách phiếu sau khi lưu. Chọn “Mới” để trả lại
                    hàng đợi.
                  </p>
                  <button disabled={busy} className="primary">
                    Lưu cập nhật
                  </button>
                </form>
              )}
              <TicketTools
                key={ticket.id}
                team={team}
                id={ticket.id}
                version={ticket.version}
                admin={queue.role === "admin"}
                restored={() => {
                  back();
                  reload((n) => n + 1);
                }}
              />
            </section>
          ) : (
            <>
              {queue.soon > 0 && (
                <div className="slaNotice" role="status">
                  <strong>{queue.soon} phiếu đến hạn SLA trong 60 phút tới</strong>
                  <button onClick={() => { filter("soon"); search(""); write(""); setPage(0); }}>
                    Xem theo hạn gần nhất
                  </button>
                </div>
              )}
              <section className="stats">
                {[
                  ["", "Tất cả"],
                  ...Object.entries(labels),
                  ["soon", "Sắp đến hạn"],
                  ["late", "Quá hạn"],
                ].map(([k, v]) => (
                  <button
                    aria-pressed={state === k}
                    className={state === k ? "selected" : ""}
                    key={k}
                    onClick={() => {
                      filter(k);
                      setPage(0);
                    }}
                  >
                    {v}
                    <strong>
                      {k === "soon" ? queue.soon : k === "late"
                        ? queue.late
                        : queue.counts
                            .filter((c) => !k || c.state === k)
                            .reduce((a, b) => a + b.n, 0)}
                    </strong>
                  </button>
                ))}
              </section>
              <section className="panel">
                <form
                  className="line"
                  onSubmit={(e) => {
                    e.preventDefault();
                    search(draft);
                    setPage(0);
                  }}
                >
                  <input
                    type="search"
                    maxLength={100}
                    placeholder="Tiêu đề, email hoặc #ID"
                    aria-label="Tìm phiếu"
                    value={draft}
                    onChange={(e) => write(e.target.value)}
                  />
                  <button><Search/> Tìm</button>
                  <button
                    type="button"
                    onClick={() => {
                      search("");
                      write("");
                      filter("");
                      setPage(0);
                      reload((n) => n + 1);
                    }}
                  >
                    <RotateCw/> Làm mới
                  </button>
                </form>
                {!!queue.tickets.length && (
                  <div className="row headings"><span>Yêu cầu</span><span>Phụ trách</span><span>Ưu tiên</span><span>Trạng thái</span></div>
                )}
                {!queue.tickets.length && (
                  <p className="empty">Không có phiếu trong danh sách này.</p>
                )}
                {queue.tickets.map((t) => (
                  <button className="row" key={t.id} onClick={() => select(t)}>
                    <div>
                      <b>
                        <code>#{t.id}</code> {t.subject}
                      </b>
                      <small>
                        {t.author} · {time(t.updated)}
                      </small>
                      <Due t={t} />
                    </div>
                    <span>{t.agent || "Chưa nhận"}</span>
                    <span className={t.priority}>{priorities[t.priority]}</span>
                    <em className={t.state}>{labels[t.state]}</em>
                  </button>
                ))}
                {(page > 0 || queue.more) && (
                  <div className="line spread">
                    <button disabled={!page} onClick={() => setPage(page - 1)}>
                      Trang trước
                    </button>
                    Trang {page + 1}
                    <button
                      disabled={!queue.more}
                      onClick={() => setPage(page + 1)}
                    >
                      Trang sau
                    </button>
                  </div>
                )}
              </section>
            </>
          )}
        </>
      ) : (
        !error && <p>Đang tải…</p>
      )}
    </main>
  );
}
