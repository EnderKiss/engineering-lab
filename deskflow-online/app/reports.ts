import type { performanceReport } from "./performance";
type Report = ReturnType<typeof performanceReport>;
const stamp = (n: number) =>
  new Date(n + 7 * 3600000).toISOString().slice(0, 10);
const date = (n: number) => stamp(n).split("-").reverse().join("/");
const format = (n: number | null, suffix = "") =>
  n == null ? "—" : n.toLocaleString("vi-VN") + suffix;
const name = (d: Report) => "Deskflow_" + stamp(d.from) + "_" + stamp(d.now);
const period = (d: Report) => date(d.from) + " – " + date(d.now) + "  ·  UTC+7";
const priorities: Record<string, string> = {
  high: "Cao",
  normal: "Thường",
  low: "Thấp",
};
const columns = ["Hoàn tất", "Đúng hạn", "Đúng SLA", "TB (phút)"];
function summary(d: Report) {
  return [
    ["Tiếp nhận", d.created],
    ["Hoàn tất", d.complete],
    ["Đúng hạn", d.onTime],
    ["Đúng SLA", d.rate === null ? null : d.rate / 100],
    ["Trung bình (phút)", d.mean],
    ["Tồn hiện tại", d.open],
    ["Đang quá hạn", d.late],
  ] as const;
}
export async function excel(d: Report, team: string) {
  const Excel = (await import("exceljs")).default;
  const wb = new Excel.Workbook();
  wb.creator = "Deskflow";
  function sheet(
    title: string,
    headers: string[],
    widths: number[],
    rows: (string | number | null)[][],
  ) {
    const s = wb.addWorksheet(title, {
      views: [{ state: "frozen", ySplit: 4 }],
      pageSetup: {
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0,
        paperSize: 9,
      },
    });
    widths.forEach((w, i) => (s.getColumn(i + 1).width = w));
    for (const [line, value] of [
      [1, "DESKFLOW   /   " + title],
      [2, team + "   ·   " + period(d)],
    ] as const) {
      s.mergeCells(line, 1, line, headers.length);
      const c = s.getCell(line, 1);
      c.value = value;
      c.font = {
        name: "Calibri",
        bold: line === 1,
        size: line === 1 ? 16 : 11,
        color: { argb: "FFFFFFFF" },
      };
      c.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: line === 1 ? "FF19264A" : "FF5146DF" },
      };
      c.alignment = { vertical: "middle", indent: 1, wrapText: true };
      s.getRow(line).height = line === 1 ? 32 : 36;
    }
    s.getRow(3).height = 7;
    const head = s.getRow(4);
    head.values = headers;
    head.height = 25;
    head.eachCell((c) => {
      c.font = { bold: true, color: { argb: "FF26375B" } };
      c.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFE4E8FA" },
      };
      c.alignment = { vertical: "middle", horizontal: "center" };
    });
    for (const values of rows) {
      const row = s.addRow(values);
      row.height =
        typeof values[0] === "string" && values[0].length > 34
          ? Math.ceil(values[0].length / 30) * 18
          : 24;
      row.eachCell((c) => {
        c.font = { name: "Calibri", size: 11, color: { argb: "FF172442" } };
        c.alignment = {
          vertical: "middle",
          horizontal: typeof c.value === "number" ? "right" : "left",
          indent: 1,
          wrapText: true,
        };
        if (row.number % 2 === 1)
          c.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFF3F6FC" },
          };
      });
    }
    if (rows.length && title !== "Tổng quan")
      s.autoFilter = {
        from: { row: 4, column: 1 },
        to: { row: 4 + rows.length, column: headers.length },
      };
    return s;
  }
  const overview = sheet(
    "Tổng quan",
    ["Chỉ số", "Giá trị", "Ghi chú"],
    [27, 19, 50],
    summary(d).map(([key, v], i) => [
      key,
      v,
      [
        "Theo ngày tạo",
        "Đang đóng, lần hoàn tất cuối trong kỳ",
        "Hoàn tất trước hoặc đúng hạn",
        "Đúng hạn / hoàn tất",
        "Gồm cả thời gian ngoài giờ làm việc",
        "Tất cả phiếu chưa đóng",
        "Phiếu chưa đóng đã vượt hạn",
      ][i],
    ]),
  );
  overview.getCell("B8").numFmt = "0.0%";
  for (const [title, first, rows, level] of [
    ["Nhân viên", "Người xử lý", d.agents, false],
    ["Ưu tiên", "Mức ưu tiên", d.priorities, true],
  ] as const) {
    const s = sheet(
      title,
      [first, ...columns],
      [40, 16, 16, 16, 18],
      rows.map((r) => [
        level ? priorities[r.label] : r.label,
        r.complete,
        r.onTime,
        r.rate === null ? null : r.rate / 100,
        r.mean,
      ]),
    );
    s.getColumn(4).numFmt = "0.0%";
  }
  sheet(
    "Dòng thời gian",
    ["Từ ngày", "Đến ngày", "Tiếp nhận", "Hoàn tất"],
    [24, 24, 20, 20],
    d.timeline.map((t) => [
      date(t.at),
      date(t.at + (d.span - 1) * 86400000),
      t.created,
      t.completed,
    ]),
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([(await wb.xlsx.writeBuffer()) as ArrayBuffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  a.download = name(d) + ".xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export async function pdf(d: Report, team: string) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const doc = new jsPDF({
    unit: "pt",
    format: "a4",
    compress: true,
    putOnlyUsedFonts: true,
  });
  for (const style of ["Regular", "Bold"]) {
    const file = "BeVietnamPro-" + style + ".ttf",
      res = await fetch("/" + file);
    if (!res.ok) throw Error("Không tải được phông chữ.");
    const bytes = new Uint8Array(await res.arrayBuffer());
    let raw = "";
    for (let i = 0; i < bytes.length; i += 8192)
      raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
    doc.addFileToVFS(file, btoa(raw));
    doc.addFont(file, "Be", style === "Bold" ? "bold" : "normal");
  }
  const ink = "#182344",
    blue = "#5146df",
    teal = "#08765e",
    muted = "#52647d";
  function text(
    value: string,
    x: number,
    y: number,
    size = 10,
    bold = false,
    color = ink,
  ) {
    doc
      .setFont("Be", bold ? "bold" : "normal")
      .setFontSize(size)
      .setTextColor(color)
      .text(value, x, y);
  }
  function header() {
    doc.setFillColor(ink).rect(0, 0, 596, 74, "F");
    text("DESKFLOW    /    HIỆU SUẤT HỖ TRỢ", 36, 29, 13, true, "#ffffff");
    text(period(d), 36, 53, 10, false, "#e7ecff");
    doc.setFont("Be", "bold").setFontSize(11);
    const label = doc.splitTextToSize(team, 520);
    text(label[0], 36, 98, 11, true);
    if (label[1]) text(label[1], 36, 113, 11, true);
  }
  function table(y: number, head: string[], rows: string[][]) {
    autoTable(doc, {
      startY: y,
      margin: { top: 130, bottom: 50, left: 36, right: 36 },
      head: [head],
      body: rows,
      theme: "striped",
      styles: {
        font: "Be",
        fontSize: 9,
        cellPadding: 6,
        halign: "right",
        textColor: ink,
        overflow: "linebreak",
      },
      headStyles: { fillColor: blue, textColor: "#ffffff", fontStyle: "bold" },
      alternateRowStyles: { fillColor: "#f2f5fc" },
      columnStyles: { 0: { halign: "left", cellWidth: 184 } },
      rowPageBreak: "avoid",
    });
    return (doc as typeof doc & { lastAutoTable: { finalY: number } })
      .lastAutoTable.finalY;
  }
  const kpis = [
    ["Tiếp nhận", format(d.created)],
    ["Hoàn tất", format(d.complete)],
    ["Đúng SLA", format(d.rate, "%")],
    ["TB (phút)", format(d.mean)],
  ];
  kpis.forEach(([title, value], i) => {
    const x = 36 + 132 * i;
    doc.setFillColor("#eef1fc").roundedRect(x, 130, 126, 65, 7, 7, "F");
    text(title, x + 10, 151, 10, false, muted);
    text(value, x + 10, 179, 17, true, i === 2 ? teal : ink);
  });
  text(
    "Tồn hiện tại: " +
      d.open +
      "     ·     Quá hạn: " +
      d.late +
      "     ·     Hoàn tất đúng hạn: " +
      d.onTime,
    36,
    218,
    10,
    true,
  );
  text("Lượng phiếu", 36, 253, 14, true);
  text("Tiếp nhận", 383, 253, 10, true, blue);
  text("Hoàn tất", 473, 253, 10, true, teal);
  const peak = Math.max(
    1,
    ...d.timeline.flatMap((t) => [t.created, t.completed]),
  );
  const step = 490 / d.timeline.length;
  for (const n of [...new Set([0, Math.floor(peak / 2), peak])]) {
    const y = 393 - (115 * n) / peak;
    doc.setDrawColor("#d6dceb").line(65, y, 558, y);
    text(String(n), 36, y + 3, 8, false, muted);
  }
  d.timeline.forEach((t, i) => {
    const x = 65 + i * step;
    for (const [j, n] of [t.created, t.completed].entries()) {
      const h = (n / peak) * 115;
      if (n)
        doc
          .setFillColor(j ? teal : blue)
          .rect(x + step * (0.12 + j * 0.4), 393 - h, step * 0.35, h, "F");
    }
    if (i % Math.ceil(d.timeline.length / 7) === 0)
      text(date(t.at).slice(0, 5), x, 410, 8, false, muted);
  });
  text("Theo ưu tiên", 36, 444, 13, true);
  const row = (r: Report["agents"][number], label: string) => [
    label,
    format(r.complete),
    format(r.onTime),
    format(r.rate, "%"),
    format(r.mean),
  ];
  const bottom = table(
    458,
    ["Mức ưu tiên", ...columns],
    d.priorities.map((r) => row(r, priorities[r.label])),
  );
  text("Theo nhân viên", 36, bottom + 30, 13, true);
  if (d.agents.length)
    table(
      bottom + 43,
      ["Người xử lý", ...columns],
      d.agents.map((r) => row(r, r.label)),
    );
  else
    text(
      "Không có phiếu hoàn tất trong kỳ.",
      36,
      bottom + 52,
      10,
      false,
      muted,
    );
  doc.addPage();
  text("Chi tiết theo thời gian", 36, 145, 14, true);
  const end = table(
    160,
    ["Từ ngày", "Đến ngày", "Tiếp nhận", "Hoàn tất"],
    d.timeline.map((t) => [
      date(t.at),
      date(t.at + (d.span - 1) * 86400000),
      String(t.created),
      String(t.completed),
    ]),
  );
  let y = end + 28;
  if (y > 741) {
    doc.addPage();
    y = 145;
  }
  text(
    "Trung bình tính từ khi tạo đến lần hoàn tất cuối, bao gồm thời gian ngoài giờ.",
    36,
    y,
    10,
    false,
    muted,
  );
  text(
    "Tỷ lệ SLA chỉ tính phiếu hiện đã đóng và có lần hoàn tất cuối trong kỳ.",
    36,
    y + 18,
    10,
    false,
    muted,
  );
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    header();
    text("Deskflow     /     Báo cáo nội bộ", 36, 819, 9, false, muted);
    text(page + " / " + pages, 515, 819, 9, false, muted);
  }
  doc.save(name(d) + ".pdf");
}
