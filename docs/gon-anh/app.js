import { compress } from "./compress.js";
import { archive } from "./zip.js";
const $ = (s) => document.querySelector(s),
  format = (n) =>
    (n / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 2 }) + " KB";
let controller;
let files = [],
  outputs = [],
  busy = false;
let previews = [];
function clear() {
  previews.forEach(url => URL.revokeObjectURL(url));
  previews = [];
  $("#batch").hidden = !files.length;
  $(".drop").classList.toggle("compact", !!files.length);
  $("#selection").textContent = files.length ? "Chọn lại" : "＋ Chọn ảnh";
  for (const item of outputs) URL.revokeObjectURL(item.url);
  outputs = [];
  $("#results").replaceChildren();
  $("#zip").hidden = true;
  $("[role=alert]").textContent = "";
  $("#summary").textContent = files.length
    ? files.length + " ảnh đã chọn"
    : "Chưa có ảnh";
  $("#detail").textContent = "Ảnh gốc không bị thay đổi.";
}
function select(list) {
  if (busy || !list.length) return;
  if (list.length > 20) {
    $("[role=alert]").textContent = "Mỗi lần chỉ chọn tối đa 20 ảnh.";
    return;
  }
  files = Array.from(list);
  $("#files").value = "";
  preview();
}
function preview() {
  clear();
  files.forEach((file,i) => {
    const row = document.createElement("div");
    row.className = "file";
    row.innerHTML = '<img alt=""><div><b></b><small></small></div><button>Bỏ</button>';
    row.querySelector("b").textContent = file.name;
    row.querySelector("small").textContent = format(file.size);
    if (file.size <= 25000000 && ["image/jpeg","image/png","image/webp"].includes(file.type)) {
      const url = URL.createObjectURL(file);
      previews.push(url);
      row.querySelector("img").src = url;
    }
    const remove = row.querySelector("button");
    remove.setAttribute("aria-label","Bỏ " + file.name);
    remove.onclick = () => { files.splice(i,1); preview(); };
    $("#results").append(row);
  });
}
$("#files").onchange = (e) => select(e.target.files);
const drop = $(".drop");
drop.ondragover = (e) => {
  e.preventDefault();
  drop.classList.add("drag");
};
drop.ondragleave = () => drop.classList.remove("drag");
drop.ondrop = (e) => {
  e.preventDefault();
  drop.classList.remove("drag");
  select(e.dataTransfer.files);
};
document.querySelectorAll("#presets button").forEach(
  (b, i) =>
    (b.onclick = () => {
      $("#limit").value = [100, 200, 500, 1000][i];
      $("#limit").oninput();
    }),
);
$("#limit").oninput = () => document.querySelectorAll("#presets button").forEach((b,i) =>
  b.setAttribute("aria-pressed", Number($("#limit").value) === [100,200,500,1000][i]));
$("#limit").oninput();
$("#ratio").onchange = () => { $("#crop").hidden = $("#ratio").value === "0"; };
function lock(flag) {
  busy = flag;
  document
    .querySelectorAll("input,button,select")
    .forEach((el) => (el.disabled = flag));
}
$("#settings").onsubmit = async (e) => {
  e.preventDefault();
  if (!files.length) {
    $("[role=alert]").textContent = "Hãy chọn ít nhất một ảnh.";
    $("#files").focus();
    return;
  }
  clear();
  lock(true);
  if (matchMedia("(max-width:830px)").matches) $("#batch").scrollIntoView({block:"start"});
  controller = new AbortController();
  const stop = $("#stop");
  stop.hidden = stop.disabled = false;
  stop.onclick = () => { controller.abort(); stop.disabled = true; };
  const ratio = Number($("#ratio").value);
  const type = $("#type").value,
    limit = Number($("#limit").value) * 1000,
    edge = Number($("#size").value),
    progress = $("progress");
  progress.max = files.length;
  progress.value = 0;
  progress.hidden = false;
  let before = 0,
    after = 0;
  try {
    for (const [i, file] of files.entries()) {
      const row = document.createElement("div");
      row.className = "entry file";
      $("#results").append(row);
      try {
        const result = await compress(file, limit, edge, type, ratio, controller.signal);
        controller.signal.throwIfAborted();
        const { blob, width, height } = result,
          url = URL.createObjectURL(blob);
        const base = file.name
          .replace(/\.[^.]+$/, "")
          .replace(/[^\p{L}\p{N} _-]/gu, "_")
          .slice(0, 60);
        const name =
          i + 1 + "-" + base + "-gon." + (type === "jpeg" ? "jpg" : "webp");
        outputs.push({ name, url, blob });
        before += file.size;
        after += blob.size;
        row.innerHTML =
          '<a target="_blank" rel="noopener"><img width="76" height="76" alt="Xem ảnh nén"></a><div><b></b><small></small><a class="button">Tải ảnh</a></div>';
        row.firstChild.href = url;
        row.querySelector("img").src = url;
        row.querySelector("b").textContent = file.name;
        row.querySelector("small").textContent =
          format(file.size) +
          " → " +
          format(blob.size) +
          " · " +
          width +
          " × " +
          height +
          " px";
        const link = row.querySelector(".button");
        link.href = url;
        link.download = name;
        const compare = document.createElement("button");
        compare.textContent = "So sánh";
        compare.onclick = () => {
          $("#original").src = URL.createObjectURL(file);
          $("#compressed").src = url;
          $("#slider").value = "50";
          $("#slider").oninput();
          $("#comparison").style.width = Math.min(120, 56 * width / height) + "vh";
          $("#comparison").style.aspectRatio = width + "/" + height;
          $("#caption").textContent = file.name + " · " + format(file.size) + " → " + format(blob.size);
          $("dialog").showModal();
        };
        link.after(compare);
      } catch (err) {
        if (controller.signal.aborted) { row.remove(); break; }
        row.classList.add("warn");
        row.textContent =
          file.name +
          " · " +
          (err.name === "InvalidStateError"
            ? "Không đọc được ảnh."
            : err.message);
      }
      progress.value = i + 1;
    }
    $("#summary").textContent = format(after) + (before > after ? " · Giảm " + Math.round(100*(1-after/before)) + "%" : "");
    $("#detail").textContent =
      (controller.signal.aborted ? "Đã dừng · " : "") + outputs.length +
      "/" +
      files.length +
      " ảnh đạt giới hạn " +
      format(limit) +
      (before ? " · Gốc " + format(before) : "");
    $("#zip").hidden = outputs.length < 2;
  } finally {
    stop.hidden = true;
    progress.hidden = true;
    lock(false);
  }
};
$("#zip").onclick = async () => {
  lock(true);
  try {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(await archive(outputs));
    link.download = "gon-anh.zip";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  } catch {
    $("[role=alert]").textContent = "Không tạo được ZIP. Hãy tải từng ảnh.";
  } finally {
    lock(false);
  }
};
$("#slider").oninput = () => {
  $("#comparison").style.setProperty("--split", $("#slider").value + "%");
};
$("dialog").onclose = () => {
  URL.revokeObjectURL($("#original").src);
  $("#original").removeAttribute("src");
  $("#compressed").removeAttribute("src");
};
