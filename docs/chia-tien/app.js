import { settle, csv } from "./split.js";
const $ = (s) => document.querySelector(s),
  money = (n) => n.toLocaleString("vi-VN") + " đ";
const key = "chiatien.v1";
let names = [],
  expenses = [],
  paid = [],
  editing = -1,
  report = "";
function node(tag, text, cls = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = cls;
  return el;
}
function persist() {
  try {
    localStorage.setItem(key, JSON.stringify({ names, expenses, paid }));
  } catch {
    $("#storage").textContent =
      "Không thể lưu trên thiết bị. Hãy sao chép quyết toán trước khi đóng trang.";
  }
}
function setup() {
  $("#setup").hidden = !!names.length;
  $("#workspace").hidden = $("#reset").hidden = !names.length;
  if (!names.length) return;
  $("#payer").replaceChildren(...names.map((n, i) => new Option(n, i)));
  $("#members").replaceChildren(
    ...names.map((n, i) => {
      const label = node("label", n),
        box = node("input", "");
      box.type = "checkbox";
      box.defaultChecked = true;
      box.value = i;
      label.prepend(box);
      return label;
    }),
  );
  clearForm();
  render();
}
function clearForm() {
  editing = -1;
  $("#expense").reset();
  $("#heading").textContent = $("#save").textContent = "Thêm khoản chi";
  $("#cancel").hidden = true;
  $("#expense p").textContent = "";
}
function render() {
  const { total, balances, transfers } = settle(names, expenses, paid);
  $("#notice").textContent = "";
  $("#fallback").hidden = true;
  $("#total").textContent = money(total);
  const lines = transfers.map(
    (t) => names[t.from] + " → " + names[t.to] + " · " + money(t.amount),
  );
  if (!lines.length)
    lines.push(
      total || paid.length ? "Đã cân bằng, không cần chuyển thêm." : "Chưa có khoản chi.",
    );
  $("#payments").replaceChildren(...lines.map((line, i) => {
    const row = node("div", "", "payment");
    row.append(node("p",line));
    if (!transfers[i]) return row;
    const {from, to, amount} = transfers[i];
    const form = node("form", "", "line");
    const input = node("input", "");
    input.type = "number";
    input.min = "1";
    input.max = input.value = String(amount);
    input.required = true;
    input.setAttribute("aria-label", "Số tiền đã chuyển từ " + names[from] + " cho " + names[to]);
    form.append(input, node("button","Ghi đã trả"));
    form.onsubmit = e => {
      e.preventDefault();
      paid.push({from, to, amount: input.valueAsNumber});
      persist();
      render();
    };
    row.append(form);
    return row;
  }));
  const receipts = paid.map(t => names[t.from] + " → " + names[t.to] + " · " + money(t.amount));
  $("#receipts").hidden = paid.length === 0;
  $("#ledger").replaceChildren(...receipts.map((line,i) => {
    const row = node("div","","line entry");
    const undo = node("button","Hoàn tác");
    undo.onclick = () => {
      paid.splice(i,1);
      persist();
      render();
    };
    row.append(node("span",line),undo);
    return row;
  }).reverse());
  $("#balances").replaceChildren(
    ...balances.map((value, i) => {
      const row = node("div", "", "line entry");
      row.append(
        node("b", names[i]),
        node(
          "span",
          value
            ? (value > 0 ? "Nhận " : "Trả ") + money(Math.abs(value))
            : "Đã đủ",
          "tag",
        ),
      );
      return row;
    }),
  );
  $("#history").textContent = "Lịch sử · " + expenses.length + " khoản";
  const details = expenses.map(
    (e) =>
      e.title +
      " · " +
      money(e.amount) +
      " · " +
      names[e.payer] +
      " trả cho " +
      e.members.map((i) => names[i]).join(", "),
  );
  report = [
    "Tổng chi: " + money(total),
    ...details,
    ...(paid.length ? ["", "Đã chuyển:", ...receipts] : []),
    "",
    "Quyết toán:",
    ...lines,
  ].join("\n");
  $("#items").replaceChildren(
    ...expenses
      .map((e, i) => {
        const row = node("div", "", "entry line"),
          text = node("div", ""),
          actions = node("div", "", "line");
        text.append(
          node("b", e.title + " · " + money(e.amount)),
          node(
            "p",
            names[e.payer] +
              " trả cho " +
              e.members.map((j) => names[j]).join(", "),
          ),
        );
        const edit = node("button", "Sửa"),
          del = node("button", "Xóa", "warn");
        edit.onclick = () => {
          editing = i;
          $("#title").value = e.title;
          $("#amount").value = e.amount.toLocaleString("vi-VN");
          $("#payer").value = e.payer;
          document
            .querySelectorAll("#members input")
            .forEach((box, j) => (box.checked = e.members.includes(j)));
          $("#cancel").hidden = false;
          $("#heading").textContent = "Sửa khoản chi";
          $("#save").textContent = "Lưu thay đổi";
          $("#title").focus();
        };
        del.onclick = () => {
          if (confirm("Xóa khoản “" + e.title + "”?")) {
            expenses.splice(i, 1);
            clearForm();
            persist();
            render();
          }
        };
        actions.append(edit, del);
        row.append(text, actions);
        return row;
      })
      .reverse(),
  );
}
$("#start").onsubmit = (e) => {
  e.preventDefault();
  const list = $("#names")
    .value.split(",")
    .map((n) => n.trim().normalize("NFC"));
  if (
    list.length < 2 ||
    list.length > 30 ||
    list.some((n) => !n || n.length > 30) ||
    new Set(list.map((n) => n.toLowerCase())).size !== list.length
  ) {
    $("#start p").textContent =
      "Nhập từ 2 đến 30 tên khác nhau, mỗi tên tối đa 30 ký tự.";
    return;
  }
  names = list;
  persist();
  setup();
};
$("#sample").onclick = () => {
  names = ["An", "Bình", "Chi", "Dũng"];
  expenses = [
    { title: "Ăn trưa", amount: 480000, payer: 0, members: [0, 1, 2, 3] },
    { title: "Taxi", amount: 135000, payer: 2, members: [1, 2, 3] },
    { title: "Cà phê", amount: 92000, payer: 1, members: [0, 1] },
  ];
  persist();
  setup();
};
$("#amount").onblur = () => {
  const el = $("#amount");
  if (/^\d{1,11}$/.test(el.value))
    el.value = Number(el.value).toLocaleString("vi-VN");
};
$("#expense").onsubmit = (e) => {
  e.preventDefault();
  const raw = $("#amount").value.trim(),
    amount = Number(raw.replaceAll(".", "")),
    title = $("#title").value.trim(),
    members = Array.from(
      document.querySelectorAll("#members :checked"),
      (box) => Number(box.value),
    );
  if (
    !title ||
    !members.length ||
    !/^([0-9]+|[0-9]{1,3}(\.[0-9]{3})+)$/.test(raw) ||
    !amount ||
    amount > 99999999999
  ) {
    $("#expense p").textContent =
      "Nhập nội dung, số tiền nguyên dương tối đa 11 chữ số và chọn người cùng chia.";
    return;
  }
  expenses[editing < 0 ? expenses.length : editing] = {
    title,
    amount,
    payer: Number($("#payer").value),
    members,
  };
  clearForm();
  persist();
  render();
};
$("#cancel").onclick = clearForm;
$("#reset").onclick = () => $("dialog").showModal();
$("dialog").onclose = () => {
  if ($("dialog").returnValue === "reset") {
    names = [];
    expenses = [];
    paid = [];
    $("#start").reset();
    $("#start p").textContent = "";
    persist();
    setup();
    $("dialog").returnValue = "";
  }
};
$("#exportGroup").onclick = () => {
  const link = document.createElement("a");
  const data = JSON.stringify({names, expenses, paid});
  link.href = URL.createObjectURL(new Blob([data], {type:"application/json"}));
  link.download = "chia-tien.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
};
$("#csv").onclick = () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv(names,expenses,paid)], {type:"text/csv;charset=utf-8"}));
  link.download = "quyet-toan.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href),30000);
};
$("#share").onclick = async () => {
  try {
    await navigator.clipboard.writeText(report);
    $("#notice").textContent = "Đã sao chép. Bạn có thể dán vào nhóm chat.";
  } catch {
    const box = $("#fallback");
    box.hidden = false;
    box.value = report;
    box.select();
  }
};
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (saved) {
    settle(saved.names, saved.expenses, saved.paid);
    paid = saved.paid ?? [];
    names = saved.names;
    expenses = saved.expenses;
  }
} catch {
  $("#storage").textContent = "Không đọc được dữ liệu đã lưu.";
}
setup();
