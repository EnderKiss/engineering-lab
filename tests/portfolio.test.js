import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { server } from "../server.js";

test("portfolio on either language URL serves all eight projects and assets", async t => {
  const app = server(null);
  await new Promise(resolve => app.listen(0, "127.0.0.1", resolve));
  t.after(() => app.close());
  const base = "http://127.0.0.1:" + app.address().port + "/";
  const get = async path => {
    const response = await fetch(new URL(path, base));
    assert.equal(response.status, 200, path);
    return response.text();
  };
  const page = await get("");
  assert.equal(await get("?lang=en"), page);
  assert.ok(page.includes("mailto:enderkissv2@gmail.com"));
  assert.ok(page.includes("<b>955</b>"));
  assert.ok(page.includes("Hanoi University of Industry"));
  assert.ok(page.includes("https://trunghieutran.cv/"));
  assert.ok(page.includes('data-en="IT Intern">Thực tập sinh Công nghệ thông tin</span>'));
  const intro = page.match(/<p class="lead">(.*?)<\/p>/)[1];
  assert.match(intro, /user support, software testing or data management/);
  assert.match(intro, /hỗ trợ người dùng, kiểm thử và quản lý dữ liệu/);
  for (const [en, vi] of [["Soft skills", "Kỹ năng mềm"], ["Communication", "Giao tiếp"], ["Teamwork", "Làm việc nhóm"], ["Problem solving", "Giải quyết vấn đề"]]) {
    assert.ok(page.includes(`data-en="${en}">${vi}</span>`));
  }
  assert.match(page, /500 generated expense sets/);
  assert.match(page, /300 generated 6 × 6 maps/);
  assert.ok(page.includes('id="download" href="Tran-Trung-Hieu-VI.pdf"'));

  for (const lang of ["VI", "EN"]) {
    const pdf = await fetch(base + "Tran-Trung-Hieu-" + lang + ".pdf");
    assert.match(pdf.headers.get("content-type"), /^application\/pdf/);
    assert.equal(Buffer.from(await pdf.arrayBuffer()).toString("ascii", 0, 5), "%PDF-");
  }
  const projects = [...page.matchAll(/<article [^>]+>([\s\S]*?)<\/article>/g)];
  assert.equal(projects.length, 8);
  for (const [, project] of projects.slice(0, 4)) {
    assert.match(project, /class="demo"/);
    assert.match(project, /\/tree\/main\//);
    assert.match(project, /\/blob\/main\//);
  }
  for (const [index, repo] of ["dau-vong", "den-hoi", "TramLuu", "Moonpetal_Valley"].entries()) {
    const project = projects[4 + index][1];
    assert.ok(project.includes('href="https://github.com/EnderKiss/' + repo + '"'));
    if (index < 2) assert.match(project, /\/releases\/latest/);
  }
  for (const [, path] of page.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (path.startsWith("#")) assert.ok(page.includes('id="' + path.slice(1) + '"'));
    else if (!path.startsWith("https:") && !path.startsWith("mailto:")) await get(path);
    else if (path.startsWith("https://github.com/EnderKiss/engineering-lab/") && path.includes("/main/")) {
      assert.ok(existsSync(new URL("../" + path.split("/main/")[1], import.meta.url)), path);
    }
  }
  for (const [, asset] of (await get("portfolio.css")).matchAll(/url\(([^)]+)\)/g)) await get(asset);
});
