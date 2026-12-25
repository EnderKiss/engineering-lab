const $ = (s) => document.querySelector(s),
  dialog = $("dialog"),
  form = $("form");
const states = ["Open", "Working", "Resolved"];
let tickets = [],
  epoch = 0;
async function api(path = "", method = "GET", data) {
  const res = await fetch("/api/tickets" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const value = await res.json();
  if (!res.ok) throw Error(value.error);
  return value;
}
async function refresh() {
  const id = ++epoch;
  $("[role=alert]").textContent = "";
  try {
    const result = await api();
    if (id === epoch) {
      tickets = result;
      render();
    }
  } catch (e) {
    if (id === epoch) $("[role=alert]").textContent = e.message;
  }
}
function render() {
  $(".stats").innerHTML = ["All tickets", ...states]
    .map(
      (s, i) =>
        `<article><i style="--dot:${["#5146df", "#ef9249", "#358bee", "#1bac85"][i]}"></i>${s}<strong>${tickets.filter((t) => !i || t.status === s).length}</strong></article>`,
    )
    .join("");
  const rows = $("#rows");
  rows.innerHTML =
    '<div class="row"><span>Ticket</span><span>Owner</span><span>Priority</span><span>Status</span></div>';
  const query = $("#query").value.trim().toLowerCase();
  for (const t of tickets) {
    if (
      ($("#filter").value && $("#filter").value !== t.status) ||
      ($("#level").value && $("#level").value !== t.priority) ||
      !`#${t.id} ${t.title} ${t.owner}`.toLowerCase().includes(query)
    )
      continue;
    const row = document.createElement("div");
    row.className = "row";
    row.innerHTML =
      '<b><small></small></b><span></span><span class="pill"></span><select></select>';
    const [title, owner, priority, status] = row.children;
    title.firstChild.textContent = "#" + t.id;
    title.append(t.title);
    owner.textContent = t.owner;
    priority.textContent = t.priority;
    priority.classList.add(t.priority);
    status.setAttribute("aria-label", "Status for ticket " + t.id);
    states.forEach((s) => status.add(new Option(s, s, false, s === t.status)));
    status.onchange = async () => {
      status.disabled = true;
      try {
        await api("/" + t.id, "PATCH", {
          version: t.version,
          status: status.value,
        });
        await refresh();
      } catch (e) {
        render();
        $("[role=alert]").textContent = e.message;
      }
    };
    rows.append(row);
  }
  if (rows.children.length === 1)
    rows.insertAdjacentHTML(
      "beforeend",
      "<p>No matching tickets. Try another search or filter.</p>",
    );
}
for (const id of ["query", "filter", "level"]) $("#" + id).oninput = render;
$("#reload").onclick = refresh;
$("#add").onclick = () => {
  $("dialog p").textContent = "";
  dialog.showModal();
};
$("#cancel").onclick = () => dialog.close();
form.onsubmit = async (e) => {
  e.preventDefault();
  const button = form.querySelector(".primary");
  button.disabled = true;
  try {
    await api("", "POST", Object.fromEntries(new FormData(form)));
    form.reset();
    dialog.close();
    for (const id of ["query", "filter", "level"]) $("#" + id).value = "";
    await refresh();
  } catch (e) {
    $("dialog p").textContent = e.message;
  } finally {
    button.disabled = false;
  }
};
refresh();
