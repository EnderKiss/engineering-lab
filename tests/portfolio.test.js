import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { server } from "../server.js";

test("portfolio on either language URL serves all four projects and assets", async t => {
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
  const projects = [...page.matchAll(/<article [^>]+>([\s\S]*?)<\/article>/g)];
  assert.equal(projects.length, 4);
  for (const [, project] of projects) {
    assert.match(project, /class="demo"/);
    assert.match(project, /\/tree\/main\//);
    assert.match(project, /\/blob\/main\//);
  }
  for (const [, path] of page.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (path.startsWith("#")) assert.ok(page.includes('id="' + path.slice(1) + '"'));
    else if (!path.startsWith("https:")) await get(path);
    else if (path.includes("/main/")) {
      assert.ok(existsSync(new URL("../" + path.split("/main/")[1], import.meta.url)), path);
    }
  }
  for (const [, asset] of (await get("portfolio.css")).matchAll(/url\(([^)]+)\)/g)) await get(asset);
});
